import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

// Лента экспатов — истории переезда (Фаза 1).
const postSchema = z.object({
  country: z.string().min(1).max(80),
  city: z.string().max(80).optional(),
  title: z.string().min(1).max(160),
  body: z.string().min(1).max(5000),
});

export async function communityRoutes(app: FastifyInstance): Promise<void> {
  app.get('/community/feed', { preHandler: [app.authenticate] }, async (req) => {
    const q = req.query as { country?: string };
    const posts = await app.prisma.communityPost.findMany({
      where: q.country ? { country: q.country } : {},
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { user: { select: { profile: { select: { firstName: true } } } } },
    });
    return { posts };
  });

  app.post('/community/post', { preHandler: [app.authenticate] }, async (req, reply) => {
    const parsed = postSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'ValidationError' });
    const post = await app.prisma.communityPost.create({ data: { userId: req.user.sub, ...parsed.data } });
    return reply.code(201).send({ post });
  });

  app.delete('/community/post/:id', { preHandler: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    await app.prisma.communityPost.deleteMany({ where: { id, userId: req.user.sub } });
    return reply.code(204).send();
  });
}
