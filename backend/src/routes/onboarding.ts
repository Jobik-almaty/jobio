import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

// Онбординг копит ответы по шагам в JSON, при завершении переносит в профиль.
const patchSchema = z.object({
  currentStep: z.number().int().min(1).max(5).optional(),
  answers: z.record(z.string(), z.unknown()).optional(),
});

// Маппинг ответов онбординга в поля профиля.
const PROFILE_FIELDS = [
  'goal', 'targetCountry', 'occupation', 'experienceYears', 'skills', 'salaryMin',
  'passportStatus', 'citizenship', 'familyStatus', 'relocationBudget', 'targetMoveDate',
] as const;

// Дату переезда человек вводит текстом, и `new Date(строка)` здесь опасен вдвойне:
// «09.2026» даёт Invalid Date — Prisma отвечает ошибкой, и завершение онбординга
// падает с 500 (так и случилось на проде 01.08); «сентябрь 2026» разбирается молча
// и записывается как 31 декабря 2025 — человек об этом никогда не узнает.
// Поэтому принимаем ровно два однозначных формата, всё остальное не переносим.
const MOVE_DATE_RE = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/;

function parseMoveDate(value: unknown): Date | null {
  if (typeof value !== 'string') return null;
  const m = MOVE_DATE_RE.exec(value.trim());
  if (!m) return null;
  // Месяц без числа считаем первым днём месяца.
  const d = new Date(`${m[1]}-${m[2]}-${m[3] ?? '01'}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function onboardingRoutes(app: FastifyInstance): Promise<void> {
  app.get('/onboarding', { preHandler: [app.authenticate] }, async (req) => {
    const userId = req.user.sub;
    const onboarding =
      (await app.prisma.onboarding.findUnique({ where: { userId } })) ??
      (await app.prisma.onboarding.create({ data: { userId } }));
    return { onboarding };
  });

  app.patch('/onboarding', { preHandler: [app.authenticate] }, async (req, reply) => {
    const parsed = patchSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'ValidationError' });
    const userId = req.user.sub;
    const existing = await app.prisma.onboarding.findUnique({ where: { userId } });
    const mergedAnswers = { ...((existing?.answers as object) ?? {}), ...(parsed.data.answers ?? {}) } as never;
    const onboarding = await app.prisma.onboarding.upsert({
      where: { userId },
      create: { userId, currentStep: parsed.data.currentStep ?? 1, answers: mergedAnswers },
      update: { ...(parsed.data.currentStep ? { currentStep: parsed.data.currentStep } : {}), answers: mergedAnswers },
    });
    return { onboarding };
  });

  app.post('/onboarding/complete', { preHandler: [app.authenticate] }, async (req) => {
    const userId = req.user.sub;
    const ob = await app.prisma.onboarding.findUnique({ where: { userId } });
    const answers = (ob?.answers as Record<string, unknown>) ?? {};

    // Переносим известные поля в профиль.
    const profileData: Record<string, unknown> = {};
    for (const f of PROFILE_FIELDS) if (answers[f] !== undefined) profileData[f] = answers[f];
    if ('targetMoveDate' in profileData) {
      const moveDate = parseMoveDate(profileData.targetMoveDate);
      if (moveDate) {
        profileData.targetMoveDate = moveDate;
      } else {
        // Ронять онбординг из-за одного поля нельзя: человек застрянет на последнем
        // шаге. Пропускаем поле — дату он сможет указать в профиле, где есть проверка.
        delete profileData.targetMoveDate;
        req.log.warn({ userId, value: answers.targetMoveDate }, 'дата переезда не распознана — в профиль не перенесена');
      }
    }

    await app.prisma.profile.upsert({
      where: { userId },
      create: { userId, ...profileData },
      update: profileData,
    });
    const onboarding = await app.prisma.onboarding.update({
      where: { userId },
      data: { completed: true },
    });
    return { onboarding };
  });
}
