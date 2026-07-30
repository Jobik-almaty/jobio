import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

// Пагинация страниц списков (users/packages): страница ≥1, размер 1..100.
const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

// Поиск по email — пустую строку (?query=) трактуем как «без фильтра», а не как ошибку.
const usersQuerySchema = paginationSchema.extend({
  query: z
    .string()
    .trim()
    .transform((v) => (v.length > 0 ? v : undefined))
    .optional(),
});

// Админ-панель для владельца продукта: пользователи, покупки, модерация жалоб.
// Каждый роут защищён связкой authenticate + authorize('ADMIN') — единственный
// барьер между обычным юзером и персональными данными всей базы.
export async function adminRoutes(app: FastifyInstance): Promise<void> {
  const adminOnly = [app.authenticate, app.authorize('ADMIN')];

  // Сводка для дашборда: считаем агрегатами в БД, без выгрузки строк в память.
  app.get('/admin/stats', { preHandler: adminOnly }, async () => {
    const now = new Date();
    const [totalUsers, tierRows, totalPackagesSold, revenueAgg, activePackages, pendingReports, hiddenMessages] =
      await Promise.all([
        app.prisma.user.count(),
        app.prisma.subscription.groupBy({ by: ['tier'], _count: { _all: true } }),
        app.prisma.countryPackage.count(),
        app.prisma.countryPackage.aggregate({ _sum: { priceUsd: true } }),
        app.prisma.countryPackage.count({ where: { expiresAt: { gt: now } } }),
        app.prisma.channelMessage.count({ where: { hidden: false, reports: { some: {} } } }),
        app.prisma.channelMessage.count({ where: { hidden: true } }),
      ]);

    const usersByTier = { FREE: 0, START: 0, PRO: 0, PREMIUM: 0 };
    for (const row of tierRows) usersByTier[row.tier] = row._count._all;

    return {
      totalUsers,
      usersByTier,
      totalPackagesSold,
      totalRevenueUsd: revenueAgg._sum.priceUsd ?? 0,
      activePackages,
      pendingReports,
      hiddenMessages,
    };
  });

  // Список пользователей с фильтром по email и пагинацией.
  app.get('/admin/users', { preHandler: adminOnly }, async (req, reply) => {
    const parsed = usersQuerySchema.safeParse(req.query);
    if (!parsed.success) return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
    const { query, page, pageSize } = parsed.data;

    const where = query ? { email: { contains: query, mode: 'insensitive' as const } } : {};

    const [total, users] = await Promise.all([
      app.prisma.user.count({ where }),
      app.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          email: true,
          phone: true,
          role: true,
          locale: true,
          createdAt: true,
          subscription: { select: { tier: true, credits: true, purchasedCredits: true, periodResetAt: true } },
        },
      }),
    ]);

    // Активные пакеты — одним groupBy по пользователям текущей страницы, не по всей базе.
    const userIds = users.map((u) => u.id);
    const activeCounts = userIds.length
      ? await app.prisma.countryPackage.groupBy({
          by: ['userId'],
          where: { userId: { in: userIds }, expiresAt: { gt: new Date() } },
          _count: { _all: true },
        })
      : [];
    const activeCountByUser = new Map(activeCounts.map((c) => [c.userId, c._count._all]));

    return {
      users: users.map((u) => ({
        id: u.id,
        email: u.email,
        phone: u.phone,
        role: u.role,
        locale: u.locale,
        createdAt: u.createdAt,
        tier: u.subscription?.tier ?? 'FREE',
        credits: u.subscription?.credits ?? 0,
        purchasedCredits: u.subscription?.purchasedCredits ?? 0,
        periodResetAt: u.subscription?.periodResetAt ?? null,
        activePackagesCount: activeCountByUser.get(u.id) ?? 0,
      })),
      total,
      page,
      pageSize,
    };
  });

  // Карточка пользователя: профиль, подписка, все покупки, счётчики.
  app.get('/admin/users/:id', { preHandler: adminOnly }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const user = await app.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        phone: true,
        role: true,
        locale: true,
        createdAt: true,
        subscription: { select: { tier: true, status: true, credits: true, purchasedCredits: true, periodResetAt: true } },
        profile: { select: { occupation: true, targetCountry: true, citizenship: true, goal: true } },
        countryPackages: {
          orderBy: { startedAt: 'desc' },
          select: { id: true, country: true, months: true, priceUsd: true, startedAt: true, expiresAt: true },
        },
        _count: { select: { documents: true, chatThreads: true } },
      },
    });
    if (!user) return reply.code(404).send({ error: 'NotFound' });

    return {
      user: { id: user.id, email: user.email, phone: user.phone, role: user.role, locale: user.locale, createdAt: user.createdAt },
      subscription: user.subscription ?? null,
      profile: user.profile ?? null,
      packages: user.countryPackages,
      documentsCount: user._count.documents,
      chatThreadsCount: user._count.chatThreads,
    };
  });

  // Все покупки по всем пользователям — та же пагинация, что в /admin/users.
  app.get('/admin/packages', { preHandler: adminOnly }, async (req, reply) => {
    const parsed = paginationSchema.safeParse(req.query);
    if (!parsed.success) return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
    const { page, pageSize } = parsed.data;

    const [total, packages] = await Promise.all([
      app.prisma.countryPackage.count(),
      app.prisma.countryPackage.findMany({
        orderBy: { startedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          userId: true,
          country: true,
          months: true,
          priceUsd: true,
          startedAt: true,
          expiresAt: true,
          user: { select: { email: true } },
        },
      }),
    ]);

    return {
      packages: packages.map((p) => ({
        id: p.id,
        userId: p.userId,
        userEmail: p.user.email,
        country: p.country,
        months: p.months,
        priceUsd: p.priceUsd,
        startedAt: p.startedAt,
        expiresAt: p.expiresAt,
      })),
      total,
      page,
      pageSize,
    };
  });

  // ── Модерация жалоб на сообщения каналов ──────────────────
  // Ожидаемый объём — не более ~100 сообщений с жалобами разом, поэтому сортировка
  // по количеству жалоб (недоступна в Prisma findMany по _count) считается в JS.
  app.get('/admin/moderation/reports', { preHandler: adminOnly }, async () => {
    const reported = await app.prisma.channelMessage.findMany({
      where: { reports: { some: {} } },
      select: {
        id: true,
        channelId: true,
        body: true,
        hidden: true,
        createdAt: true,
        channel: { select: { name: true } },
        user: { select: { email: true } },
        reports: { select: { reason: true } },
        _count: { select: { reports: true } },
      },
    });

    // imageData намеренно не выбираем (тяжёлый data-URI) — отдельный запрос
    // только за флагом «есть/нет», как в community.ts.
    const withImage = reported.length
      ? await app.prisma.channelMessage.findMany({
          where: { id: { in: reported.map((m) => m.id) }, imageData: { not: null } },
          select: { id: true },
        })
      : [];
    const imageIds = new Set(withImage.map((m) => m.id));

    const messages = reported
      .map((m) => ({
        id: m.id,
        channelId: m.channelId,
        channelName: m.channel.name,
        authorEmail: m.user.email,
        body: m.body,
        hasImage: imageIds.has(m.id),
        hidden: m.hidden,
        reportsCount: m._count.reports,
        reasons: [...new Set(m.reports.map((r) => r.reason?.trim()).filter((r): r is string => Boolean(r)))],
        createdAt: m.createdAt,
      }))
      .sort((a, b) => b.reportsCount - a.reportsCount || b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 100);

    return { messages };
  });

  app.post('/admin/moderation/messages/:id/hide', { preHandler: adminOnly }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const r = await app.prisma.channelMessage.updateMany({ where: { id }, data: { hidden: true } });
    if (r.count === 0) return reply.code(404).send({ error: 'NotFound' });
    return { ok: true };
  });

  app.post('/admin/moderation/messages/:id/restore', { preHandler: adminOnly }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const r = await app.prisma.channelMessage.updateMany({ where: { id }, data: { hidden: false } });
    if (r.count === 0) return reply.code(404).send({ error: 'NotFound' });
    return { ok: true };
  });

  // Идемпотентно, как остальные delete-роуты проекта: нет сообщения — тоже 204.
  // MessageReport удалится каскадом (onDelete: Cascade в схеме).
  app.delete('/admin/moderation/messages/:id', { preHandler: adminOnly }, async (req, reply) => {
    const { id } = req.params as { id: string };
    await app.prisma.channelMessage.deleteMany({ where: { id } });
    return reply.code(204).send();
  });
}
