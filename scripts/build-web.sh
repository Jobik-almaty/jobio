#!/usr/bin/env bash
# Сборка веб-версии приложения и укладка в backend/public,
# откуда её раздаёт сам backend (один сервис = API + сайт).
set -euo pipefail
cd "$(dirname "$0")/.."

echo "▶ Экспорт веб-бандла (expo export)"
(cd app && npx expo export -p web)

echo "▶ Копирую в backend/public"
rm -rf backend/public
cp -R app/dist backend/public

echo "✅ Готово: backend/public ($(du -sh backend/public | cut -f1))"
