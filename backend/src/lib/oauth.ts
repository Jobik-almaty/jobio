// Проверка ID-токенов внешних провайдеров входа (Google, Apple).
//
// Оба провайдера — обычный OpenID Connect: браузер получает подписанный JWT
// (id_token), присылает его нам, а мы проверяем подпись публичным ключом
// провайдера и три вещи, без которых токен ничего не доказывает:
//   issuer   — токен выпущен именно этим провайдером, а не похожим сервисом;
//   audience — токен выпущен ДЛЯ нашего приложения. Без этой проверки чужое
//              приложение, у которого тот же пользователь тоже входил через
//              Google, могло бы прислать нам свой токен и войти под ним;
//   exp/iat  — токен не просрочен (проверяет сама jose).
//
// Ключи провайдера тянутся по сети и кэшируются внутри createRemoteJWKSet —
// отдельного кэша заводить не нужно.
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';

export type OidcProvider = 'google' | 'apple';

export type OidcProfile = {
  provider: OidcProvider;
  /** Идентификатор пользователя у провайдера (claim `sub`). Постоянный, в отличие от email. */
  subject: string;
  email: string | null;
  emailVerified: boolean;
};

export type OidcVerifier = (provider: OidcProvider, idToken: string) => Promise<OidcProfile>;

/** Провайдер отверг токен: подпись, срок, чужой audience. Роут отвечает на это 401. */
export class OidcError extends Error {}

const PROVIDERS: Record<OidcProvider, { jwksUrl: string; issuers: string[] }> = {
  google: {
    jwksUrl: 'https://www.googleapis.com/oauth2/v3/certs',
    // Google исторически выпускает токены с двумя вариантами issuer — со схемой и без.
    issuers: ['https://accounts.google.com', 'accounts.google.com'],
  },
  apple: {
    jwksUrl: 'https://appleid.apple.com/auth/keys',
    issuers: ['https://appleid.apple.com'],
  },
};

/**
 * `email_verified` у обоих провайдеров приходит то булевым, то строкой "true"
 * (историческая особенность Google). Всё, что не равно этим двум значениям,
 * считаем неподтверждённым — по этому флагу дальше решается привязка к
 * существующему аккаунту, ошибаться в либеральную сторону тут нельзя.
 */
function isEmailVerified(claim: unknown): boolean {
  return claim === true || claim === 'true';
}

/**
 * Верификатор с произвольным источником ключей. Боевой код ходит за ключами к
 * провайдеру (createOidcVerifier ниже), тесты подставляют локальный набор — и тогда
 * проверяется настоящая логика (issuer, audience, срок, подпись), а не заглушка.
 */
export function createVerifierWithKeys(
  clientIds: Record<OidcProvider, string>,
  getKeys: (provider: OidcProvider) => JWTVerifyGetKey,
): OidcVerifier {
  return async (provider, idToken) => {
    const audience = clientIds[provider];
    if (!audience) {
      throw new OidcError(`Провайдер ${provider} не настроен`);
    }
    const keys = getKeys(provider);
    let payload;
    try {
      ({ payload } = await jwtVerify(idToken, keys, {
        issuer: PROVIDERS[provider].issuers,
        audience,
      }));
    } catch (err) {
      throw new OidcError(`Токен ${provider} не прошёл проверку: ${(err as Error).message}`);
    }
    if (typeof payload.sub !== 'string' || !payload.sub) {
      throw new OidcError('В токене нет идентификатора пользователя');
    }
    const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : null;
    return {
      provider,
      subject: payload.sub,
      email,
      emailVerified: !!email && isEmailVerified(payload.email_verified),
    };
  };
}

export function createOidcVerifier(clientIds: Record<OidcProvider, string>): OidcVerifier {
  // Набор ключей создаётся один раз на провайдера: внутри него живёт кэш, и новый
  // экземпляр на каждый вход означал бы поход в сеть за ключами при каждом логине.
  const keySets = new Map<OidcProvider, JWTVerifyGetKey>();
  return createVerifierWithKeys(clientIds, (provider) => {
    let keys = keySets.get(provider);
    if (!keys) {
      keys = createRemoteJWKSet(new URL(PROVIDERS[provider].jwksUrl));
      keySets.set(provider, keys);
    }
    return keys;
  });
}
