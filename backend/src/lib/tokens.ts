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
// идти точным сравнением по хэшу. Хэш пишем в то же поле token.
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// Окно, в котором повторное предъявление уже ротированного токена считается
// гонкой клиента, а не кражей. Две открытые вкладки сайта обновляют токен
// независимо друг от друга и приходят с одним и тем же значением; без этого
// окна вторая вкладка отзывала бы все сессии пользователя на всех устройствах.
// Настоящая кража проявляется позже, когда легальный клиент уже сменил токен.
export const ROTATION_GRACE_MS = 60_000;

// Ищет строку по refresh-токену: сначала по хэшу, затем по сырому значению.
//
// ПЕРЕХОДНЫЙ КОД. До перехода на хэширование токены лежали в базе открытым
// текстом, и на момент релиза таких живых сессий было 57. Без поиска по сырому
// значению все они разом стали бы недействительными — при том, что письма для
// восстановления пароля ещё не настроены (RESEND_API_KEY пуст), и часть людей
// просто потеряла бы доступ. При первой же ротации строка перезаписывается
// хэшем, поэтому окно закрывается само не позже, чем за 30 дней (TTL refresh).
// После этого срока функцию можно упростить до поиска по одному хэшу.
export async function findRefreshRow(app: FastifyInstance, rawToken: string) {
  const byHash = await app.prisma.refreshToken.findUnique({ where: { token: hashToken(rawToken) } });
  if (byHash) return byHash;
  return app.prisma.refreshToken.findUnique({ where: { token: rawToken } });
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
