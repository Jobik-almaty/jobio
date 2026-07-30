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
    // Готовый preHandler для ролевой авторизации: authorize('ADMIN') проверяет
    // req.user.role и должен использоваться ПОСЛЕ authenticate (иначе req.user пуст).
    // Роль пишется в JWT и в схеме уже есть (USER/EMPLOYER/ADMIN), но в продукте пока
    // нет ни одного админского роута — поэтому хелпер существует про запас и никуда
    // не навешан.
    authorize: (...roles: string[]) => (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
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

  app.decorate('authorize', (...roles: string[]) => {
    return async (req: FastifyRequest, reply: FastifyReply) => {
      if (!roles.includes(req.user.role)) {
        reply.code(403).send({ error: 'Forbidden', message: 'Недостаточно прав' });
      }
    };
  });
});
