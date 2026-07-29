import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { getSubscription, availableCredits } from '../lib/credits.js';
import { TIER_CREDITS } from '../lib/tiers.js';
import { allowMockPurchases } from '../config.js';

// Каталог тарифов для paywall.
// `assistant` — пользовательский уровень ИИ-помощника (вместо тех. имени модели).
// Маппинг на модели задаётся в lib/tiers.ts (chooseModel): Стажёр→Haiku, Специалист/Профи→Sonnet (+Opus на сложном у Профи), Эксперт→Opus.
const CATALOG = [
  { tier: 'FREE', priceUsd: 0, credits: TIER_CREDITS.FREE, assistant: 'Стажёр', features: ['Базовый поиск вакансий'] },
  { tier: 'START', priceUsd: 4.99, credits: TIER_CREDITS.START, assistant: 'Специалист', features: ['Вакансии без лимита', 'Визовый помощник'] },
  { tier: 'PRO', priceUsd: 9.99, credits: TIER_CREDITS.PRO, assistant: 'Профи', features: ['Усиленный ИИ на сложных задачах', 'CV-генератор', 'Визовый трекер'] },
  { tier: 'PREMIUM', priceUsd: 19.99, credits: TIER_CREDITS.PREMIUM, assistant: 'Эксперт', features: ['«Безлимит» ИИ', 'Хранилище 2 ГБ', 'Всё включено'] },
] as const;

const PERIOD_MS = 30 * 24 * 60 * 60 * 1000;

export async function subscriptionRoutes(app: FastifyInstance): Promise<void> {
  app.get('/subscription', { preHandler: [app.authenticate] }, async (req) => {
    const sub = await getSubscription(app.prisma, req.user.sub);
    return {
      subscription: { tier: sub.tier, credits: availableCredits(sub), periodResetAt: sub.periodResetAt },
      catalog: CATALOG,
    };
  });

  // Смена тарифа. ВНИМАНИЕ: это мок — реальная оплата идёт через In-App Purchase
  // (Apple/Google). В проде закрыт: иначе любой ставит себе PREMIUM и рефилит кредиты.
  app.post('/subscription/change', { preHandler: [app.authenticate] }, async (req, reply) => {
    if (!allowMockPurchases) {
      return reply.code(501).send({
        error: 'PaymentNotConfigured',
        message: 'Смена тарифа появится вместе с оплатой через App Store / Google Play.',
      });
    }

    const parsed = z.object({ tier: z.enum(['FREE', 'START', 'PRO', 'PREMIUM']) }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'ValidationError' });
    await getSubscription(app.prisma, req.user.sub); // гарантируем наличие подписки
    const subscription = await app.prisma.subscription.update({
      where: { userId: req.user.sub },
      data: { tier: parsed.data.tier, credits: TIER_CREDITS[parsed.data.tier], periodResetAt: new Date(Date.now() + PERIOD_MS) },
    });
    return {
      subscription: {
        tier: subscription.tier,
        credits: availableCredits(subscription),
        periodResetAt: subscription.periodResetAt,
      },
    };
  });
}
