import { ApiError } from '../api/client';

// Превращает ошибку запроса в человекочитаемое сообщение.
export function humanError(e: unknown): string {
  if (e instanceof ApiError) {
    try {
      const parsed = JSON.parse(e.message) as { message?: string };
      if (parsed.message) return parsed.message;
    } catch {
      /* тело не JSON */
    }
    if (e.status === 0) return 'Нет связи с сервером. Запущен ли backend?';
    return `Ошибка ${e.status}`;
  }
  if (e instanceof TypeError) return 'Нет связи с сервером. Запущен ли backend?';
  return 'Что-то пошло не так. Попробуйте ещё раз.';
}
