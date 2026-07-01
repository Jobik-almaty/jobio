import type { FastifyInstance } from 'fastify';
import type { User } from '@prisma/client';
import { z } from 'zod';
import { randomInt } from 'node:crypto';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { issueTokens } from '../lib/tokens.js';
import { sendPasswordResetEmail } from '../lib/mailer.js';

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(72), // bcrypt обрабатывает максимум 72 байта
  locale: z.enum(['RU', 'EN', 'KK']).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const refreshSchema = z.object({ refreshToken: z.string().min(1) });

const forgotSchema = z.object({ email: z.string().email() });

const resetSchema = z.object({
  email: z.string().email(),
  code: z.string().regex(/^\d{6}$/),
  newPassword: z.string().min(8).max(72),
});

const RESET_TTL_MS = 15 * 60 * 1000;
const RESET_MAX_ATTEMPTS = 5;

// Лимиты по IP на чувствительные эндпоинты (защита от перебора)
const limit = (max: number, timeWindow: string) => ({ config: { rateLimit: { max, timeWindow } } });

function publicUser(u: User) {
  return { id: u.id, email: u.email, phone: u.phone, locale: u.locale, role: u.role };
}

export async function authRoutes(app: FastifyInstance): Promise<void> {
  // ── Регистрация по email + пароль ─────────────────────────
  app.post('/auth/register', limit(10, '1 hour'), async (req, reply) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
    }
    const { email, password, locale } = parsed.data;

    const existing = await app.prisma.user.findUnique({ where: { email } });
    if (existing) {
      return reply.code(409).send({ error: 'EmailTaken', message: 'Email уже зарегистрирован' });
    }

    const passwordHash = await hashPassword(password);
    const user = await app.prisma.user.create({
      data: { email, passwordHash, locale: locale ?? 'RU' },
    });
    const tokens = await issueTokens(app, user.id, user.role);
    return reply.code(201).send({ user: publicUser(user), ...tokens });
  });

  // ── Вход ──────────────────────────────────────────────────
  app.post('/auth/login', limit(10, '1 minute'), async (req, reply) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
    }
    const user = await app.prisma.user.findUnique({ where: { email: parsed.data.email } });
    if (!user || !user.passwordHash || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
      return reply.code(401).send({ error: 'InvalidCredentials', message: 'Неверный email или пароль' });
    }
    const tokens = await issueTokens(app, user.id, user.role);
    return reply.send({ user: publicUser(user), ...tokens });
  });

  // ── Обновление пары токенов (с ротацией refresh) ──────────
  app.post('/auth/refresh', async (req, reply) => {
    const parsed = refreshSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'ValidationError' });
    }
    const stored = await app.prisma.refreshToken.findUnique({ where: { token: parsed.data.refreshToken } });
    if (!stored || stored.expiresAt < new Date()) {
      if (stored) await app.prisma.refreshToken.delete({ where: { id: stored.id } }).catch(() => {});
      return reply.code(401).send({ error: 'InvalidRefreshToken', message: 'Refresh-токен недействителен' });
    }
    await app.prisma.refreshToken.delete({ where: { id: stored.id } }); // ротация: старый отзывается
    const user = await app.prisma.user.findUnique({ where: { id: stored.userId } });
    if (!user) {
      return reply.code(401).send({ error: 'InvalidRefreshToken' });
    }
    const tokens = await issueTokens(app, user.id, user.role);
    return reply.send(tokens);
  });

  // ── Выход (отзыв refresh-токена) ──────────────────────────
  app.post('/auth/logout', async (req, reply) => {
    const parsed = refreshSchema.safeParse(req.body);
    if (parsed.success) {
      await app.prisma.refreshToken.deleteMany({ where: { token: parsed.data.refreshToken } });
    }
    return reply.code(204).send();
  });

  // ── Восстановление пароля: запрос кода ────────────────────
  app.post('/auth/forgot', limit(5, '15 minutes'), async (req, reply) => {
    const parsed = forgotSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'ValidationError' });
    }
    // Всегда 200 — не раскрываем, зарегистрирован ли email
    const user = await app.prisma.user.findUnique({ where: { email: parsed.data.email } });
    if (user?.email) {
      const code = String(randomInt(100000, 1000000));
      const codeHash = await hashPassword(code);
      await app.prisma.passwordReset.upsert({
        where: { userId: user.id },
        create: { userId: user.id, codeHash, expiresAt: new Date(Date.now() + RESET_TTL_MS) },
        update: { codeHash, attempts: 0, expiresAt: new Date(Date.now() + RESET_TTL_MS) },
      });
      try {
        await sendPasswordResetEmail(user.email, code);
      } catch (err) {
        req.log.error({ err }, 'не удалось отправить письмо восстановления');
      }
    }
    return reply.send({ ok: true });
  });

  // ── Восстановление пароля: сброс по коду ──────────────────
  app.post('/auth/reset', limit(10, '15 minutes'), async (req, reply) => {
    const parsed = resetSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
    }
    const { email, code, newPassword } = parsed.data;
    const user = await app.prisma.user.findUnique({ where: { email }, include: { passwordReset: true } });
    const reset = user?.passwordReset;
    const invalid = () =>
      reply.code(401).send({ error: 'InvalidResetCode', message: 'Код неверен или устарел' });

    if (!user || !reset || reset.expiresAt < new Date() || reset.attempts >= RESET_MAX_ATTEMPTS) {
      return invalid();
    }
    if (!(await verifyPassword(code, reset.codeHash))) {
      await app.prisma.passwordReset.update({
        where: { id: reset.id },
        data: { attempts: { increment: 1 } },
      });
      return invalid();
    }
    // Код верен: меняем пароль, код сжигаем, все сессии отзываем
    await app.prisma.$transaction([
      app.prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(newPassword) } }),
      app.prisma.passwordReset.delete({ where: { id: reset.id } }),
      app.prisma.refreshToken.deleteMany({ where: { userId: user.id } }),
    ]);
    const tokens = await issueTokens(app, user.id, user.role);
    return reply.send({ user: publicUser(user), ...tokens });
  });

  // ── Текущий пользователь (защищённый) ─────────────────────
  app.get('/auth/me', { preHandler: [app.authenticate] }, async (req, reply) => {
    const user = await app.prisma.user.findUnique({ where: { id: req.user.sub } });
    if (!user) {
      return reply.code(404).send({ error: 'NotFound' });
    }
    return reply.send({ user: publicUser(user) });
  });

  // ── OAuth / телефон — заглушки до получения креденшелов ───
  // TODO: Google (google-auth-library + GOOGLE_CLIENT_ID), Apple (identityToken + ключи),
  //       phone (SMS-провайдер: Twilio / Vonage). Все ведут к issueTokens после верификации.
  for (const path of ['/auth/google', '/auth/apple', '/auth/phone/request', '/auth/phone/verify']) {
    app.post(path, async (_req, reply) =>
      reply.code(501).send({
        error: 'NotImplemented',
        message: `${path}: требует настройки внешних креденшелов`,
      }),
    );
  }
}
