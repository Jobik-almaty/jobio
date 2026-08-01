// Тонкий HTTP-клиент к backend Jobio.
// Базовый URL, по приоритету:
//   1) EXPO_PUBLIC_API_URL (задаётся при сборке под прод),
//   2) app.json → expo.extra.apiUrl (dev-значение, localhost),
//   3) на вебе — тот же origin, что и сайт (устаревший запасной вариант с тех
//      времён, когда backend раздавал сайт сам; теперь сайт на Vercel, и этот
//      путь означает, что переменную забыли задать — ниже про это предупреждение).
import { Platform } from 'react-native';
import Constants from 'expo-constants';

function resolveApiUrl(): string {
  // Хвостовой слэш склеился бы с путём в `//auth/login`, поэтому срезаем.
  const strip = (url: string) => url.replace(/\/+$/, '');

  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return strip(fromEnv);

  if (Platform.OS === 'web' && typeof window !== 'undefined' && !window.location.origin.includes('localhost:8081')) {
    // Фолбэк верен, только когда сайт и API на одном домене. Если фронт живёт
    // отдельно (Vercel), запросы уйдут в никуда — предупреждаем явно, иначе
    // симптом выглядит как «сервер сломался».
    if (!__DEV__) {
      console.warn(
        '[Jobio] EXPO_PUBLIC_API_URL не задан при сборке — запросы уйдут на',
        window.location.origin,
        '. Задайте переменную в настройках хостинга и пересоберите.',
      );
    }
    return strip(window.location.origin);
  }
  return strip((Constants.expoConfig?.extra?.apiUrl as string | undefined) ?? 'http://localhost:3000');
}

const API_URL = resolveApiUrl();

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

type Options = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string | null;
};

// Обновление access-токена при 401. Обработчик регистрирует auth-стор
// (через setRefreshHandler), чтобы не было циклического импорта client ↔ store.
// Возвращает новый access-токен или null, если рефреш невозможен.
type RefreshFn = () => Promise<string | null>;
let refreshHandler: RefreshFn | null = null;
let refreshing: Promise<string | null> | null = null;

export function setRefreshHandler(fn: RefreshFn | null): void {
  refreshHandler = fn;
}

// Single-flight: параллельные 401 не запускают несколько рефрешей.
function runRefresh(): Promise<string | null> {
  if (!refreshHandler) return Promise.resolve(null);
  if (!refreshing) {
    refreshing = refreshHandler().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

// Публичный доступ к рефрешу для не-fetch путей (например, SSE-стрим чата через XHR).
export function refreshAuthToken(): Promise<string | null> {
  return runRefresh();
}

export async function api<T>(path: string, opts: Options = {}, _retried = false): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method: opts.method ?? 'GET',
    headers: {
      // Content-Type только когда есть тело: на GET он лишний и раздувает
      // список заголовков в CORS-preflight после переезда фронта на свой домен.
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });

  // Истёк access-токен — пробуем обновить через refresh и повторить запрос один раз.
  if (res.status === 401 && opts.token && !_retried && refreshHandler) {
    const newToken = await runRefresh();
    if (newToken) return api<T>(path, { ...opts, token: newToken }, true);
  }

  if (!res.ok) {
    const msg = await res.text().catch(() => res.statusText);
    throw new ApiError(res.status, msg);
  }

  // 204 (DELETE, logout) и пустое тело — разбирать нечего, иначе res.json() бросит.
  if (res.status === 204 || res.headers.get('content-length') === '0') {
    return undefined as T;
  }

  try {
    return (await res.json()) as T;
  } catch {
    // Вместо «Что-то пошло не так»: обычно сюда попадает HTML — значит запрос
    // ушёл не на API, а на сам сайт (не задан EXPO_PUBLIC_API_URL).
    throw new ApiError(res.status, 'Сервер вернул неожиданный ответ. Проверьте адрес API.');
  }
}

export { API_URL };
