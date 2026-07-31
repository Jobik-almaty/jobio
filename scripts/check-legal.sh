#!/usr/bin/env bash
# Сверка версий правовых документов.
#
# Зачем: версия согласия живёт в backend/src/lib/legalDocs.ts, а текст, который человек
# реально читает, — в app/src/lib/legalText.ts и docs/legal/*.md. Если поправить текст и
# забыть поднять версию, согласия пользователей будут числиться на редакцию, которую они
# не видели: по ст. 8 закона РК № 94-V это уже не информированное согласие.
# Тесты такое не ловят — они сверяют версию саму с собой.
set -uo pipefail
cd "$(dirname "$0")/.."

VERSION=$(grep -o "privacyPolicyVersion: '[^']*'" backend/src/lib/legalDocs.ts | cut -d"'" -f2)
if [[ -z "${VERSION}" ]]; then
  echo "❌ Не нашёл privacyPolicyVersion в backend/src/lib/legalDocs.ts"
  exit 1
fi

FAIL=0
for f in app/src/lib/legalText.ts docs/legal/privacy-policy.ru.md \
         docs/legal/consent-personal-data.ru.md docs/legal/consent-cross-border.ru.md; do
  if ! grep -q "${VERSION}" "${f}"; then
    echo "❌ ${f}: не содержит актуальную версию ${VERSION}"
    FAIL=1
  fi
  # Дата в другом формате — след старой редакции, которую забыли обновить вместе с версией.
  STALE=$(grep -oE '20[0-9]{2}-[0-9]{2}-[0-9]{2}' "${f}" | grep -v "${VERSION}" | sort -u | tr '\n' ' ')
  if [[ -n "${STALE}" ]]; then
    echo "❌ ${f}: остались версии прошлых редакций: ${STALE}"
    FAIL=1
  fi
done

# Три вида согласия версионируются независимо, но текст политики один — если версии
# разъехались, значит один из документов правили, а другой нет.
for KEY in personalDataConsentVersion crossBorderConsentVersion updatedAt; do
  V=$(grep -o "${KEY}: '[^']*'" backend/src/lib/legalDocs.ts | cut -d"'" -f2)
  [[ "${V}" == "${VERSION}" ]] || echo "ℹ ${KEY}=${V} отличается от политики (${VERSION}) — так задумано только если правили один документ"
done

[[ ${FAIL} -eq 0 ]] && echo "✅ Версии правовых документов согласованы (${VERSION})"
exit ${FAIL}
