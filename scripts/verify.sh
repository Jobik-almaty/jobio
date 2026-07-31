#!/usr/bin/env bash
# Полная проверка проекта одной командой: типы, тесты, сборка веба.
# Смысл — после любой правки убедиться, что ничего не сломано, до деплоя.
# Запуск: npm run verify (быстрая, без сборки) | npm run verify:full (со сборкой)
set -uo pipefail
cd "$(dirname "$0")/.."

FULL=0
[[ "${1:-}" == "--full" ]] && FULL=1

FAILED=()
step() {
  local name="$1"; shift
  echo ""
  echo "▶ ${name}"
  if "$@"; then
    echo "  ✅ ${name}"
  else
    echo "  ❌ ${name}"
    FAILED+=("${name}")
  fi
}

# Осиротевшие процессы прошлого прогона держат порты PGlite и валят тесты
# ошибкой P1001 — снимаем их заранее, иначе диагноз будет ложным.
pkill -9 -f "pglite-server|auth.flow|chat.flow|modules.flow|admin.flow|check-migrations" 2>/dev/null || true

# CHECKPOINT_DISABLE=1 обязателен: без него prisma/npx зависают на сетевой проверке.
step "Типы и тесты backend (auth + chat + modules + админка)" \
  env CHECKPOINT_DISABLE=1 npm --prefix backend run test:all

# Тесты поднимают схему через `prisma db push`, то есть прямо из schema.prisma и
# мимо миграций. Сами миграционные SQL при этом не выполняются ни разу, а на проде
# они накатываются при старте — упавшая миграция кладёт сервер. Проверяем отдельно.
step "Миграции применяются и совпадают со схемой" \
  env CHECKPOINT_DISABLE=1 bash backend/scripts/check-migrations.sh

# Текст согласия и его версия лежат в разных файлах. Забыть поднять версию после
# правки текста — значит записать согласия людей на редакцию, которой они не видели.
step "Версии правовых документов согласованы" \
  bash scripts/check-legal.sh

step "Типы приложения (app)" \
  npx --prefix app tsc --noEmit --project app/tsconfig.json

if [[ "${FULL}" == "1" ]]; then
  # Сборка веба ловит то, что не видит tsc: нативные модули без веб-реализации,
  # сломанные импорты ассетов. Панель и приложение открываются в браузере,
  # поэтому перед деплоем это обязательный шаг.
  step "Сборка веб-версии (expo export)" \
    bash -c 'cd app && CI=1 npx expo export -p web --clear >/dev/null'
fi

echo ""
if [[ ${#FAILED[@]} -eq 0 ]]; then
  echo "✅ Всё чисто. Можно коммитить и деплоить."
  exit 0
fi

echo "❌ Провалено: ${#FAILED[@]}"
for f in "${FAILED[@]}"; do echo "   — ${f}"; done
echo ""
echo "Ничего не деплой, пока не станет зелёным."
exit 1
