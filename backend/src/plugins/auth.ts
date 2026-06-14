import fp from 'fastify-plugin';
import type { FastifyReply, FastifyRequest } from 'fastify';

// Типизация полезной нагрузки JWT.
declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { sub: string; role: string };
    user: { sub: string; role: string };
  }
}

declare module 'fastify' {
  interface FastifyInstance {
    authenticate: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

// preHandler-декоратор для защищённых маршрутов: проверяет access-токен.
export const authPlugin = fp(async (app) => {
  app.decorate('authenticate', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      await req.jwtVerify();
    } catch {
      reply.code(401).send({ error: 'Unauthorized', message: 'Невалидный или истёкший токен' });
    }
  });
});
