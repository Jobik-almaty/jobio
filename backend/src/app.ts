import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import sensible from '@fastify/sensible';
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
import { cvRoutes } from './routes/cv.js';
import { documentsRoutes } from './routes/documents.js';
import { communityRoutes } from './routes/community.js';
import { subscriptionRoutes } from './routes/subscription.js';

export function buildApp(): FastifyInstance {
  const app = Fastify({
    // 15 МБ — под загрузку документов как base64 data-URI (паспорт/диплом).
    // При переходе на S3/R2 тело снова станет лёгким (только ссылка), лимит можно вернуть.
    bodyLimit: 15 * 1024 * 1024,
    logger: isProd
      ? true
      : { transport: { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } } },
  });

  // Инфраструктурные плагины
  app.register(cors, { origin: true });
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
  app.register(cvRoutes);
  app.register(documentsRoutes);
  app.register(communityRoutes);
  app.register(subscriptionRoutes);

  return app;
}
