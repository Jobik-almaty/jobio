import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { searchJobs } from '../lib/jobsProvider.js';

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
  // Поиск вакансий (фильтры: запрос, страна, релокация).
  app.get('/jobs', { preHandler: [app.authenticate] }, async (req) => {
    const q = req.query as { query?: string; country?: string; relocation?: string };
    const jobs = await searchJobs({ query: q.query, country: q.country, relocation: q.relocation === 'true' });
    return { jobs };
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
