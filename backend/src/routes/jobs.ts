import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { searchJobsDetailed, JOB_CATEGORIES, type JobCategory } from '../lib/jobsProvider.js';
import { matchJobs, NoProfileError } from '../lib/matching.js';
import { chooseModel, creditCost } from '../lib/tiers.js';
import { debitCredits, getSubscription, availableCredits } from '../lib/credits.js';

const matchSchema = z.object({
  category: z.string().optional(),
  country: z.string().optional(),
  relocation: z.boolean().optional(),
  limit: z.number().int().min(1).max(25).optional(),
});

const saveSchema = z.object({
  externalId: z.string(),
  source: z.string(),
  title: z.string(),
  company: z.string(),
  location: z.string().optional(),
  salary: z.string().optional(),
  relocation: z.boolean().optional(),
  url: z.string(),
  payload: z.unknown().optional(),
});

export async function jobsRoutes(app: FastifyInstance): Promise<void> {
  // Каталог категорий для вкладок.
  app.get('/jobs/categories', async () => ({ categories: JOB_CATEGORIES }));

  // Поиск вакансий (фильтры: запрос, страна, релокация, категория).
  app.get('/jobs', { preHandler: [app.authenticate] }, async (req) => {
    const q = req.query as { query?: string; country?: string; relocation?: string; category?: string };
    const { jobs, degraded, unsupportedMarket } = await searchJobsDetailed({
      query: q.query,
      country: q.country,
      relocation: q.relocation === 'true',
      category: q.category as JobCategory | undefined,
    });
    return { jobs, degraded, unsupportedMarket };
  });

  // ИИ-подбор вакансий под профиль кандидата (платно, списываем кредиты).
  app.post('/jobs/match', { preHandler: [app.authenticate] }, async (req, reply) => {
    const parsed = matchSchema.safeParse(req.body ?? {});
    if (!parsed.success) return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
    const userId = req.user.sub;

    const sub = await getSubscription(app.prisma, userId);
    const cost = creditCost('match');
    if (availableCredits(sub) < cost) {
      return reply.code(402).send({
        error: 'InsufficientCredits',
        remaining: availableCredits(sub),
        required: cost,
        message: 'Недостаточно кредитов. Обновите тариф для продолжения.',
      });
    }

    const profile = await app.prisma.profile.findUnique({ where: { userId } });
    const model = chooseModel('match', sub.tier);

    try {
      const { matches, consideredCount } = await matchJobs({
        profile,
        model,
        category: parsed.data.category as JobCategory | undefined,
        country: parsed.data.country,
        relocation: parsed.data.relocation,
        limit: parsed.data.limit,
      });

      // Списываем кредиты только если реально что-то подобрали.
      let remaining = availableCredits(sub);
      if (consideredCount > 0) remaining = await debitCredits(app.prisma, userId, cost);

      return {
        matches,
        consideredCount,
        model,
        creditsSpent: consideredCount > 0 ? cost : 0,
        creditsRemaining: remaining,
      };
    } catch (err) {
      if (err instanceof NoProfileError) {
        return reply.code(400).send({ error: 'NoProfile', message: 'Заполните профиль перед подбором вакансий' });
      }
      app.log.error(err);
      return reply.code(500).send({ error: 'MatchFailed', message: 'Не удалось подобрать вакансии' });
    }
  });

  // Избранное пользователя.
  app.get('/jobs/saved', { preHandler: [app.authenticate] }, async (req) => {
    const saved = await app.prisma.savedJob.findMany({
      where: { userId: req.user.sub },
      orderBy: { createdAt: 'desc' },
    });
    return { saved };
  });

  app.post('/jobs/saved', { preHandler: [app.authenticate] }, async (req, reply) => {
    const parsed = saveSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'ValidationError' });
    const { payload, ...rest } = parsed.data;
    const saved = await app.prisma.savedJob.upsert({
      where: { userId_source_externalId: { userId: req.user.sub, source: rest.source, externalId: rest.externalId } },
      create: { userId: req.user.sub, ...rest, payload: payload as never },
      update: {},
    });
    return reply.code(201).send({ saved });
  });

  app.delete('/jobs/saved/:id', { preHandler: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    await app.prisma.savedJob.deleteMany({ where: { id, userId: req.user.sub } });
    return reply.code(204).send();
  });
}
