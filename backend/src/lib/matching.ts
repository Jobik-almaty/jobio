import type { Profile } from '@prisma/client';
import { streamCompletion } from './ai.js';
import { searchJobs, type JobPosting, type JobCategory } from './jobsProvider.js';

// Результат матчинга: вакансия + оценка соответствия от ИИ.
export type JobMatch = JobPosting & {
  score: number; // 0..100 — насколько вакансия подходит кандидату
  fit: string; // 1–2 предложения: почему подходит
  gaps: string[]; // чего кандидату не хватает под эту вакансию
  action: string; // конкретный первый шаг, чтобы повысить шансы
};

export class NoProfileError extends Error {
  constructor() {
    super('Профиль не заполнен — невозможно подобрать вакансии');
    this.name = 'NoProfileError';
  }
}

// Из профиля собираем поисковый запрос: специальность + ключевые навыки.
function queryFromProfile(profile: Profile): string {
  const parts = [profile.occupation, ...(profile.skills ?? []).slice(0, 3)].filter(Boolean);
  return parts.join(' ').trim();
}

// Компактный портрет кандидата для модели (без шумовых/служебных полей).
function candidateBrief(profile: Profile): string {
  return JSON.stringify(
    {
      специальность: profile.occupation,
      опыт_лет: profile.experienceYears,
      навыки: profile.skills,
      языки: profile.languages,
      гражданство: profile.citizenship,
      целевая_страна: profile.targetCountry,
      зарплата_от: profile.salaryMin,
      зарплата_до: profile.salaryMax,
      валюта: profile.currency,
      бюджет_переезда: profile.relocationBudget,
      загранпаспорт: profile.passportStatus,
      цель: profile.goal,
    },
    null,
    2,
  );
}

const SYSTEM = `Ты — ИИ-рекрутер сервиса международного трудоустройства Jobio. Тебе дают портрет кандидата и список реальных вакансий. Твоя задача — оценить, насколько каждая вакансия подходит ИМЕННО этому кандидату, и помочь ему трудоустроиться.

Для каждой вакансии оцени соответствие по шкале 0..100, учитывая: совпадение специальности и навыков, требования к языку, страну относительно цели кандидата, реалистичность зарплаты и бюджета переезда, наличие релокации/спонсорства, статус загранпаспорта.

Будь честным: если кандидат явно не тянет вакансию — ставь низкий score и пиши, чего не хватает. Не выдумывай факты, которых нет в данных вакансии.

Верни СТРОГО JSON-массив без какого-либо текста до или после, без markdown и без \`\`\`. Формат каждого элемента:
{"i": <номер вакансии из списка, целое>, "score": <0..100>, "fit": "<1–2 предложения почему подходит, на языке кандидата>", "gaps": ["<чего не хватает>", "..."], "action": "<один конкретный первый шаг кандидата>"}

Включай в ответ все вакансии из списка. Отсортируй по убыванию score.`;

// Извлекает JSON-массив из ответа модели (снимает возможные ограждения/мусор).
function extractJsonArray(raw: string): unknown[] {
  let s = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  const start = s.indexOf('[');
  const end = s.lastIndexOf(']');
  if (start !== -1 && end !== -1 && end > start) s = s.slice(start, end + 1);
  const parsed = JSON.parse(s);
  return Array.isArray(parsed) ? parsed : [];
}

type RankItem = { i: number; score: number; fit: string; gaps: string[]; action: string };

function coerceItem(x: unknown): RankItem | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  if (typeof o.i !== 'number') return null;
  const score = Math.max(0, Math.min(100, Math.round(Number(o.score) || 0)));
  return {
    i: o.i,
    score,
    fit: typeof o.fit === 'string' ? o.fit : '',
    gaps: Array.isArray(o.gaps) ? o.gaps.filter((g): g is string => typeof g === 'string') : [],
    action: typeof o.action === 'string' ? o.action : '',
  };
}

export type MatchParams = {
  profile: Profile | null;
  model: string;
  limit?: number; // сколько вакансий-кандидатов брать на ранжирование
  category?: JobCategory;
  country?: string; // переопределение целевой страны (ISO-2)
  relocation?: boolean;
};

export type MatchResult = { matches: JobMatch[]; consideredCount: number; outputTokens: number };

// Главная функция: подбор и ранжирование вакансий под профиль кандидата.
export async function matchJobs(params: MatchParams): Promise<MatchResult> {
  const { profile, model } = params;
  if (!profile) throw new NoProfileError();

  const limit = Math.min(params.limit ?? 15, 25);
  const country = params.country ?? profile.targetCountry ?? undefined;

  // 1) Достаём реальных кандидатов из провайдера вакансий.
  const candidates = (
    await searchJobs({
      query: queryFromProfile(profile) || undefined,
      country: country ?? undefined,
      relocation: params.relocation,
      category: params.category,
    })
  ).slice(0, limit);

  if (candidates.length === 0) {
    return { matches: [], consideredCount: 0, outputTokens: 0 };
  }

  // 2) Готовим список для модели (нумеруем, чтобы привязать оценки обратно).
  const jobsForModel = candidates.map((j, i) => ({
    i,
    title: j.title,
    company: j.company,
    location: j.location,
    country: j.country,
    salary: j.salary,
    relocation: j.relocation,
    language: j.language,
    category: j.category,
  }));

  const userMsg = `ПОРТРЕТ КАНДИДАТА:\n${candidateBrief(profile)}\n\nВАКАНСИИ (JSON):\n${JSON.stringify(jobsForModel, null, 2)}`;

  // 3) Ранжируем моделью (без стрима — собираем полный JSON).
  const result = await streamCompletion({
    model,
    system: SYSTEM,
    messages: [{ role: 'user', content: userMsg }],
    onText: () => {},
  });

  // 4) Парсим и сшиваем оценки с исходными вакансиями.
  let ranked: RankItem[] = [];
  try {
    ranked = extractJsonArray(result.text).map(coerceItem).filter((x): x is RankItem => x !== null);
  } catch {
    ranked = [];
  }

  const byIndex = new Map(ranked.map((r) => [r.i, r]));
  const matches: JobMatch[] = candidates.map((job, i) => {
    const r = byIndex.get(i);
    return {
      ...job,
      score: r?.score ?? 0,
      fit: r?.fit ?? '',
      gaps: r?.gaps ?? [],
      action: r?.action ?? '',
    };
  });

  // Если модель вернула мусор — деградируем мягко (score 0, исходный порядок).
  matches.sort((a, b) => b.score - a.score);

  return { matches, consideredCount: candidates.length, outputTokens: result.outputTokens };
}
