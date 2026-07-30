import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import fastifyStatic from '@fastify/static';
import cors from '@fastify/cors';
import sensible from '@fastify/sensible';
import rateLimit from '@fastify/rate-limit';
import jwt from '@fastify/jwt';
import { config, isProd } from './config.js';
import { prismaPlugin } from './plugins/prisma.js';
import { authPlugin } from './plugins/auth.js';
import { healthRoutes } from './routes/health.js';
import { authRoutes } from './routes/auth.js';
import { chatRoutes } from './routes/chat.js';
import { profileRoutes } from './routes/profile.js';
import { onboardingRoutes } from './routes/onboarding.js';
import { jobsRoutes } from './routes/jobs.js';
import { countriesRoutes } from './routes/countries.js';
import { visaRoutes } from './routes/visa.js';
import { journeyRoutes } from './routes/journey.js';
import { cvRoutes } from './routes/cv.js';
import { documentsRoutes } from './routes/documents.js';
import { communityRoutes } from './routes/community.js';
import { subscriptionRoutes } from './routes/subscription.js';
import { packagesRoutes } from './routes/packages.js';
import { adminRoutes } from './routes/admin.js';
import { legalRoutes } from './routes/legal.js';

export function buildApp(): FastifyInstance {
  const app = Fastify({
    // 15 МБ — под загрузку документов как base64 data-URI (паспорт/диплом).
    // При переходе на S3/R2 тело снова станет лёгким (только ссылка), лимит можно вернуть.
    bodyLimit: 15 * 1024 * 1024,
    // За прокси Railway req.ip без этого равен адресу прокси — один и тот же у всех
    // клиентов, и лимиты на /auth превращаются в общую корзину на весь продукт.
    trustProxy: true,
    logger: isProd
      ? true
      : { transport: { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } } },
  });

  // Пустое тело при Content-Type: application/json трактуем как {} — иначе
  // bodyless-POST (например, вступление в канал) падал бы с 400 на парсинге.
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
    const raw = (body as string)?.trim();
    if (!raw) return done(null, {});
    try {
      done(null, JSON.parse(raw));
    } catch {
      const err = new Error('Invalid JSON') as Error & { statusCode?: number };
      err.statusCode = 400;
      done(err, undefined);
    }
  });

  // Внутренние ошибки не должны утекать клиенту текстом (Prisma рассказывает о схеме).
  // Ошибки с явным statusCode (валидация, rate-limit) отдаём как есть.
  app.setErrorHandler((err: FastifyError, req, reply) => {
    const status = err.statusCode ?? 500;
    if (status >= 500) {
      req.log.error(err);
      return reply.code(status).send({ error: 'InternalError', message: 'Внутренняя ошибка сервера' });
    }
    return reply.code(status).send({ error: err.name || 'Error', message: err.message });
  });

  // Инфраструктурные плагины
  // maxAge: после переезда фронта на отдельный домен каждый запрос предваряется
  // preflight'ом — без кэша это лишний round-trip на каждый вызов API.
  app.register(cors, { origin: true, maxAge: 86_400 });
  // Глобально выключен; включается точечно на чувствительных роутах
  // (auth) через config.rateLimit в опциях роута. Ключ — IP клиента.
  app.register(rateLimit, { global: false });
  app.register(sensible);
  app.register(jwt, { secret: config.jwtSecret });
  app.register(prismaPlugin);
  app.register(authPlugin);

  // Маршруты
  app.register(healthRoutes);
  app.register(authRoutes);
  app.register(chatRoutes);
  app.register(profileRoutes);
  app.register(onboardingRoutes);
  app.register(jobsRoutes);
  app.register(countriesRoutes);
  app.register(visaRoutes);
  app.register(journeyRoutes);
  app.register(cvRoutes);
  app.register(documentsRoutes);
  app.register(communityRoutes);
  app.register(subscriptionRoutes);
  app.register(packagesRoutes);
  app.register(adminRoutes);
  app.register(legalRoutes);

  // Веб-версия приложения: если рядом лежит собранная статика (public/),
  // раздаём её с этого же сервера — один сервис хостит и API, и сайт.
  // SPA-фолбэк: любые не-API пути отдают index.html (роутинг на клиенте).
  const webRoot = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
  if (existsSync(join(webRoot, 'index.html'))) {
    app.register(fastifyStatic, { root: webRoot, wildcard: false });
    app.setNotFoundHandler((req, reply) => {
      if (req.method === 'GET' && !req.url.startsWith('/api')) {
        return reply.type('text/html').sendFile('index.html');
      }
      return reply.code(404).send({ error: 'NotFound' });
    });
  }

  return app;
}
