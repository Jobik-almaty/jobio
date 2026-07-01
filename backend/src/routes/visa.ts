import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { recommendVisa } from '../lib/visa.js';

export async function visaRoutes(app: FastifyInstance): Promise<void> {
  // Рекомендации по визе на основе профиля.
  app.get('/visa', { preHandler: [app.authenticate] }, async (req) => {
    const { country } = req.query as { country?: string };
    const profile = await app.prisma.profile.findUnique({ where: { userId: req.user.sub } });
    return recommendVisa(profile, country);
  });

  // Заявка на полное визовое сопровождение — специалист свяжется с пользователем.
  app.post('/visa/lead', { preHandler: [app.authenticate] }, async (req, reply) => {
    const parsed = z
      .object({
        contact: z.string().trim().min(3).max(200),
        country: z.string().trim().max(60).optional(),
        note: z.string().trim().max(1000).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'ValidationError' });
    const lead = await app.prisma.visaLead.create({
      data: {
        userId: req.user.sub,
        contact: parsed.data.contact,
        country: parsed.data.country,
        note: parsed.data.note,
      },
    });
    return reply.code(201).send({ ok: true, leadId: lead.id });
  });

  // Трекер документов.
  app.get('/visa/tasks', { preHandler: [app.authenticate] }, async (req) => {
    const tasks = await app.prisma.visaTask.findMany({
      where: { userId: req.user.sub },
      orderBy: { createdAt: 'asc' },
    });
    return { tasks };
  });

  // Создать чеклист задач (например, из рекомендованного списка).
  app.post('/visa/tasks', { preHandler: [app.authenticate] }, async (req, reply) => {
    const parsed = z.object({ visaType: z.string(), labels: z.array(z.string()).min(1) }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'ValidationError' });
    await app.prisma.visaTask.createMany({
      data: parsed.data.labels.map((label) => ({ userId: req.user.sub, visaType: parsed.data.visaType, label })),
    });
    const tasks = await app.prisma.visaTask.findMany({ where: { userId: req.user.sub }, orderBy: { createdAt: 'asc' } });
    return reply.code(201).send({ tasks });
  });

  app.patch('/visa/tasks/:id', { preHandler: [app.authenticate] }, async (req, reply) => {
    const parsed = z.object({ status: z.enum(['TODO', 'IN_PROGRESS', 'DONE']) }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'ValidationError' });
    const { id } = req.params as { id: string };
    const r = await app.prisma.visaTask.updateMany({
      where: { id, userId: req.user.sub },
      data: { status: parsed.data.status },
    });
    if (r.count === 0) return reply.code(404).send({ error: 'NotFound' });
    return { ok: true };
  });

  app.delete('/visa/tasks/:id', { preHandler: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    await app.prisma.visaTask.deleteMany({ where: { id, userId: req.user.sub } });
    return reply.code(204).send();
  });
}
