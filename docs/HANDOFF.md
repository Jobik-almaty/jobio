# Jobio — Handoff (состояние проекта)

> Этот файл — точка входа для новой сессии. Прочитай его целиком, и ты в контексте.
> Дата последнего обновления: 2026-06-14 (сессия: git, Neon, iOS-симулятор).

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

### Запуск вживую (dev) — настроено в сессии 2026-06-14
- **БД:** облачный **Neon** (Postgres). `DATABASE_URL` в `backend/.env` — прямое (unpooled) подключение `...neon.tech/neondb?sslmode=require` (без `-pooler`: транзакционный пулер ломает prepared statements Prisma). Схема применена миграцией `prisma/migrations/20260614102639_init` (в git). Реальные данные персистятся (auth проверен сквозняком).
- **iOS-симулятор:** работает. Поставлен полный **Xcode** + iOS 26.5 runtime. Запуск: симулятор `iPhone 17 Pro`, затем в `app/` — `npx expo start --ios` (без `CI=1` — иначе CLI выходит на «Fetching Expo Go» и не доустанавливает Expo Go). Бандл 1034 модуля, app ходит в backend по LAN (`exp://<lan-ip>:8081`, API на `localhost:3000`).

## Важные тех-нюансы (не потерять время)
1. Prisma + PGlite требует `?sslmode=disable` в DATABASE_URL (иначе P1001).
2. Нельзя два PrismaClient над одним PGlite (коллизия prepared statements). Тесты — in-process через `fastify.inject`, один `app.prisma`. SSE из inject приходит в `res.payload`.
3. `.env` грузится в `config.ts` через `process.loadEnvFile()`, но пропускается при `NODE_ENV=test` (чтобы не перетереть инлайн-переменные тестов).
4. ИИ-стаб: пустой `ANTHROPIC_API_KEY` или `AI_FAKE=1` → ответы-заглушки без вызова Claude (`lib/ai.ts`).

## Следующие шаги
1. Деплой: backend на Railway/Render (Neon как БД уже есть → переиспользовать `DATABASE_URL` + `ANTHROPIC_API_KEY`), app через EAS.
2. Закрыть «отложенное» — упирается в твои креды (см. ниже).

**Сделано в сессии 2026-06-14:** первый git-коммит (вся работа была untracked), тесты 83/83 зелёные + `dist` собран, подключён Neon + миграция, backend поднят вживую, iOS-симулятор запущен с приложением, сквозной auth app↔backend↔Neon проверен. **Ключ Anthropic подключён → живой ИИ работает** (чат SSE + CV). Дальше в этой же сессии:
- **Уровни ИИ-помощника** вместо имён моделей (Стажёр/Специалист/Профи/Эксперт).
- **CV → PDF**: backend отдаёт HTML, app рендерит предпросмотр (react-native-webview) и шарит PDF (expo-print + expo-sharing). Язык резюме переключается RU/EN.
- **Фикс авто-рефреша токена**: при 401 REST-клиент и SSE-стрим чата обновляют access по refresh и повторяют запрос (раньше после 1ч всё отваливалось).
- **Онбординг** реальный: 5 шагов собирают данные (кнопки выбора + поля) → профиль; `onboarded` берётся с бэкенда (не всплывает повторно).
- **Документы**: загрузка файла с устройства (expo-document-picker) как base64 data-URI в БД, открытие через системный лист. `bodyLimit` Fastify = 15 МБ.
- **Живые вакансии**: `lib/jobsProvider.ts` тянет ремоут-вакансии из **Remotive** (бесплатно, без ключа); мок остаётся для тестов и как фолбэк при сбое сети.

## Отложено — нужны ТВОИ креды/сервисы (без них не сделать вживую)
- **OAuth Google/Apple** — client-id из Google Cloud / Apple Developer + redirect. Сейчас заглушки 501.
- **Реальный IAP** — продукты в App Store Connect; **не работает в Expo Go**, нужен EAS-билд (часть деплоя). Сейчас мок-переключатель тарифов.
- **S3/R2 для документов** — бакет + креды; тогда `lib/documentFile.ts` грузит в бакет вместо data-URI.
- Прочее: карты+транспорт · realtime-чаты/группы · meetups · B2B-кабинет · push (APNs/FCM).
