import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { COUNTRIES, findCountry } from '../lib/countries.js';
import { PACKAGE_PLANS, planByMonths, activePackages, expiryForPurchase } from '../lib/packages.js';
import { getSubscription } from '../lib/credits.js';
import { allowMockPurchases } from '../config.js';

export async function packagesRoutes(app: FastifyInstance): Promise<void> {
  // Каталог пакетов + список стран + активные пакеты пользователя.
  app.get('/packages', { preHandler: [app.authenticate] }, async (req) => {
    const active = await activePackages(app.prisma, req.user.sub);
    return {
      plans: PACKAGE_PLANS,
      countries: COUNTRIES.map((c) => ({ code: c.code, name: c.name, flag: c.flag })),
      active,
    };
  });

  // Покупка пакета (МОК IAP — в проде через App Store / Google Play).
  // Покупка привязана к аккаунту: это и есть защита от перепродажи доступа.
  app.post('/packages/buy', { preHandler: [app.authenticate] }, async (req, reply) => {
    // Без реальной оплаты роут выдаёт кредиты любому желающему, поэтому в проде закрыт.
    if (!allowMockPurchases) {
      return reply.code(501).send({
        error: 'PaymentNotConfigured',
        message: 'Оплата ещё не подключена. Покупка появится вместе с App Store / Google Play.',
      });
    }

    const parsed = z.object({
      country: z.string().min(2),
      months: z.number().int(),
    }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'ValidationError' });

    const country = findCountry(parsed.data.country);
    if (!country) return reply.code(404).send({ error: 'UnknownCountry' });
    const plan = planByMonths(parsed.data.months);
    if (!plan) return reply.code(400).send({ error: 'UnknownPlan' });

    const pkg = await app.prisma.countryPackage.create({
      data: {
        userId: req.user.sub,
        country: country.code,
        months: plan.months,
        priceUsd: plan.priceUsd,
        expiresAt: await expiryForPurchase(app.prisma, req.user.sub, country.code, plan.months),
      },
    });

    // Покупка пополняет корзину оплаченных кредитов — она не сгорает при смене периода.
    await getSubscription(app.prisma, req.user.sub);
    await app.prisma.subscription.update({
      where: { userId: req.user.sub },
      data: { purchasedCredits: { increment: plan.credits } },
    });

    return reply.code(201).send({ package: pkg, creditsAdded: plan.credits });
  });

  app.get('/packages/active', { preHandler: [app.authenticate] }, async (req) => {
    const active = await activePackages(app.prisma, req.user.sub);
    return { active };
  });
}
