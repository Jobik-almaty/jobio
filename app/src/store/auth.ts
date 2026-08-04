// Глобальное состояние аутентификации (Zustand).
// Держит статус сессии, пользователя и access-токен; refresh — в SecureStore.
import { create } from 'zustand';
import * as authApi from '../api/auth';
import type { AuthUser, Locale } from '../api/auth';
import { ApiError, setRefreshHandler } from '../api/client';
import { getOnboarding } from '../api/profile';
import { clearTokens, getAccessToken, getRefreshToken, saveTokens } from '../lib/storage';
import { queryClient } from '../lib/queryClient';

// Статус завершённости онбординга с бэкенда (не валит логин при ошибке).
// При сбое считаем онбординг пройденным: гонять действующего пользователя по анкете
// из-за моргнувшей сети хуже, чем не показать её новичку (её видно из профиля).
async function fetchOnboarded(token: string): Promise<boolean> {
  try {
    return (await getOnboarding(token)).onboarding.completed;
  } catch {
    return true;
  }
}

type Status = 'loading' | 'signedOut' | 'signedIn';

type AuthState = {
  status: Status;
  user: AuthUser | null;
  accessToken: string | null;
  onboarded: boolean;
  bootstrap: () => Promise<void>;
  signUp: (email: string, password: string, consents: authApi.Consents, locale?: Locale) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signInWithProvider: (
    provider: 'google' | 'apple',
    idToken: string,
    consents?: authApi.Consents,
  ) => Promise<void>;
  resetPassword: (email: string, code: string, newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<string | null>;
  completeOnboarding: () => void;
};

export const useAuth = create<AuthState>((set) => ({
  status: 'loading',
  user: null,
  accessToken: null,
  onboarded: false,

  // Восстановление сессии при запуске: проверяем access, при истечении — рефрешим.
  // Любая ошибка обязана привести к терминальному статусу (signedOut), иначе
  // экран навсегда залипнет на тёмном сплэше (status='loading').
  bootstrap: async () => {
    try {
      const access = await getAccessToken();
      if (!access) return set({ status: 'signedOut' });
      try {
        const { user } = await authApi.fetchMe(access);
        const onboarded = await fetchOnboarded(access);
        set({ status: 'signedIn', user, accessToken: access, onboarded });
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          const refresh = await getRefreshToken();
          if (refresh) {
            try {
              const t = await authApi.refreshTokens(refresh);
              await saveTokens(t.accessToken, t.refreshToken);
              const { user } = await authApi.fetchMe(t.accessToken);
              const onboarded = await fetchOnboarded(t.accessToken);
              return set({ status: 'signedIn', user, accessToken: t.accessToken, onboarded });
            } catch {
              /* провал рефреша — выходим */
            }
          }
        }
        await clearTokens().catch(() => {});
        set({ status: 'signedOut', user: null, accessToken: null });
      }
    } catch {
      // Сбой чтения хранилища/сети и т.п. — не зависаем на загрузке.
      set({ status: 'signedOut', user: null, accessToken: null });
    }
  },

  signUp: async (email, password, consents, locale) => {
    const res = await authApi.register(email, password, consents, locale);
    await saveTokens(res.accessToken, res.refreshToken);
    set({ status: 'signedIn', user: res.user, accessToken: res.accessToken });
  },

  signIn: async (email, password) => {
    const res = await authApi.login(email, password);
    await saveTokens(res.accessToken, res.refreshToken);
    const onboarded = await fetchOnboarded(res.accessToken);
    set({ status: 'signedIn', user: res.user, accessToken: res.accessToken, onboarded });
  },

  // Вход через Google/Apple. Сервер сам решает, вход это или регистрация: аккаунт
  // ищется по идентификатору у провайдера, затем по подтверждённому email.
  signInWithProvider: async (provider, idToken, consents) => {
    const res = await authApi.providerSignIn(provider, idToken, consents);
    await saveTokens(res.accessToken, res.refreshToken);
    const onboarded = await fetchOnboarded(res.accessToken);
    set({ status: 'signedIn', user: res.user, accessToken: res.accessToken, onboarded });
  },

  // Сброс пароля по коду из письма: backend возвращает токены — входим сразу.
  resetPassword: async (email, code, newPassword) => {
    const res = await authApi.resetPassword(email, code, newPassword);
    await saveTokens(res.accessToken, res.refreshToken);
    const onboarded = await fetchOnboarded(res.accessToken);
    set({ status: 'signedIn', user: res.user, accessToken: res.accessToken, onboarded });
  },

  signOut: async () => {
    const refresh = await getRefreshToken();
    if (refresh) await authApi.logout(refresh).catch(() => {});
    await clearTokens();
    // Профиль, чаты и документы остались бы в кэше и показались следующему вошедшему.
    queryClient.clear();
    set({ status: 'signedOut', user: null, accessToken: null, onboarded: false });
  },

  // Обновляет access-токен по refresh. Вызывается HTTP-клиентом при 401 на лету
  // (а не только при старте). При провале рефреша — выход из сессии.
  refreshSession: async () => {
    const refresh = await getRefreshToken();
    if (refresh) {
      try {
        const t = await authApi.refreshTokens(refresh);
        await saveTokens(t.accessToken, t.refreshToken);
        set({ accessToken: t.accessToken });
        return t.accessToken;
      } catch {
        /* провал рефреша — выходим ниже */
      }
    }
    await clearTokens();
    queryClient.clear();
    set({ status: 'signedOut', user: null, accessToken: null });
    return null;
  },

  completeOnboarding: () => set({ onboarded: true }),
}));

// Регистрируем рефреш в HTTP-клиенте: при 401 он обновит токен и повторит запрос.
setRefreshHandler(() => useAuth.getState().refreshSession());
