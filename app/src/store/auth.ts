// Глобальное состояние аутентификации (Zustand).
// Держит статус сессии, пользователя и access-токен; refresh — в SecureStore.
import { create } from 'zustand';
import * as authApi from '../api/auth';
import type { AuthUser, Locale } from '../api/auth';
import { ApiError, setRefreshHandler } from '../api/client';
import { clearTokens, getAccessToken, getRefreshToken, saveTokens } from '../lib/storage';

type Status = 'loading' | 'signedOut' | 'signedIn';

type AuthState = {
  status: Status;
  user: AuthUser | null;
  accessToken: string | null;
  onboarded: boolean;
  bootstrap: () => Promise<void>;
  signUp: (email: string, password: string, locale?: Locale) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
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
  bootstrap: async () => {
    const access = await getAccessToken();
    if (!access) return set({ status: 'signedOut' });
    try {
      const { user } = await authApi.fetchMe(access);
      set({ status: 'signedIn', user, accessToken: access });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        const refresh = await getRefreshToken();
        if (refresh) {
          try {
            const t = await authApi.refreshTokens(refresh);
            await saveTokens(t.accessToken, t.refreshToken);
            const { user } = await authApi.fetchMe(t.accessToken);
            return set({ status: 'signedIn', user, accessToken: t.accessToken });
          } catch {
            /* провал рефреша — выходим */
          }
        }
      }
      await clearTokens();
      set({ status: 'signedOut', user: null, accessToken: null });
    }
  },

  signUp: async (email, password, locale) => {
    const res = await authApi.register(email, password, locale);
    await saveTokens(res.accessToken, res.refreshToken);
    set({ status: 'signedIn', user: res.user, accessToken: res.accessToken });
  },

  signIn: async (email, password) => {
    const res = await authApi.login(email, password);
    await saveTokens(res.accessToken, res.refreshToken);
    set({ status: 'signedIn', user: res.user, accessToken: res.accessToken });
  },

  signOut: async () => {
    const refresh = await getRefreshToken();
    if (refresh) await authApi.logout(refresh).catch(() => {});
    await clearTokens();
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
    set({ status: 'signedOut', user: null, accessToken: null });
    return null;
  },

  completeOnboarding: () => set({ onboarded: true }),
}));

// Регистрируем рефреш в HTTP-клиенте: при 401 он обновит токен и повторит запрос.
setRefreshHandler(() => useAuth.getState().refreshSession());
