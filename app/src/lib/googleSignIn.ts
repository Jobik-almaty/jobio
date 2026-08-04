// Вход через Google на вебе (Google Identity Services).
//
// Схема простая: библиотека Google рисует свою кнопку, человек выбирает аккаунт во
// всплывающем окне, и в callback приходит `credential` — подписанный Google JWT
// (id_token). Мы просто передаём его на бэкенд, который проверяет подпись; сам
// браузер никаких секретов не держит, а client_id секретом не является.
//
// Библиотеку обязательно грузить с адреса Google: копия у себя не поддерживается
// (документация прямо предупреждает, что она сломается при изменениях на их стороне).
import { Platform } from 'react-native';

const SCRIPT_URL = 'https://accounts.google.com/gsi/client';

/** Задаётся при сборке (Vercel → Environment Variables). Пусто = кнопки нет. */
export const googleClientId = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ?? '';

export const googleSignInAvailable = Platform.OS === 'web' && googleClientId.length > 0;

type CredentialResponse = { credential?: string };

type GoogleIdApi = {
  initialize(options: {
    client_id: string;
    callback: (response: CredentialResponse) => void;
    ux_mode?: 'popup' | 'redirect';
    auto_select?: boolean;
  }): void;
  renderButton(parent: HTMLElement, options: Record<string, unknown>): void;
};

declare global {
  // eslint-disable-next-line no-var
  var google: { accounts: { id: GoogleIdApi } } | undefined;
}

let pending: Promise<GoogleIdApi> | null = null;

/** Грузит библиотеку Google один раз на всё приложение и отдаёт её API. */
export function loadGoogleSignIn(): Promise<GoogleIdApi> {
  if (!googleSignInAvailable) {
    return Promise.reject(new Error('Вход через Google не настроен'));
  }
  if (globalThis.google?.accounts?.id) {
    return Promise.resolve(globalThis.google.accounts.id);
  }
  if (pending) return pending;

  pending = new Promise<GoogleIdApi>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_URL}"]`);
    const script = existing ?? document.createElement('script');
    const onLoad = () => {
      const api = globalThis.google?.accounts?.id;
      if (api) resolve(api);
      else reject(new Error('Библиотека Google загрузилась, но API недоступен'));
    };
    // Блокировщики рекламы и корпоративные прокси часто режут этот адрес — тогда
    // кнопки просто не будет, а вход по паролю продолжит работать.
    const onError = () => reject(new Error('Не удалось загрузить библиотеку Google'));
    script.addEventListener('load', onLoad);
    script.addEventListener('error', onError);
    if (!existing) {
      script.src = SCRIPT_URL;
      script.async = true;
      document.head.appendChild(script);
    }
  });
  // Провал загрузки не должен залипать навсегда: следующая попытка начнётся заново.
  pending.catch(() => {
    pending = null;
  });
  return pending;
}
