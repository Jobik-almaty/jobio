import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { COUNTRIES, findCountry } from '../lib/countries.js';
import { PACKAGE_PLANS, planByMonths, activePackages, expiryFromNow } from '../lib/packages.js';
import { getSubscription } from '../lib/credits.js';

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
        expiresAt: expiryFromNow(plan.months),
      },
    });

    // Покупка пакета пополняет кредиты ИИ (питают чат/CV).
    await getSubscription(app.prisma, req.user.sub);
    await app.prisma.subscription.update({
      where: { userId: req.user.sub },
      data: { credits: { increment: plan.credits } },
    });

    return reply.code(201).send({ package: pkg, creditsAdded: plan.credits });
  });

  app.get('/packages/active', { preHandler: [app.authenticate] }, async (req) => {
    const active = await activePackages(app.prisma, req.user.sub);
    return { active };
  });
}
