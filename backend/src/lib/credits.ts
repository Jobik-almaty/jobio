import type { PrismaClient, Subscription } from '@prisma/client';
import { TIER_CREDITS } from './tiers.js';

const PERIOD_MS = 30 * 24 * 60 * 60 * 1000;

export class InsufficientCreditsError extends Error {
  constructor(public remaining: number, public required: number) {
    super('Недостаточно кредитов');
  }
}

// Кредиты живут в двух корзинах с разным сроком жизни: `credits` — квота тарифа,
// она сгорает и начисляется заново каждый период; `purchasedCredits` — оплаченные
// пакетом, они не сгорают. Пользователю показывается и тратится сумма.
export function availableCredits(sub: Subscription): number {
  return sub.credits + sub.purchasedCredits;
}

// Возвращает подписку пользователя, создавая FREE при первом обращении
// и начисляя квоту тарифа заново, если расчётный период истёк.
export async function getSubscription(prisma: PrismaClient, userId: string): Promise<Subscription> {
  let sub = await prisma.subscription.findUnique({ where: { userId } });
  if (!sub) {
    sub = await prisma.subscription.create({
      data: { userId, tier: 'FREE', credits: TIER_CREDITS.FREE, periodResetAt: new Date(Date.now() + PERIOD_MS) },
    });
  }
  const now = Date.now();
  if (sub.periodResetAt.getTime() <= now) {
    // Новую границу считаем от старой, а не от «сейчас»: проверка срабатывает только
    // при обращении пользователя, и отсчёт от Date.now() сдвигал бы всю дальнейшую
    // сетку начислений на длину простоя — накопительно, месяц за месяцем.
    let nextReset = sub.periodResetAt.getTime();
    while (nextReset <= now) nextReset += PERIOD_MS; // догоняем пропущенные периоды
    // Обновляется только квота тарифа. purchasedCredits не трогаем — они оплачены.
    sub = await prisma.subscription.update({
      where: { userId },
      data: { credits: TIER_CREDITS[sub.tier], periodResetAt: new Date(nextReset) },
    });
  }
  return sub;
}

// Списывает кредиты одним UPDATE: сначала из квоты тарифа, остаток — из купленных.
// Проверка достатка стоит в WHERE, поэтому параллельные запросы не могут увести баланс
// в минус (read-modify-write в приложении такой гарантии не давал).
export async function debitCredits(prisma: PrismaClient, userId: string, amount: number): Promise<number> {
  await getSubscription(prisma, userId); // гарантируем наличие подписки и актуальный период
  const rows = await prisma.$queryRaw<{ credits: number; purchasedCredits: number }[]>`
    UPDATE "Subscription"
       SET "credits" = GREATEST("credits" - ${amount}, 0),
           "purchasedCredits" = "purchasedCredits" - GREATEST(${amount} - "credits", 0)
     WHERE "userId" = ${userId} AND "credits" + "purchasedCredits" >= ${amount}
    RETURNING "credits", "purchasedCredits"`;

  if (rows.length === 0) {
    const sub = await getSubscription(prisma, userId);
    throw new InsufficientCreditsError(availableCredits(sub), amount);
  }
  // Драйвер отдаёт значения сырого SQL строками — без Number() сложение склеит их.
  return Number(rows[0].credits) + Number(rows[0].purchasedCredits);
}
