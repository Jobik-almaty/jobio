# Jobio — Handoff (состояние проекта)

> Этот файл — точка входа для новой сессии. Прочитай его целиком, и ты в контексте.
> Дата последнего обновления: 2026-07-03 (сессия: деплой в продакшен).

## ⚡️ ПРОДАКШЕН: https://jobio-production-65ad.up.railway.app

Задеплоено 2026-07-03. GitHub: **Jobik-almaty/jobio** (private; `gh` на Маке авторизован под Jobik-almaty), Railway пересобирает по git push (~3 мин). Проверено снаружи: сайт, регистрация, кредиты, вакансии (Remotive), SSE-чат Джобика, forgot. Грабли деплоя (уже решены): (1) без package.json в корне Nixpacks не ставил Node; (2) первый деплой шёл без Variables; (3) домен смотрел на порт 3000, а Railway инжектил свой PORT → добавлена переменная PORT=3000.

**▶️ ТОЧКА ПРОДОЛЖЕНИЯ (для новой сессии):** Ключи Resend/Adzuna **до сервиса НЕ дошли** — диагностировано точно: в `/health` добавлены булевы флаги интеграций (коммит `1a8b6c9`), прод отвечает `{"anthropic":true,"adzuna":false,"resend":false}`. Т.е. Сергей добавил переменные не туда (не тот сервис/environment), с опечаткой в имени, или не нажал Apply/Deploy. Ждём от Сергея: Railway → сервис jobio → Variables → `RESEND_API_KEY`, `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` → Deploy. Проверка после: `curl https://jobio-production-65ad.up.railway.app/health` → все три `true`; затем `/jobs?category=warehouse&country=de` → `source:"adzuna"`; затем `/auth/forgot` на byakulenok11@gmail.com → письмо с кодом в ящике. Помнить про 30-мин TTL-кэш вакансий (обнуляется рестартом сервиса) и rate-limit forgot 5/15мин.

**Разгадка (2026-07-04, доступ через Railway CLI):** переменные `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`, `RESEND_API_KEY` в Railway созданы, но **значения пустые** — Сергей завёл имена без ключей. Railway CLI залогинен на Маке (`npx @railway/cli`, аккаунт jobioalmaty@proton.me, проект слинкован: earnest-prosperity/production/jobio). Проверка переменных: `npx -y @railway/cli variables --kv`. Ждём от Сергея: вставить реальные значения (Adzuna: developer.adzuna.com → Dashboard; Resend: resend.com → API Keys) в Railway UI → Deploy. В браузерную автоматизацию Railway-SPA не поддаётся (вечный document loading для расширения).

Дополнение (та же сессия): после того как Сергей потрогал Variables, билд Railway упал — `expo export` крашился в `getenv.boolish` на переменной `CI` с не-булевым значением в билд-окружении (видимо, случайная/кривая переменная). Вылечено коммитом `6ae14c2`: в buildCommand `CI=1 npx expo export -p web`; версия health → 0.1.1 (маркер деплоя). Деплой прошёл, но ключи всё ещё `false` — ждём корректного добавления переменных Сергеем (и пусть удалит случайную `CI`, если она есть в Variables).

**План после этого:** неделя тестов веб-версии (дать ссылку 5–10 людям) → Apple Developer $99 (оформить заранее, проверка 1–2 дня) → EAS-билд + TestFlight → IAP (RevenueCat) + Small Business Program → App Store. Потом Google Play ($25; личному аккаунту нужны 12 тестеров × 14 дней). Тексты кураторов в `app/src/lib/guidance.ts` — всё ещё заглушки.

## Сессия 2026-07-03 — прод-готовность деплоя

Владелец попросил «создай аккаунты сам» — отказано (правила безопасности: аккаунты создаёт владелец), вместо этого проект доведён до состояния «деплой = git push»:
- Backend раздаёт веб-статику из `backend/public/` (@fastify/static + SPA-фолбэк) — **один сервис Railway хостит и API, и сайт**.
- `railway.json` (сборка+старт+healthcheck), `scripts/build-web.sh`, `.env.example` дополнен, `docs/DEPLOY.md` — пошаговая инструкция владельцу.
- Клиентский API_URL: EXPO_PUBLIC_API_URL → same-origin (веб) → localhost (dev).
- Прод-сборка проверена локально на :3100 (health/сайт/SPA/регистрация). Тесты 127/127.

**Блокировка на владельце**: аккаунты GitHub + Railway (инструкция в DEPLOY.md), ключи Resend/Adzuna, позже Apple Developer.

## Сессия 2026-07-02 (часть 3) — веб-версия

Решение владельца: **сначала запускаемся как веб-сайт**, через неделю тестов — Apple (потом Google Play: $25 разово, но личному аккаунту нужны 12 тестеров × 14 дней до публикации).

Сделано (работает, проверено в браузере: регистрация → онбординг → чат со стримингом):
- Expo Web: `npx expo start --web` (конфиг `.claude/launch.json`, jobio-web, порт 8081).
- storage.ts: на вебе токены в localStorage; CvScreen: iframe-предпросмотр + печать браузера (PDF), WebView лениво только на нативе.
- **Важный фикс backend**: SSE чата (reply.hijack) обходит @fastify/cors → добавлен Access-Control-Allow-Origin в raw.writeHead, иначе веб-чат «Нет связи с сервером».

**Для публичного веб-деплоя осталось**: GitHub-репо + Railway (backend) + хостинг статики (`npx expo export -p web` → dist/). apiUrl сейчас захардкожен localhost:3000 в app.json extra — при деплое вынести в EXPO_PUBLIC_API_URL. Бюджет и план запуска обсуждены (см. чат): ~$200–400 на 3 мес, Apple $99 — критический путь.

## Сессия 2026-07-02 (часть 2) — фичи из списка владельца

Владелец дал список из 6 хотелок и выбрал: «сначала фичи, потом деплой». Решения владельца: модерация фото = жалобы + автоскрытие после 3; CV = генерация дизайна каждый раз (не шаблоны). Всё сделано, тесты 127/127:
1. **Джобик** — персона ИИ («специалист по трудоустройству», не бот) в промпте чата и CV; UI чата переименован.
2. **Вакансии**: TTL-кэш 30 мин в jobsProvider (=автообновление) + топ-5 живых вакансий под профиль инжектится в системный промпт чата (Джобик советует конкретные вакансии со ссылками).
3. **Каналы**: фото-сообщения (imageData data-URI ≤5МБ, expo-image-picker, кнопка 📷), жалобы (MessageReport, long-press), автоскрытие после 3 жалоб. Миграция `20260702_channel_photos_reports` применена на Neon.
4. **CV**: дизайн-токены на каждую генерацию (7 акцентов × 3 шрифтовые пары × 3 макета), US-стандарт всегда строгий ATS; app собирает CSS в cvHtml.ts.
5. **«Заполнить с Джобиком»**: POST /profile/ai-fill — свободный рассказ → поля профиля (живой прогон: 11 полей корректно). Карточка 🪄 в EditProfileScreen.

**Отложено/next:** деплой Railway + TestFlight (план ниже), UX-полировка настроек (частично закрыта ИИ-заполнением).

## Сессия 2026-07-02 (часть 1) — подготовка к MVP-запуску (роль: fullstack+PM+growth)

Продуктовое решение владельца: **остаёмся в модели «ИИ-помощник релокации + агрегатор вакансий»**, работодательскую сторону (маркетплейс) НЕ строим до первых пользователей.

**Сделано, всё закоммичено, тесты 112/112:**
1. **Вся работа двух прошлых сессий закоммичена** (был риск потери ~40 файлов).
2. **Migration-файлы созданы и синхронизированы с Neon** (`20260701_packages_channels_visalead` — resolve --applied; `20260702_password_reset` — migrate deploy). Техдолг «нет миграций» закрыт.
3. **Восстановление пароля**: `POST /auth/forgot` (6-значный код на email), `POST /auth/reset` (bcrypt-хэш кода, TTL 15 мин, 5 попыток, одноразовый, отзыв всех refresh + автологин). Почта — **Resend** через HTTP API (`lib/mailer.ts`); без `RESEND_API_KEY` код пишется в лог и в `devOutbox` (тесты). Экран `ForgotPasswordScreen` + ссылка на SignIn.
4. **Rate-limit** (@fastify/rate-limit, точечно): login 10/мин, register 10/час, forgot 5/15мин, reset 10/15мин. Тест на 429.
5. Чёрный экран симулятора из прошлой сессии — было зависание самого Simulator.app; после Cmd+Q и повторного boot всё работает.

**Согласованный план запуска MVP:** ① коммит+миграции ✅ ② восстановление пароля ✅ ③ rate-limit ✅ → ④ деплой backend на Railway → ⑤ EAS-билд + TestFlight (нужен Apple Developer $99/год) → ⑥ креды Сергея (Adzuna, Resend, тексты кураторов) → ⑦ демо-прогон.

**Нужно от Сергея:** `RESEND_API_KEY` (resend.com, бесплатно 3000 писем/мес) в `backend/.env`; Adzuna-ключи; Apple Developer аккаунт; реальные тексты кураторов в `app/src/lib/guidance.ts`.

---

## ⚡️ Сессия 2026-06-28…30 — багфиксы по живому прогону (Сергей тестировал на симуляторе)

Backend-тесты **101/101 зелёные**, typecheck app+backend чистые. Всё в рабочем дереве, **НЕ закоммичено**.

**Починено по скринам Сергея:**
1. **Чат не дочитывался до конца** — у `ScrollView` не было `flex:1`; добавлен + докрутка после ответа (`ChatScreen.tsx`).
2. **Вкладки вакансий схлопывались** — ряд чипов получил фикс-высоту (`tabsBar`, height 40), `FlatList` — `flex:1` (`JobsScreen.tsx`).
3. **Страны/тарифы/каналы не грузились (P2021)** — в Neon не было новых таблиц. **Схема накачена: `npx prisma db push` выполнен, таблицы есть.** `/countries` устойчив к отсутствию `CountryStat` (try/catch).
4. **Виза: заявка на сопровождение** — модель `VisaLead`, `POST /visa/lead`, форма в `VisaScreen` (контакт префилится из email).
5. **Профиль: инлайн-редактор по шагам** — новый `app/src/screens/profile/ProfileSetup.tsx` заменил read-only чеклист в `ProfileHomeScreen`; тап по шагу → поля блока + совет куратора + «Сохранить» (PATCH /profile частичным патчем). Старый `EditProfileScreen` больше не вызывается (не удалён).
6. **Каналы: градации (категории)** — 7 категорий (`CHANNEL_CATEGORIES` в `backend/src/routes/community.ts`: travel/work/docs/housing/life/dating/general), `GET /community/channel-categories`, фильтр `?topic=`, чипы-фильтр + выбор категории при создании (`CommunityScreen.tsx`). Поле `topic` переиспользовано — миграция не нужна.
7. **КОРНЕВОЙ ФИКС: кнопка «Вступить» падала с 400** — api-клиент шлёт `Content-Type: application/json` без тела на bodyless-POST, Fastify падал на парсинге пустого JSON. Фикс: в `backend/src/app.ts` кастомный content-type parser — пустое тело = `{}`. Это чинит ВСЕ bodyless-POST (join канала, клик по стране). Плюс UX: не-участник видит в канале баннер «Вступить в канал» вместо поля ввода (`ChannelScreen.tsx`, param `joined` в навигации).
8. **Скорость** — QueryClient: `staleTime: 60s`, без refetchOnWindowFocus (`App.tsx`); **watchman установлен** (brew) — Metro стартует быстро.

**Осталось от Сергея:** Adzuna-ключи в `backend/.env`; реальные тексты кураторов в `app/src/lib/guidance.ts`. **Осталось техдолга:** migration-файл для деплоя не сгенерирован (в Neon схема накачена db push'ем); всё не закоммичено; `EditProfileScreen` — сирота.

---


## ⚡️ Сессия 2026-06-28 — фиксы по карте Xmind (владелец прислал mind-map «функционалка»)

Все правки сделаны, **backend-тесты 99/99 зелёные** (`cd backend && CHECKPOINT_DISABLE=1 npm run test:all`), typecheck app и backend чистые.

**Сделано:**
- **Чат:** кликабельные ссылки + аккуратный markdown в ответах ИИ (`app/src/lib/RichText.tsx`); системный промпт переписан на простые ответы без частокола `###`/тире и с уточняющими вопросами перед планом (`backend/src/lib/prompt.ts`).
- **Вакансии:** вкладки-категории (IT/фермы/общепит/заводы/склады/курьеры/водители/врачи/клининг/няни/SMM/мобилограф/фриланс); реальный источник **Adzuna** по всем секторам (нужны креды — см. ниже) + Remotive для IT + категорийный реалистичный мок-фолбэк (`backend/src/lib/jobsProvider.ts`, `app/src/screens/main/JobsScreen.tsx`, эндпоинт `/jobs/categories`).
- **Гид · страны:** список расширен 10→31 с полем `popularity` (сорт по интересу СНГ) и рейтингом кликабельности 👀 (модель `CountryStat`, `POST /countries/:code/click`) (`backend/src/lib/countries.ts`).
- **Гид · визы:** выбор страны в помощнике → доки под неё (`GET /visa?country=`), блок допродажи сопровождения (`app/src/screens/guide/VisaScreen.tsx`).
- **Сообщества:** лёгкие каналы как в ТГ — создание/вступление/сообщения, опрос раз в 5с (модели `Channel`/`ChannelMember`/`ChannelMessage`, роуты в `community.ts`, экраны `CommunityScreen.tsx` + новый `ChannelScreen.tsx`, стек `CommunityFlow`).
- **Тарифы → пакеты по странам** (решение владельца: уйти с кредитов на пакеты). Модель `CountryPackage`, роуты `backend/src/routes/packages.ts` (`GET /packages`, `POST /packages/buy`, `GET /packages/active`), экран `PaywallScreen.tsx`. Цены 1/3/6 мес = **$40 / $90 (старая $120) / $160 (старая $240)**, спец-цены зачёркнуты. Блок «доступ персональный» (защита от перепродажи: пакет привязан к userId). **Кредиты оставлены движком под капотом** (питают чат/CV; покупка пакета пополняет кредиты) — чтобы не переписывать чат и не ломать тесты.
- **Профиль/документы:** поэтапные чеклисты «что конкретно нужно» + советы кураторов (`app/src/lib/guidance.ts`, компонент `app/src/screens/profile/GuideChecklist.tsx`). ⚠️ Тексты советов — **дефолтные заглушки**, заменить на реальную обратку от кураторов/спецов.
- **CV-генератор:** затачивается под страну активного пакета (`POST /cv` принимает `country`, проверяет `hasActivePackage`).

**Схема БД изменена** (новые модели: `CountryStat`, `Channel`, `ChannelMember`, `ChannelMessage`, `CountryPackage`). Тесты накатывают её через `prisma db push` автоматически. **Для Neon/прода миграция ЕЩЁ НЕ создана** — перед `npm run dev` на Neon выполнить `cd backend && CHECKPOINT_DISABLE=1 npx prisma db push` (или сгенерировать миграцию через `prisma migrate diff` для git/деплоя).

**Нужны креды владельца:** **Adzuna** (`ADZUNA_APP_ID` + `ADZUNA_APP_KEY` с https://developer.adzuna.com/, бесплатно) в `backend/.env` — без них не-IT категории отдают мок, IT — живой Remotive.

## 🚀 Как запускать (грабли пройдены — не повторять)

**Тесты backend:** `cd backend && CHECKPOINT_DISABLE=1 npm run test:all` → 99 проверок.
- `CHECKPOINT_DISABLE=1` обязателен: без него `prisma`/`npx` виснут на сетевой проверке в песочнице.
- Если падает `P1001 … 127.0.0.1:5433` — это осиротевшие процессы от прошлых прогонов держат порт. Убить: `pkill -9 -f "pglite-server|auth.flow|chat.flow|modules.flow"` и заново.

**Backend dev:** `cd /Users/hali/Desktop/приложуха/backend && npm run dev` → `Server listening … :3000`. Проверка: `curl http://localhost:3000/health`. Если `EADDRINUSE :3000` — порт занят: `lsof -ti :3000 | xargs kill -9`.

**Приложение на iOS-симуляторе** — рабочая команда (всё остальное ломалось):
```
cd /Users/hali/Desktop/приложуха/app
REACT_NATIVE_PACKAGER_HOSTNAME=127.0.0.1 npx expo start --go
```
затем нажать `i`. Почему именно так:
- `--go` форсит **Expo Go** (иначе Expo стартует в режиме *development build* → ошибка `Required property 'ios.bundleIdentifier'`; bundleIdentifier теперь добавлен в `app.json`, но Expo Go всё равно нужен).
- `REACT_NATIVE_PACKAGER_HOSTNAME=127.0.0.1` — иначе `--localhost` биндит Metro только на IPv6 `[::1]`, а Expo Go стучится на IPv4 `127.0.0.1` → «Could not connect to the server». Этот вариант слушает оба.
- **Телефон через QR не вариант:** App Store-версия Expo Go старее SDK 56 → «Project is incompatible». Только симулятор (туда Expo ставит подходящую версию сам).
- **Нет watchman → `expo start` стартует ~4 минуты** (путь с кириллицей `приложуха` + ручной обход файлов). Ускорить разово: `NONINTERACTIVE=1 brew install watchman`.

**`app.json` обновлён:** добавлены `scheme: "jobio"`, `ios.bundleIdentifier`/`android.package` = `com.jobio.app`.

**⏳ Незакрытое на конце сессии:** симулятор показывал чёрный экран и не реагировал, ХОТЯ backend отдавал `GET /credits → 200` (т.е. приложение залогинено и общается с бэком — стек живой). Похоже, завис сам Симулятор. Следующий шаг: перезапустить Симулятор (Cmd+Q → `open -a Simulator` → `i`) или `Device → Erase All Content and Settings`, затем проверить, что открывается экран Jobio.

---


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
