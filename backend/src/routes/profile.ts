import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { streamCompletion, AiUnavailableError } from '../lib/ai.js';
import { chooseModel, creditCost } from '../lib/tiers.js';
import { debitCredits, getSubscription, availableCredits } from '../lib/credits.js';

const isoDate = z.string().datetime().or(z.string().date()).nullable().optional();

const profileSchema = z.object({
  firstName: z.string().max(80).nullable().optional(),
  lastName: z.string().max(80).nullable().optional(),
  photoUrl: z.string().url().nullable().optional(),
  birthDate: isoDate,
  citizenship: z.string().max(80).nullable().optional(),
  languages: z.array(z.string()).optional(),
  occupation: z.string().max(120).nullable().optional(),
  experienceYears: z.number().int().min(0).max(70).nullable().optional(),
  skills: z.array(z.string()).optional(),
  portfolioUrl: z.string().url().nullable().optional(),
  education: z.string().max(200).nullable().optional(),
  passportStatus: z.enum(['VALID', 'EXPIRED', 'NONE']).optional(),
  passportSeries: z.string().max(40).nullable().optional(),
  passportExpiry: isoDate,
  relocationBudget: z.number().int().min(0).nullable().optional(),
  salaryMin: z.number().int().min(0).nullable().optional(),
  salaryMax: z.number().int().min(0).nullable().optional(),
  currency: z.string().max(8).optional(),
  goal: z.enum(['WORK', 'STUDY', 'BUSINESS', 'PERSONAL', 'FAMILY_REUNION']).nullable().optional(),
  targetCountry: z.string().max(80).nullable().optional(),
  targetMoveDate: isoDate,
  desiredVisaType: z.string().max(80).nullable().optional(),
  hobbies: z.array(z.string()).optional(),
  climatePref: z.string().max(40).nullable().optional(),
  citySizePref: z.string().max(40).nullable().optional(),
  familyStatus: z.enum(['SINGLE', 'COUPLE', 'FAMILY_WITH_KIDS']).optional(),
  childrenCount: z.number().int().min(0).max(20).optional(),
  childrenAges: z.array(z.number().int().min(0).max(30)).optional(),
});

// Приводит ISO-строки дат к Date для Prisma.
function coerceDates(data: Record<string, unknown>): Record<string, unknown> {
  for (const key of ['birthDate', 'passportExpiry', 'targetMoveDate']) {
    const v = data[key];
    if (typeof v === 'string') data[key] = new Date(v);
  }
  return data;
}

export async function profileRoutes(app: FastifyInstance): Promise<void> {
  app.get('/profile', { preHandler: [app.authenticate] }, async (req) => {
    const userId = req.user.sub;
    const profile =
      (await app.prisma.profile.findUnique({ where: { userId } })) ??
      (await app.prisma.profile.create({ data: { userId } }));
    return { profile };
  });

  app.patch('/profile', { preHandler: [app.authenticate] }, async (req, reply) => {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
    const userId = req.user.sub;
    const data = coerceDates({ ...parsed.data });
    const profile = await app.prisma.profile.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });
    return { profile };
  });

  // ── «Заполнить с Джобиком»: свободный рассказ → поля профиля ──
  // Клиент пишет о себе своими словами, модель извлекает структурированные
  // поля (строгий JSON), они проходят тот же profileSchema и сохраняются.
  const AI_FILL_SYSTEM = `Ты — Джобик, специалист по трудоустройству Jobio. Клиент рассказывает о себе свободным текстом. Извлеки из рассказа данные для анкеты.

Верни СТРОГО один JSON-объект без текста до/после и без markdown. Используй ТОЛЬКО эти ключи (неизвестное — пропусти, не выдумывай):
firstName, lastName (строки); citizenship (строка, например "Казахстан"); languages (массив строк);
occupation (строка); experienceYears (целое); skills (массив строк); education (строка);
passportStatus ("VALID"|"EXPIRED"|"NONE"); relocationBudget, salaryMin, salaryMax (целые); currency (код, например "USD");
goal ("WORK"|"STUDY"|"BUSINESS"|"PERSONAL"|"FAMILY_REUNION"); targetCountry (строка); desiredVisaType (строка);
familyStatus ("SINGLE"|"COUPLE"|"FAMILY_WITH_KIDS"); childrenCount (целое); hobbies (массив строк).
Если из текста нельзя извлечь ни одного поля — верни {}.`;

  app.post('/profile/ai-fill', { preHandler: [app.authenticate] }, async (req, reply) => {
    const parsed = z.object({ text: z.string().min(10).max(4000) }).safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'ValidationError', message: 'Расскажите о себе хотя бы пару предложений' });
    }
    const userId = req.user.sub;
    const sub = await getSubscription(app.prisma, userId);
    const cost = creditCost('simple');
    if (availableCredits(sub) < cost) {
      return reply.code(402).send({ error: 'InsufficientCredits', remaining: availableCredits(sub), required: cost });
    }

    let result;
    try {
      result = await streamCompletion({
        model: chooseModel('simple', sub.tier),
        system: AI_FILL_SYSTEM,
        messages: [{ role: 'user', content: parsed.data.text }],
        onText: () => {},
      });
    } catch (err) {
      app.log.error(err);
      return reply.code(err instanceof AiUnavailableError ? 503 : 502).send({
        error: 'AiFailed',
        message: 'Джобик сейчас не отвечает. Попробуйте ещё раз через минуту.',
      });
    }

    // Модель отработала — токены оплачены, поэтому списываем независимо от того,
    // получилось ли разобрать ответ. Иначе неудачный разбор давал бы бесплатные вызовы.
    const remaining = await debitCredits(app.prisma, userId, cost);

    // Достаём JSON-объект из ответа и прогоняем через тот же profileSchema.
    let fields: Record<string, unknown> = {};
    try {
      const raw = result.text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '');
      const start = raw.indexOf('{');
      const end = raw.lastIndexOf('}');
      if (start !== -1 && end > start) fields = JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>;
    } catch {
      /* мусор от модели — обработаем ниже */
    }
    const validated = profileSchema.safeParse(fields);
    // null от модели означает «не нашёл в рассказе», а не «сотри заполненное».
    const filled = Object.fromEntries(
      Object.entries(validated.success ? validated.data : {}).filter(([, v]) => v !== null && v !== undefined),
    );
    if (!validated.success || Object.keys(filled).length === 0) {
      return reply.code(422).send({
        error: 'ExtractionFailed',
        message: 'Не получилось разобрать рассказ. Попробуйте иначе: кто вы по профессии, сколько лет опыта, куда хотите переехать.',
        creditsRemaining: remaining,
      });
    }

    const data = coerceDates({ ...filled });
    const profile = await app.prisma.profile.upsert({ where: { userId }, create: { userId, ...data }, update: data });
    return { profile, filledFields: Object.keys(filled), creditsRemaining: remaining };
  });
}
