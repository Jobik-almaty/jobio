// Клиент ИИ-чата. Стриминг ответа читаем через XMLHttpRequest —
// в React Native нативный fetch не отдаёт тело по частям, а XHR растит responseText.
import { api, API_URL, refreshAuthToken } from './client';

export type Tier = 'FREE' | 'START' | 'PRO' | 'PREMIUM';
export type Credits = { tier: Tier; credits: number; periodResetAt: string };
export type RequestKind = 'simple' | 'plan' | 'resume' | 'cv' | 'compare';

export function getCredits(token: string) {
  return api<Credits>('/credits', { token });
}

export type Thread = { id: string; title: string; createdAt: string };
export type StoredMessage = { id: string; role: 'USER' | 'ASSISTANT'; content: string; createdAt: string };

export const getThreads = (token: string) => api<{ threads: Thread[] }>('/chat/threads', { token });
export const getThreadMessages = (token: string, id: string) =>
  api<{ messages: StoredMessage[] }>(`/chat/threads/${id}/messages`, { token });

type StreamHandlers = {
  onMeta?: (e: { threadId: string; model: string; kind: string; cost: number }) => void;
  onDelta?: (text: string) => void;
  onDone?: (e: { messageId: string; creditsSpent: number; creditsRemaining: number }) => void;
  onError?: (message: string) => void;
};

// Отправляет сообщение боту и стримит ответ. Возвращает функцию отмены.
// При 401 (истёкший токен) обновляет токен и повторяет стрим один раз.
export function streamMessage(
  token: string,
  body: { content: string; kind?: RequestKind; threadId?: string },
  h: StreamHandlers,
): () => void {
  let aborted = false;
  let current: XMLHttpRequest | null = null;

  const start = (tok: string, retried: boolean) => {
    const xhr = new XMLHttpRequest();
    current = xhr;
    xhr.open('POST', `${API_URL}/chat/message`);
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.setRequestHeader('Authorization', `Bearer ${tok}`);

    let consumed = 0; // сколько символов responseText уже разобрано
    let buffer = '';

    const flush = () => {
      let i: number;
      while ((i = buffer.indexOf('\n\n')) >= 0) {
        const chunk = buffer.slice(0, i);
        buffer = buffer.slice(i + 2);
        const line = chunk.split('\n').find((l) => l.startsWith('data: '));
        if (!line) continue;
        let evt: { type: string; [k: string]: unknown };
        try {
          evt = JSON.parse(line.slice(6));
        } catch {
          continue;
        }
        if (evt.type === 'meta') h.onMeta?.(evt as never);
        else if (evt.type === 'delta') h.onDelta?.(evt.text as string);
        else if (evt.type === 'done') h.onDone?.(evt as never);
        else if (evt.type === 'error') h.onError?.((evt.message as string) ?? 'Ошибка');
      }
    };

    xhr.onreadystatechange = () => {
      if (xhr.readyState < 3) return;
      if (xhr.status === 200) {
        const fresh = xhr.responseText.slice(consumed);
        consumed = xhr.responseText.length;
        buffer += fresh;
        flush();
      } else if (xhr.readyState === 4) {
        // Истёк access-токен — обновляем и повторяем стрим один раз.
        if (xhr.status === 401 && !retried && !aborted) {
          refreshAuthToken().then((newToken) => {
            if (aborted) return;
            if (newToken) start(newToken, true);
            else h.onError?.('Сессия истекла. Войдите снова.');
          });
          return;
        }
        // Прочие не-200 (например 402) приходят обычным JSON.
        try {
          h.onError?.(JSON.parse(xhr.responseText).message ?? `Ошибка ${xhr.status}`);
        } catch {
          h.onError?.(`Ошибка ${xhr.status}`);
        }
      }
    };
    xhr.onerror = () => h.onError?.('Нет связи с сервером');

    xhr.send(JSON.stringify(body));
  };

  start(token, false);
  return () => {
    aborted = true;
    current?.abort();
  };
}
