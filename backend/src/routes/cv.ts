import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { streamCompletion, AiUnavailableError } from '../lib/ai.js';
import { chooseModel, creditCost } from '../lib/tiers.js';
import { debitCredits, getSubscription, availableCredits, InsufficientCreditsError } from '../lib/credits.js';
import { findCountry } from '../lib/countries.js';
import { hasActivePackage } from '../lib/packages.js';

const STANDARDS: Record<string, string> = {
  europass: 'Europass (стандарт ЕС)',
  us: 'US resume (1 страница, без фото и личных данных)',
  uk: 'British CV',
};

const LANGUAGES: Record<string, string> = {
  ru: 'Составь резюме на русском языке.',
  en: 'Write the entire CV in English (translate the candidate data as needed).',
};

// Дизайн-токены резюме: на каждую генерацию — случайное профессиональное
// сочетание, приложение собирает из него CSS. US-стандарт всегда строгий
// (ATS-парсеры рекрутёров плохо читают декоративные макеты).
export type CvDesign = { accent: string; font: 'sans' | 'serif' | 'mixed'; layout: 'classic' | 'band' | 'rule' };
const ACCENTS = ['#2b5cad', '#7a2337', '#1e5e46', '#37474f', '#0f6e6b', '#5b3a7e', '#8a5a17'];
const FONTS: CvDesign['font'][] = ['sans', 'serif', 'mixed'];
const LAYOUTS: CvDesign['layout'][] = ['classic', 'band', 'rule'];
const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

function pickCvDesign(standard: string): CvDesign {
  if (standard === 'us') return { accent: '#1a1a1a', font: 'sans', layout: 'classic' };
  return { accent: pick(ACCENTS), font: pick(FONTS), layout: pick(LAYOUTS) };
}

// Что из профиля уходит в модель. Список явный, а не «весь профиль целиком»:
// данные передаются за границу (Anthropic, США), и по закону РК обрабатывать
// можно только необходимое для цели. Серия и срок паспорта, дата рождения,
// состав семьи и возраст детей для составления резюме не нужны — и не отправляются.
type CvProfileFields = {
  firstName: string | null;
  lastName: string | null;
  citizenship: string | null;
  languages: string[];
  occupation: string | null;
  experienceYears: number | null;
  skills: string[];
  portfolioUrl: string | null;
  education: string | null;
  salaryMin: number | null;
  currency: string;
  targetCountry: string | null;
  hobbies: string[];
};

function cvProfilePayload(p: CvProfileFields): Record<string, unknown> {
  const out: Record<string, unknown> = {
    firstName: p.firstName,
    lastName: p.lastName,
    citizenship: p.citizenship,
    languages: p.languages,
    occupation: p.occupation,
    experienceYears: p.experienceYears,
    skills: p.skills,
    portfolioUrl: p.portfolioUrl,
    education: p.education,
    salaryMin: p.salaryMin,
    currency: p.currency,
    targetCountry: p.targetCountry,
    hobbies: p.hobbies,
  };
  // Пустые поля не занимают контекст и не сбивают модель выдуманными «null».
  for (const k of Object.keys(out)) {
    const v = out[k];
    if (v === null || v === undefined || (Array.isArray(v) && v.length === 0)) delete out[k];
  }
  return out;
}

// Генерация резюме из профиля под стандарт страны.
export async function cvRoutes(app: FastifyInstance): Promise<void> {
  app.post('/cv', { preHandler: [app.authenticate] }, async (req, reply) => {
    const parsed = z
      .object({
        standard: z.enum(['europass', 'us', 'uk']).default('europass'),
        language: z.enum(['ru', 'en']).default('ru'),
        country: z.string().optional(), // адаптация под страну купленного пакета
      })
      .safeParse(req.body ?? {});
    if (!parsed.success) return reply.code(400).send({ error: 'ValidationError' });

    const userId = req.user.sub;
    const sub = await getSubscription(app.prisma, userId);
    const cost = creditCost('cv');
    if (availableCredits(sub) < cost) {
      return reply.code(402).send({ error: 'InsufficientCredits', remaining: availableCredits(sub), required: cost });
    }

    const profile = await app.prisma.profile.findUnique({ where: { userId } });
    if (!profile) return reply.code(400).send({ error: 'NoProfile', message: 'Заполните профиль перед генерацией CV' });

    // Если выбрана страна и по ней куплен пакет — затачиваем резюме под её рынок.
    let countryTuning = '';
    const card = parsed.data.country ? findCountry(parsed.data.country) : undefined;
    if (card && (await hasActivePackage(app.prisma, userId, card.code))) {
      countryTuning = ` Адаптируй резюме под рынок труда страны «${card.name}»: учитывай местные ожидания к структуре и формулировкам, требования к языку (${card.language}).`;
    }

    const model = chooseModel('cv', sub.tier);
    const system = `Ты — составитель резюме из команды Джобика (Jobio), опытный карьерный райтер и рекрутер. Сгенерируй профессиональное резюме в формате ${STANDARDS[parsed.data.standard]}.${countryTuning}
Пиши как рекрутер: сильные глаголы действия, измеримые результаты (цифры, проценты) где данные позволяют, без клише вроде «командный игрок» и «стрессоустойчивость».
Верни ТОЛЬКО HTML-фрагмент тела резюме — без markdown, без \`\`\`, без тегов <html>, <head>, <body> и без inline-стилей.
Разметка: <h1> для ФИО кандидата, <h2> для названий секций, <p> для абзацев, <ul><li> для списков, <strong> для подчёркивания. ${LANGUAGES[parsed.data.language]}`;
    const userMsg = `Данные кандидата (JSON):\n${JSON.stringify(cvProfilePayload(profile), null, 2)}`;

    try {
      // Резюме — длинный документ, ему нужен потолок выше чатового.
      const result = await streamCompletion({
        model,
        system,
        messages: [{ role: 'user', content: userMsg }],
        onText: () => {},
        maxTokens: 4096,
      });
      // Подстраховка: убираем возможные ```html … ``` ограждения вокруг ответа модели.
      const html = result.text.replace(/^\s*```(?:html)?\s*/i, '').replace(/\s*```\s*$/i, '').trim();
      const remaining = await debitCredits(app.prisma, userId, cost);

      return { cv: html, design: pickCvDesign(parsed.data.standard), standard: parsed.data.standard, language: parsed.data.language, model, creditsSpent: cost, creditsRemaining: remaining, truncated: result.truncated };
    } catch (err) {
      if (err instanceof InsufficientCreditsError) {
        return reply.code(402).send({ error: 'InsufficientCredits', remaining: err.remaining, required: err.required });
      }
      app.log.error(err);
      return reply.code(err instanceof AiUnavailableError ? 503 : 502).send({
        error: 'AiFailed',
        message: 'Не получилось сгенерировать резюме. Попробуйте ещё раз через минуту.',
      });
    }
  });
}
