import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { config } from '../config.js';

export type AuthTokens = { accessToken: string; refreshToken: string };

// '30d' | '1h' | '15m' | '45s' → миллисекунды
export function parseTtl(ttl: string): number {
  const m = /^(\d+)([smhd])$/.exec(ttl.trim());
  if (!m) throw new Error(`Некорректный TTL: ${ttl}`);
  const n = Number(m[1]);
  const unit = { s: 1e3, m: 6e4, h: 36e5, d: 864e5 }[m[2] as 's' | 'm' | 'h' | 'd'];
  return n * unit;
}

// Выпускает access-JWT и сохраняет opaque refresh-токен в БД.
export async function issueTokens(
  app: FastifyInstance,
  userId: string,
  role: string,
): Promise<AuthTokens> {
  const accessToken = app.jwt.sign({ sub: userId, role }, { expiresIn: config.jwtAccessTtl });
  const refreshToken = crypto.randomBytes(48).toString('base64url');
  await app.prisma.refreshToken.create({
    data: { token: refreshToken, userId, expiresAt: new Date(Date.now() + parseTtl(config.jwtRefreshTtl)) },
  });
  return { accessToken, refreshToken };
}
