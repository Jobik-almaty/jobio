import type { FastifyInstance } from 'fastify';
import type { User } from '@prisma/client';
import { z } from 'zod';
import { randomInt } from 'node:crypto';
import { hashPassword, verifyPassword } from '../lib/password.js';
import {
  issueTokens,
  hashToken,
  usedTokenMarker,
  cleanupUsedTokens,
  findRefreshRow,
  ROTATION_GRACE_MS,
} from '../lib/tokens.js';
import { sendPasswordResetEmail } from '../lib/mailer.js';
import { CONSENT_VERSION } from '../lib/legalDocs.js';
import { config } from '../config.js';
import type { OidcVerifier } from '../lib/oauth.js';

// Email нормализуем на входе: иначе «Ivan@mail.ru» и «ivan@mail.ru» создают
// два аккаунта, а вход под другим регистром выглядит как «неверный пароль».
const emailField = z.string().email().transform((v) => v.trim().toLowerCase());

const registerSchema = z.object({
  email: emailField,
  password: z.string().min(8).max(72), // bcrypt обрабатывает максимум 72 байта
  locale: z.enum(['RU', 'EN', 'KK']).optional(),
  // literal(true), а не boolean: отсутствие поля или false должны давать 400.
  // Аккаунт без согласия — это обработка персональных данных без основания (ст. 8
  // закона РК № 94-V), то есть регистрация без согласия юридически невозможна.
  acceptPersonalData: z.literal(true),
  // Отдельное согласие по ст. 16: текст профиля и переписки уходит в Anthropic (США),
  // а база — в ЕС. Общим согласием трансграничная передача не покрывается, поэтому
  // и галочка отдельная, и запись в Consent отдельная.
  acceptCrossBorder: z.literal(true),
});

const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1),
});

const refreshSchema = z.object({ refreshToken: z.string().min(1) });

// Вход через провайдера. Согласия необязательны в схеме, но обязательны фактически —
// без них не создаётся новый аккаунт (роут отвечает 428). Для входа в уже существующий
// они не нужны: согласие там либо уже есть, либо его спросит экран-заслон.
const oauthSchema = z.object({
  idToken: z.string().min(1),
  locale: z.enum(['RU', 'EN', 'KK']).optional(),
  acceptPersonalData: z.literal(true).optional(),
  acceptCrossBorder: z.literal(true).optional(),
});

const forgotSchema = z.object({ email: emailField });

const resetSchema = z.object({
  email: emailField,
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

// Проверка токена провайдера приходит извне, а не создаётся здесь: в тестах на её
// место подставляется верификатор на локальных ключах, и роут проверяется целиком,
// без похода в сеть за ключами Google.
export type AuthRoutesOptions = { verifyOidc: OidcVerifier };

export async function authRoutes(app: FastifyInstance, { verifyOidc }: AuthRoutesOptions): Promise<void> {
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
    // Согласия создаются вложенным create — Prisma выполняет это одной транзакцией
    // с пользователем. Отдельными запросами можно было бы получить аккаунт без
    // записанного согласия, если второй запрос упадёт: юридически недопустимо.
    const consentEvidence = { ip: req.ip, userAgent: req.headers['user-agent'] ?? null };
    const user = await app.prisma.user.create({
      data: {
        email,
        passwordHash,
        locale: locale ?? 'RU',
        consents: {
          create: [
            { kind: 'PERSONAL_DATA', documentVersion: CONSENT_VERSION.PERSONAL_DATA, ...consentEvidence },
            { kind: 'CROSS_BORDER', documentVersion: CONSENT_VERSION.CROSS_BORDER, ...consentEvidence },
          ],
        },
      },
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
    // Ищем по хэшу, а для сессий, выданных до перехода на хэширование, — по сырому
    // значению (переходный код, см. findRefreshRow в lib/tokens.ts).
    const hash = hashToken(parsed.data.refreshToken);
    const stored = await findRefreshRow(app, parsed.data.refreshToken);
    const expired = !!stored && stored.expiresAt < new Date();
    // Ротация одним запросом: кто первым переставил token на used-маркер — тот и
    // получает новую пару. Раздельные findUnique + update допускали гонку двух
    // вкладок, и вторая падала с ошибкой Prisma, а клиент трактовал это как
    // «сессия недействительна». Строку не удаляем, а помечаем used-маркером —
    // это даёт возможность обнаружить повторное предъявление ниже.
    const claimed =
      stored && !expired
        ? await app.prisma.refreshToken.updateMany({
            where: { id: stored.id, token: stored.token },
            data: { token: usedTokenMarker(hash), rotatedAt: new Date() },
          })
        : { count: 0 };
    if (!stored || claimed.count === 0) {
      if (expired) {
        // Просрочка по TTL — это не кража, чистим строку как раньше.
        await app.prisma.refreshToken.deleteMany({ where: { id: stored!.id } });
      } else {
        // Живой записи под этот токен нет (её либо не было, либо её только что
        // переписала параллельная ротация) — проверяем used-маркер. Совпадение
        // значит, что токен уже обменивался на новый.
        const reused = await app.prisma.refreshToken.findUnique({
          where: { token: usedTokenMarker(hash) },
        });
        if (reused) {
          const user = await app.prisma.user.findUnique({ where: { id: reused.userId } });
          const racing = !!reused.rotatedAt && Date.now() - reused.rotatedAt.getTime() <= ROTATION_GRACE_MS;
          if (racing && user) {
            // Две вкладки обновились одновременно или клиент повторил запрос после
            // обрыва связи. Это не кража: выдаём валидную пару, сессии не трогаем.
            // Иначе обычный ретрай на мобильной сети выкидывал бы человека со всех
            // устройств — а восстановить доступ ему нечем, письма ещё не настроены.
            return reply.send(await issueTokens(app, user.id, user.role));
          }
          // Токен предъявлен повторно уже после окна гонки — считаем утечкой и
          // отзываем все сессии пользователя, требуя полный перелогин.
          await app.prisma.refreshToken.deleteMany({ where: { userId: reused.userId } });
          req.log.warn(
            { userId: reused.userId },
            'обнаружено повторное использование ротированного refresh-токена — все сессии отозваны',
          );
        }
      }
      return reply.code(401).send({ error: 'InvalidRefreshToken', message: 'Refresh-токен недействителен' });
    }
    // Оппортунистическая чистка старых used-маркеров: без неё таблица росла бы
    // бесконечно, ведь ротация теперь не удаляет строку, а помечает её.
    await cleanupUsedTokens(app);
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
      // Сессии, выданные до перехода на хэширование, лежат сырым значением —
      // выход должен отзывать и их, иначе «выйти» для них ничего не делает.
      await app.prisma.refreshToken.deleteMany({
        where: { token: { in: [hashToken(parsed.data.refreshToken), parsed.data.refreshToken] } },
      });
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
        // Молчаливый {ok:true} здесь означал бы «проверьте почту» при письме,
        // которое не придёт никогда. Честная ошибка полезнее сокрытия факта регистрации.
        return reply.code(503).send({
          error: 'MailUnavailable',
          message: 'Не получилось отправить письмо. Попробуйте позже.',
        });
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
    // Код верен: меняем пароль, код сжигаем, refresh-токены отзываем.
    // Уже выданные access-токены доживают свой час — отзыв потребовал бы версии токена в JWT.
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

  // ── Вход через Google / Apple ─────────────────────────────
  // Клиент получает id_token у провайдера и присылает его сюда; проверка подписи и
  // audience — в lib/oauth.ts. Пароль такому аккаунту не нужен, поэтому passwordHash
  // остаётся null (вход по паролю для него вернёт 401 — так и задумано, пока человек
  // не задаст пароль через «Забыли пароль?»).
  for (const provider of ['google', 'apple'] as const) {
    app.post(`/auth/${provider}`, limit(30, '1 minute'), async (req, reply) => {
      const clientId = provider === 'google' ? config.googleClientId : config.appleClientId;
      if (!clientId) {
        return reply.code(501).send({
          error: 'ProviderNotConfigured',
          message: `Вход через ${provider === 'google' ? 'Google' : 'Apple'} пока не настроен`,
        });
      }
      const parsed = oauthSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
      }

      let profile;
      try {
        profile = await verifyOidc(provider, parsed.data.idToken);
      } catch (err) {
        // Причину наружу не отдаём: она подсказывала бы, что именно подделано.
        req.log.warn({ err, provider }, 'id_token провайдера не прошёл проверку');
        return reply.code(401).send({
          error: 'InvalidProviderToken',
          message: 'Не удалось подтвердить вход через провайдера. Попробуйте ещё раз.',
        });
      }

      const bySubject =
        provider === 'google'
          ? await app.prisma.user.findUnique({ where: { googleId: profile.subject } })
          : await app.prisma.user.findUnique({ where: { appleId: profile.subject } });
      if (bySubject) {
        const tokens = await issueTokens(app, bySubject.id, bySubject.role);
        return reply.send({ user: publicUser(bySubject), ...tokens });
      }

      // Дальше — либо привязка к существующему аккаунту, либо создание нового.
      // И то и другое опирается на email из токена, поэтому неподтверждённый email
      // отсекаем сразу: иначе провайдер, позволяющий вписать чужой адрес без проверки,
      // отдал бы доступ к чужому аккаунту.
      if (!profile.email || !profile.emailVerified) {
        return reply.code(403).send({
          error: 'EmailNotVerified',
          message: 'Провайдер не подтвердил ваш email — войдите по паролю',
        });
      }

      const byEmail = await app.prisma.user.findUnique({ where: { email: profile.email } });
      if (byEmail) {
        // Аккаунт уже связан с ДРУГИМ аккаунтом того же провайдера. Перезапись отобрала
        // бы вход у первой привязки, поэтому отказываем и оставляем разбираться человеку.
        const linkedElsewhere = provider === 'google' ? byEmail.googleId : byEmail.appleId;
        if (linkedElsewhere) {
          return reply.code(409).send({
            error: 'AlreadyLinked',
            message: 'К этому email уже привязан другой аккаунт провайдера',
          });
        }
        const user = await app.prisma.user.update({
          where: { id: byEmail.id },
          data: provider === 'google' ? { googleId: profile.subject } : { appleId: profile.subject },
        });
        const tokens = await issueTokens(app, user.id, user.role);
        return reply.send({ user: publicUser(user), ...tokens });
      }

      // Новый человек: аккаунт без согласий создавать нельзя (ст. 8 закона РК № 94-V),
      // поэтому вместо тихой регистрации просим клиента показать галочки и повторить.
      if (!parsed.data.acceptPersonalData || !parsed.data.acceptCrossBorder) {
        return reply.code(428).send({
          error: 'ConsentRequired',
          message: 'Для создания аккаунта нужно принять условия обработки данных',
        });
      }
      const consentEvidence = { ip: req.ip, userAgent: req.headers['user-agent'] ?? null };
      try {
        const user = await app.prisma.user.create({
          data: {
            email: profile.email,
            locale: parsed.data.locale ?? 'RU',
            ...(provider === 'google' ? { googleId: profile.subject } : { appleId: profile.subject }),
            consents: {
              create: [
                { kind: 'PERSONAL_DATA', documentVersion: CONSENT_VERSION.PERSONAL_DATA, ...consentEvidence },
                { kind: 'CROSS_BORDER', documentVersion: CONSENT_VERSION.CROSS_BORDER, ...consentEvidence },
              ],
            },
          },
        });
        const tokens = await issueTokens(app, user.id, user.role);
        return reply.code(201).send({ user: publicUser(user), ...tokens });
      } catch (err) {
        // Два одновременных первых входа (два клика, две вкладки): второй упирается в
        // unique-индекс. Это не ошибка пользователя — аккаунт уже создан, просто впускаем.
        if ((err as { code?: string }).code !== 'P2002') throw err;
        const created =
          provider === 'google'
            ? await app.prisma.user.findUnique({ where: { googleId: profile.subject } })
            : await app.prisma.user.findUnique({ where: { appleId: profile.subject } });
        if (!created) throw err;
        const tokens = await issueTokens(app, created.id, created.role);
        return reply.send({ user: publicUser(created), ...tokens });
      }
    });
  }

  // ── Вход по телефону — заглушка до выбора SMS-провайдера ──
  // TODO: Twilio / Vonage → код в SMS → issueTokens после верификации.
  for (const path of ['/auth/phone/request', '/auth/phone/verify']) {
    app.post(path, async (_req, reply) =>
      reply.code(501).send({
        error: 'NotImplemented',
        message: `${path}: требует настройки внешних креденшелов`,
      }),
    );
  }
}
