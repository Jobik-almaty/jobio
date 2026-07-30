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

// Refresh-токен был единственным секретом в схеме, лежавшим в БД открытым текстом
// (30-дневный ключ к аккаунту). Значение уже случайное и длинное (48 байт), поэтому
// достаточно быстрого sha256 — медленный bcrypt тут не нужен, а поиск по БД должен
// идти точным сравнением по хэшу. Колонку менять нельзя (schema.prisma заморожен),
// поэтому хэш пишем в то же поле token — старые, ранее выданные токены (хранившие
// сырое значение) после этой правки перестанут находиться по хэшу и станут
// недействительными; это приемлемо — пользователям потребуется войти заново.
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// Маркер «токен уже использован при ротации»: тот же sha256-хэш, но с префиксом.
// Отдельного булева поля в схеме нет и добавить нельзя без миграции, поэтому вместо
// удаления строки при ротации мы переписываем в неё этот маркер — так можно отличить
// повторное предъявление уже обменянного токена (похоже на кражу) от токена,
// которого никогда не было или который просто истёк.
const USED_PREFIX = 'used:';
export function usedTokenMarker(hash: string): string {
  return `${USED_PREFIX}${hash}`;
}

// Выпускает access-JWT и сохраняет opaque refresh-токен в БД (в виде хэша).
export async function issueTokens(
  app: FastifyInstance,
  userId: string,
  role: string,
): Promise<AuthTokens> {
  const accessToken = app.jwt.sign({ sub: userId, role }, { expiresIn: config.jwtAccessTtl });
  const refreshToken = crypto.randomBytes(48).toString('base64url');
  await app.prisma.refreshToken.create({
    data: {
      token: hashToken(refreshToken),
      userId,
      expiresAt: new Date(Date.now() + parseTtl(config.jwtRefreshTtl)),
    },
  });
  return { accessToken, refreshToken };
}

// Чистит использованные (ротацией) записи, у которых истёк исходный TTL —
// иначе таблица росла бы бесконечно, так как ротация теперь не удаляет строку,
// а помечает её used-маркером (см. usedTokenMarker выше).
export async function cleanupUsedTokens(app: FastifyInstance): Promise<void> {
  await app.prisma.refreshToken.deleteMany({
    where: { token: { startsWith: USED_PREFIX }, expiresAt: { lt: new Date() } },
  });
}
