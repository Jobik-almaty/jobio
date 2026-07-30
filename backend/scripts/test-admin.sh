#!/usr/bin/env bash
# Сквозные тесты админ-панели (/admin/*) на встраиваемом PostgreSQL (PGlite), in-process.
set -euo pipefail
cd "$(dirname "$0")/.."

PGPORT=5437
export DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:${PGPORT}/postgres?sslmode=disable&connection_limit=1"
export NODE_ENV=test
export AI_FAKE=1

echo "▶ Встраиваемый Postgres (PGlite) на :${PGPORT}"
PGLITE_PORT=${PGPORT} npx tsx src/test/pglite-server.ts &
PG=$!
trap "kill ${PG} 2>/dev/null || true" EXIT
for _ in $(seq 1 40); do nc -z 127.0.0.1 "${PGPORT}" 2>/dev/null && break; sleep 0.25; done

echo "▶ Применяю схему"
npx prisma db push --skip-generate --accept-data-loss >/dev/null

echo "▶ Прогоняю сценарии админ-панели"
npx tsx src/test/admin.flow.ts
