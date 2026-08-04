#!/usr/bin/env bash
# Сквозной тест аутентификации на встраиваемом PostgreSQL (PGlite).
# Не требует установленной СУБД и не оставляет работающих сервисов.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT=5433
export DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:${PORT}/postgres?sslmode=disable&connection_limit=1"
export NODE_ENV=test
# Google настроен, Apple — намеренно нет: так в одном прогоне проверяются и рабочий
# вход через провайдера, и честный отказ у выключенного. Значение должно совпадать
# с TEST_GOOGLE_CLIENT_ID в auth.flow.ts — это audience подписываемых там токенов.
export GOOGLE_CLIENT_ID="jobio-test.apps.googleusercontent.com"
unset APPLE_CLIENT_ID

echo "▶ Поднимаю встраиваемый Postgres (PGlite) на :${PORT}"
npx tsx src/test/pglite-server.ts &
SERVER_PID=$!
trap "kill ${SERVER_PID} 2>/dev/null || true" EXIT

# Ждём, пока откроется порт
for _ in $(seq 1 40); do
  if nc -z 127.0.0.1 "${PORT}" 2>/dev/null; then break; fi
  sleep 0.25
done

echo "▶ Применяю схему Prisma"
npx prisma db push --skip-generate --accept-data-loss >/dev/null

echo "▶ Прогоняю сценарий аутентификации"
npx tsx src/test/auth.flow.ts
