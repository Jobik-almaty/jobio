import type { FastifyInstance } from 'fastify';
import { config } from '../config.js';

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  // Лёгкий health-check без зависимостей — для liveness-проб и smoke-теста.
  // integrations — только булевы «ключ задан?», чтобы с прода было видно,
  // дошли ли переменные окружения (сами секреты не раскрываются).
  app.get('/health', async () => ({
    status: 'ok',
    service: 'jobio-backend',
    version: '0.1.1',
    timestamp: new Date().toISOString(),
    integrations: {
      anthropic: Boolean(config.anthropicApiKey),
      adzuna: Boolean(config.adzunaAppId && config.adzunaAppKey),
      resend: Boolean(config.resendApiKey),
    },
  }));
}
