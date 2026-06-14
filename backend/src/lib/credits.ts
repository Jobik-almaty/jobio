import type { PrismaClient, Subscription } from '@prisma/client';
import { TIER_CREDITS } from './tiers.js';

const PERIOD_MS = 30 * 24 * 60 * 60 * 1000;

export class InsufficientCreditsError extends Error {
  constructor(public remaining: number, public required: number) {
    super('Недостаточно кредитов');
  }
}

// Возвращает подписку пользователя, создавая FREE при первом обращении
// и обнуляя/начисляя кредиты, если расчётный период истёк.
export async function getSubscription(prisma: PrismaClient, userId: string): Promise<Subscription> {
  let sub = await prisma.subscription.findUnique({ where: { userId } });
  if (!sub) {
    sub = await prisma.subscription.create({
      data: { userId, tier: 'FREE', credits: TIER_CREDITS.FREE, periodResetAt: new Date(Date.now() + PERIOD_MS) },
    });
  }
  if (sub.periodResetAt <= new Date()) {
    sub = await prisma.subscription.update({
      where: { userId },
      data: { credits: TIER_CREDITS[sub.tier], periodResetAt: new Date(Date.now() + PERIOD_MS) },
    });
  }
  return sub;
}

// Списывает кредиты атомарно. Бросает InsufficientCreditsError, если не хватает.
export async function debitCredits(prisma: PrismaClient, userId: string, amount: number): Promise<number> {
  const sub = await getSubscription(prisma, userId);
  if (sub.credits < amount) throw new InsufficientCreditsError(sub.credits, amount);
  const updated = await prisma.subscription.update({
    where: { userId },
    data: { credits: { decrement: amount } },
  });
  return updated.credits;
}
