import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

// Градации (категории) каналов — общий каталог для фильтра и создания.
export const CHANNEL_CATEGORIES = [
  { id: 'travel', label: 'Курорты и путешествия' },
  { id: 'work', label: 'Работа' },
  { id: 'docs', label: 'Документы и визы' },
  { id: 'housing', label: 'Жильё' },
  { id: 'life', label: 'Жизнь и адаптация' },
  { id: 'dating', label: 'Знакомства' },
  { id: 'general', label: 'Общее' },
] as const;
const CATEGORY_IDS = CHANNEL_CATEGORIES.map((c) => c.id) as [string, ...string[]];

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

  // ── Каналы (как в Telegram, лёгкая версия) ──────────────────
  const channelSchema = z.object({
    name: z.string().min(2).max(80),
    description: z.string().max(300).optional(),
    country: z.string().max(80).optional(),
    topic: z.enum(CATEGORY_IDS).optional(), // категория канала
  });

  // Каталог категорий каналов для фильтра/создания.
  app.get('/community/channel-categories', async () => ({ categories: CHANNEL_CATEGORIES }));

  // Список каналов + флаг участия + счётчики. Фильтр по категории (?topic=).
  app.get('/community/channels', { preHandler: [app.authenticate] }, async (req) => {
    const { topic } = req.query as { topic?: string };
    const channels = await app.prisma.channel.findMany({
      where: topic ? { topic } : {},
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { members: true, messages: true } },
        members: { where: { userId: req.user.sub }, select: { id: true } },
      },
    });
    return {
      channels: channels.map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description,
        country: c.country,
        topic: c.topic,
        members: c._count.members,
        messages: c._count.messages,
        joined: c.members.length > 0,
      })),
    };
  });

  // Создать канал (автор сразу становится участником).
  app.post('/community/channels', { preHandler: [app.authenticate] }, async (req, reply) => {
    const parsed = channelSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'ValidationError' });
    const channel = await app.prisma.channel.create({
      data: {
        ...parsed.data,
        ownerId: req.user.sub,
        members: { create: { userId: req.user.sub } },
      },
    });
    return reply.code(201).send({ channel });
  });

  app.post('/community/channels/:id/join', { preHandler: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const channel = await app.prisma.channel.findUnique({ where: { id } });
    if (!channel) return reply.code(404).send({ error: 'NotFound' });
    await app.prisma.channelMember.upsert({
      where: { channelId_userId: { channelId: id, userId: req.user.sub } },
      create: { channelId: id, userId: req.user.sub },
      update: {},
    });
    return { ok: true };
  });

  app.delete('/community/channels/:id/join', { preHandler: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    await app.prisma.channelMember.deleteMany({ where: { channelId: id, userId: req.user.sub } });
    return reply.code(204).send();
  });

  // Сообщения канала.
  app.get('/community/channels/:id/messages', { preHandler: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const channel = await app.prisma.channel.findUnique({ where: { id } });
    if (!channel) return reply.code(404).send({ error: 'NotFound' });
    const messages = await app.prisma.channelMessage.findMany({
      where: { channelId: id, hidden: false },
      orderBy: { createdAt: 'asc' },
      take: 200,
      include: { user: { select: { profile: { select: { firstName: true } } } } },
    });
    return {
      messages: messages.map((m) => ({
        id: m.id,
        body: m.body,
        imageData: m.imageData,
        createdAt: m.createdAt,
        author: m.user.profile?.firstName ?? 'Аноним',
        mine: m.userId === req.user.sub,
      })),
    };
  });

  // Написать в канал (только участник). Текст и/или фото (data-URI ≤ 5 МБ).
  const messageSchema = z
    .object({
      body: z.string().max(2000).default(''),
      imageData: z
        .string()
        .regex(/^data:image\/(jpeg|png|webp|gif);base64,/, 'Ожидается data-URI изображения')
        .max(5 * 1024 * 1024)
        .optional(),
    })
    .refine((v) => v.body.trim().length > 0 || v.imageData, { message: 'Пустое сообщение' });

  app.post('/community/channels/:id/messages', { preHandler: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const parsed = messageSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'ValidationError' });
    const member = await app.prisma.channelMember.findUnique({
      where: { channelId_userId: { channelId: id, userId: req.user.sub } },
    });
    if (!member) return reply.code(403).send({ error: 'NotMember', message: 'Вступите в канал, чтобы писать' });
    const message = await app.prisma.channelMessage.create({
      data: { channelId: id, userId: req.user.sub, body: parsed.data.body.trim(), imageData: parsed.data.imageData },
    });
    return reply.code(201).send({ message });
  });

  // Пожаловаться на сообщение. После HIDE_AFTER_REPORTS жалоб — автоскрытие.
  const HIDE_AFTER_REPORTS = 3;
  app.post('/community/messages/:id/report', { preHandler: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const parsed = z.object({ reason: z.string().max(500).optional() }).safeParse(req.body ?? {});
    if (!parsed.success) return reply.code(400).send({ error: 'ValidationError' });
    const message = await app.prisma.channelMessage.findUnique({ where: { id } });
    if (!message || message.hidden) return reply.code(404).send({ error: 'NotFound' });
    if (message.userId === req.user.sub) {
      return reply.code(400).send({ error: 'OwnMessage', message: 'Нельзя пожаловаться на своё сообщение' });
    }
    await app.prisma.messageReport.upsert({
      where: { messageId_reporterId: { messageId: id, reporterId: req.user.sub } },
      create: { messageId: id, reporterId: req.user.sub, reason: parsed.data.reason },
      update: { reason: parsed.data.reason },
    });
    const count = await app.prisma.messageReport.count({ where: { messageId: id } });
    const hidden = count >= HIDE_AFTER_REPORTS;
    if (hidden) await app.prisma.channelMessage.update({ where: { id }, data: { hidden: true } });
    return { ok: true, hidden };
  });
}
