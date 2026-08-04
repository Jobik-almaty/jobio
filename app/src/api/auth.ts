// Вызовы auth-эндпоинтов backend.
import { api } from './client';

export type Locale = 'RU' | 'EN' | 'KK';

export type AuthUser = {
  id: string;
  email: string | null;
  phone: string | null;
  locale: Locale;
  role: string;
};

export type AuthResponse = {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
};

// Согласия обязательны и проверяются сервером (400 без них): регистрация без
// явного согласия на обработку данных юридически невозможна.
export type Consents = { acceptPersonalData: boolean; acceptCrossBorder: boolean };

export function register(email: string, password: string, consents: Consents, locale?: Locale) {
  return api<AuthResponse>('/auth/register', {
    method: 'POST',
    body: { email, password, locale, ...consents },
  });
}

export function login(email: string, password: string) {
  return api<AuthResponse>('/auth/login', { method: 'POST', body: { email, password } });
}

/**
 * Вход через провайдера: idToken получен у Google/Apple в браузере, подпись
 * проверяет сервер. Согласия нужны только когда аккаунта ещё нет — если их не
 * передать, сервер ответит 428, и мы попросим человека поставить галочки.
 * Отправляем только выставленные согласия: `false` сервер считает ошибкой запроса,
 * а не отказом (согласие обязано быть осознанным действием).
 */
export function providerSignIn(
  provider: 'google' | 'apple',
  idToken: string,
  consents?: Consents,
  locale?: Locale,
) {
  return api<AuthResponse>(`/auth/${provider}`, {
    method: 'POST',
    body: {
      idToken,
      locale,
      ...(consents?.acceptPersonalData ? { acceptPersonalData: true } : {}),
      ...(consents?.acceptCrossBorder ? { acceptCrossBorder: true } : {}),
    },
  });
}

export function fetchMe(token: string) {
  return api<{ user: AuthUser }>('/auth/me', { token });
}

export function refreshTokens(refreshToken: string) {
  return api<{ accessToken: string; refreshToken: string }>('/auth/refresh', {
    method: 'POST',
    body: { refreshToken },
  });
}

export function forgotPassword(email: string) {
  return api<{ ok: boolean }>('/auth/forgot', { method: 'POST', body: { email } });
}

export function resetPassword(email: string, code: string, newPassword: string) {
  return api<AuthResponse>('/auth/reset', { method: 'POST', body: { email, code, newPassword } });
}

export function logout(refreshToken: string) {
  return api<void>('/auth/logout', { method: 'POST', body: { refreshToken } });
}
