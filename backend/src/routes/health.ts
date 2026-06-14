import type { FastifyInstance } from 'fastify';

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  // Лёгкий health-check без зависимостей — для liveness-проб и smoke-теста.
  app.get('/health', async () => ({
    status: 'ok',
    service: 'jobio-backend',
    version: '0.1.0',
    timestamp: new Date().toISOString(),
  }));
}
