import type { Tier } from '@prisma/client';

// Идентификаторы моделей Claude.
export const MODEL = {
  haiku: 'claude-haiku-4-5',
  sonnet: 'claude-sonnet-4-6',
  opus: 'claude-opus-4-8',
} as const;

// Тип запроса определяет тяжесть (в кредитах) и базовую модель.
export type RequestKind = 'simple' | 'plan' | 'resume' | 'cv' | 'compare' | 'match';

export const KIND_CREDITS: Record<RequestKind, number> = {
  simple: 1, // обычный вопрос
  plan: 3, // план переезда
  match: 4, // ИИ-подбор вакансий под профиль
  resume: 5, // разбор резюме
  cv: 8, // генерация CV
  compare: 10, // сравнение стран
};

const HEAVY_KINDS: ReadonlySet<RequestKind> = new Set(['resume', 'cv', 'compare']);

// Месячное начисление кредитов по тарифу.
export const TIER_CREDITS: Record<Tier, number> = {
  FREE: 30,
  START: 300,
  PRO: 1000,
  PREMIUM: 5000, // «безлимит» с fair-use потолком
};

// Выбор модели: бесплатный тариф всегда на Haiku; тяжёлые задачи на старших
// тарифах уходят на Opus; в остальных случаях — Sonnet.
export function chooseModel(kind: RequestKind, tier: Tier): string {
  if (tier === 'FREE') return MODEL.haiku;
  if (HEAVY_KINDS.has(kind) && (tier === 'PRO' || tier === 'PREMIUM')) return MODEL.opus;
  return MODEL.sonnet;
}

export function creditCost(kind: RequestKind): number {
  return KIND_CREDITS[kind];
}
