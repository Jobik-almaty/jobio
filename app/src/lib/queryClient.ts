import { QueryClient } from '@tanstack/react-query';

// Данные считаем «свежими» минуту и не перезапрашиваем при каждом переключении
// вкладок/фокусе — это убирает лишние сетевые запросы и подвисания экранов.
// Клиент живёт отдельным модулем, чтобы стор аутентификации мог очистить кэш
// при выходе: иначе следующий вошедший увидит данные предыдущего.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      retry: 1,
    },
  },
});
