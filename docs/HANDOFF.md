# Jobio — Handoff (состояние проекта)

> Этот файл — точка входа для новой сессии. Прочитай его целиком, и ты в контексте.
> Дата последнего обновления: 2026-06-14.

## Что это
**Jobio** — мобильное приложение для международной релокации с ИИ-помощником в ядре.
Старое имя в PRD (`docs/ReloMate_PRD_v1.0.docx`) — ReloMate, переименовано в **Jobio**.
Владелец — Сергей (маркетолог, работает соло). Монорепо: `app/` (Expo RN), `backend/` (Fastify+Prisma+PostgreSQL), `docs/`.

## Стек
- **Backend:** Node.js 24 · Fastify 5 · TypeScript (ESM) · Prisma 6 · PostgreSQL · `@anthropic-ai/sdk`
- **App:** React Native (Expo 56) · React Navigation v7 · Zustand · React Query · expo-secure-store

## Ключевые продуктовые решения
- **Монетизация — кредиты (Вариант Б), НЕ время.** Отклонили «1 час ИИ» (LLM тарифицируется по токенам). Веса: `simple=1, plan=3, resume=5, cv=8, compare=10`. Тарифы FREE/START/PRO/PREMIUM = 30/300/1000/5000 кредитов/мес. PREMIUM «безлимит» = fair-use потолок.
- **Маршрутизация моделей** (рычаг косты): FREE→Haiku, START→Sonnet, PRO/PREMIUM→Opus на тяжёлом, иначе Sonnet. Модели: `claude-haiku-4-5`, `claude-sonnet-4-6`, `claude-opus-4-8`.
- **Цены Claude** (проверены на платформе): Opus $5/$25 за 1M, Sonnet $3/$15, Haiku $1/$5. API предоплатный (отдельно от подписки Claude Code), минимум ~$5.

## Что СДЕЛАНО и протестировано
**Backend (83 сквозных проверки, все зелёные):**
- Auth: email/пароль (bcrypt), JWT access(1ч)+refresh(30д) с ротацией, `/auth/me`. OAuth Google/Apple/phone — заглушки 501.
- ИИ-чат: SSE-стриминг (`POST /chat/message`), треды, история (50 сообщений), кредиты, маршрутизация, prompt caching системного промпта.
- Профиль (`GET/PATCH /profile`), Онбординг (`/onboarding`, `/onboarding/complete` → переносит в профиль).
- Вакансии (`/jobs` + избранное) — мок-провайдер `lib/jobsProvider.ts` под замену агрегатором.
- Страны (`/countries`) — 10 стран статикой `lib/countries.ts`.
- Визы (`/visa` по профилю) + трекер документов (`/visa/tasks`).
- CV-генератор (`POST /cv` через ИИ, списывает 8 кредитов).
- Документы (`/documents` — метаданные), Сообщество (`/community/feed`, `/post`).
- Подписка/paywall (`/subscription`, `/subscription/change` — мок IAP).

**App:** 5 табов (💬 Чат / 💼 Вакансии / 🌍 Гид / 👥 Сообщество / 👤 Профиль) + стеки. Auth-экраны, онбординг (5 шагов), чат со стримингом и счётчиком кредитов, профиль→(редактирование, документы, CV, paywall). Typecheck чист, Metro-бандл 908 модулей.

## Как запускать и тестировать
```bash
cd backend
npm install
npm run test:all     # typecheck + auth(17) + chat(17) + modules(49) = 83 проверки
npm run build        # прод-сборка в dist/
npm run dev          # dev-сервер (нужен реальный Postgres из .env)
npm run ai:ping      # проверка ANTHROPIC_API_KEY и баланса (1 дешёвый запрос на Haiku)
```
Тесты гоняются на **встраиваемом PGlite** (без установки Postgres) — см. `memory/jobio-local-db-testing.md`.

## Важные тех-нюансы (не потерять время)
1. Prisma + PGlite требует `?sslmode=disable` в DATABASE_URL (иначе P1001).
2. Нельзя два PrismaClient над одним PGlite (коллизия prepared statements). Тесты — in-process через `fastify.inject`, один `app.prisma`. SSE из inject приходит в `res.payload`.
3. `.env` грузится в `config.ts` через `process.loadEnvFile()`, но пропускается при `NODE_ENV=test` (чтобы не перетереть инлайн-переменные тестов).
4. ИИ-стаб: пустой `ANTHROPIC_API_KEY` или `AI_FAKE=1` → ответы-заглушки без вызова Claude (`lib/ai.ts`).

## Следующие шаги
1. **Завтра:** Сергей подключает ключ Anthropic (+$5 на баланс) → `ANTHROPIC_API_KEY` в `backend/.env` → `npm run ai:ping` → живой ИИ.
2. Живой прогон чата/CV, запуск в iOS-симуляторе.
3. Деплой: backend на Railway/Render (нужен реальный Postgres + env), app через EAS.

## Отложено (нужны внешние сервисы/креденшелы)
Карты+транспорт · realtime-чаты/группы · meetups · B2B-кабинет · push (APNs/FCM) · реальная загрузка файлов в S3/R2 · живой job-API · реальный IAP · OAuth Google/Apple/phone.
