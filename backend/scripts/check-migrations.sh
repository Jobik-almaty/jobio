#!/usr/bin/env bash
# Проверка миграций: применяет всю цепочку SQL-миграций на чистую базу и сверяет
# результат со schema.prisma.
#
# Зачем отдельный скрипт: сквозные тесты поднимают схему через `prisma db push`,
# то есть напрямую из schema.prisma, минуя миграции. Ошибка в миграционном SQL
# тестами не ловится вообще, а на проде `prisma migrate deploy` выполняется при
# старте — упавшая миграция кладёт сервер. Этот скрипт закрывает разрыв.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT=5438
export DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:${PORT}/postgres?sslmode=disable&connection_limit=1"
export NODE_ENV=test

echo "▶ Поднимаю встраиваемый Postgres (PGlite) на :${PORT}"
PGLITE_PORT=${PORT} npx tsx src/test/pglite-server.ts &
SERVER_PID=$!
trap "kill ${SERVER_PID} 2>/dev/null || true" EXIT

for _ in $(seq 1 40); do
  if nc -z 127.0.0.1 "${PORT}" 2>/dev/null; then break; fi
  sleep 0.25
done

echo "▶ Применяю цепочку миграций (как на проде)"
npx prisma migrate deploy

echo "▶ Сверяю получившуюся базу со schema.prisma"
DIFF=$(npx prisma migrate diff --from-url "${DATABASE_URL}" --to-schema-datamodel prisma/schema.prisma --script)
if echo "${DIFF}" | grep -qv "^--"; then
  if echo "${DIFF}" | grep -qiE "CREATE|ALTER|DROP"; then
    echo "❌ Миграции расходятся со схемой. Недостающий SQL:"
    echo "${DIFF}"
    exit 1
  fi
fi
echo "✅ Миграции применяются и совпадают со schema.prisma"
