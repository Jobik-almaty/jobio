# Деплой Jobio — пошагово

Jobio живёт на двух площадках, и это важно понимать, чтобы не запутаться:

| Что | Где | Адрес | Как обновляется |
|---|---|---|---|
| **Сайт** (то, что видит пользователь) | Vercel | https://jobio-five.vercel.app | командой `npm run deploy:web` |
| **API** (сервер, база, Джобик) | Railway | https://jobio-production-65ad.up.railway.app | автоматически при `git push` |

Раньше сайт раздавался прямо с Railway, и получалось две копии, которые расходились
между собой. Теперь сайт только на Vercel. Если открыть адрес Railway в браузере —
он сам перекинет на Vercel, старые ссылки не ломаются.

## Обычный релиз (то, что делается чаще всего)

```bash
cd ~/Desktop/Рабочие\ папки/jobio && npm run verify
```

Если все проверки зелёные — выкатывай.

**1. API (сервер):**

```bash
cd ~/Desktop/Рабочие\ папки/jobio && git push
```

Railway сам увидит новый коммит, соберёт и перезапустит сервер. Занимает 2–4 минуты.
Следить можно на https://railway.app → проект jobio → вкладка Deployments.

**2. Сайт:**

```bash
cd ~/Desktop/Рабочие\ папки/jobio && npm run deploy:web
```

Команда соберёт приложение и загрузит его на Vercel. В конце покажет ссылку.

**3. Проверка (обязательно):**

```bash
curl -s https://jobio-production-65ad.up.railway.app/health
```

Должен ответить `{"status":"ok","database":true,...}`. Потом открой
https://jobio-five.vercel.app в браузере и зайди под своим аккаунтом.

> Если менялась структура базы (файлы в `backend/prisma/migrations/`) — Railway
> применит миграции сам при старте. Отдельно ничего делать не нужно.

---

## Первичная настройка (уже сделана, нужна только при переезде на новый аккаунт)

### GitHub

Репозиторий: https://github.com/Jobik-almaty/jobio (приватный).

### Railway — сервер

1. https://railway.app → Login with GitHub
2. New Project → **Deploy from GitHub repo** → выбрать `jobio`
3. Вкладка **Variables** — переменные:

   | Переменная | Откуда взять |
   |---|---|
   | `DATABASE_URL` | Neon (console.neon.tech → проект → Connection string) |
   | `JWT_SECRET` | сгенерировать: `openssl rand -base64 48` |
   | `ANTHROPIC_API_KEY` | console.anthropic.com → API Keys |
   | `RESEND_API_KEY` | resend.com → API Keys (нужен для восстановления пароля) |
   | `WEB_URL` | адрес сайта на Vercel, например `https://jobio-five.vercel.app` |
   | `GOOGLE_CLIENT_ID` | вход через Google (см. раздел ниже). Пусто → кнопки нет |
   | `APPLE_CLIENT_ID` | вход через Apple. Нужен платный Apple Developer Program |
   | `NODE_ENV` | `production` |
   | `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` | developer.adzuna.com (необязательно) |

4. **Settings → Networking → Generate Domain** — получишь адрес API.

### Vercel — сайт

1. https://vercel.com → Login with GitHub
2. Первый деплой делается из папки проекта командой `npm run deploy:web` —
   Vercel сам спросит, в какой проект класть, и запомнит ответ.
3. В настройках проекта на Vercel должна быть переменная `EXPO_PUBLIC_API_URL`
   с адресом API на Railway — иначе сайт не найдёт сервер.

## Вход через Google (бесплатно, ~10 минут)

Пока эти два значения не заданы, кнопка «Продолжить с Google» просто не появляется —
приложение работает как раньше, по email и паролю. Ничего не сломается.

1. Открой https://console.cloud.google.com и войди своим Google-аккаунтом.
2. Сверху выбери проект или создай новый (кнопка **New Project**, имя — `Jobio`).
3. Слева **APIs & Services → OAuth consent screen**. Заполни: тип **External**,
   название приложения `Jobio`, свою почту для поддержки и для разработчика. Сохрани.
4. Слева **APIs & Services → Credentials → Create credentials → OAuth client ID**.
   Тип приложения — **Web application**, имя любое.
5. В блоке **Authorized JavaScript origins** нажми **Add URI** и добавь два адреса:
   - `https://jobio-five.vercel.app`
   - `http://localhost:8081` (нужен, только чтобы вход работал при разработке)
6. Нажми **Create**. Google покажет **Client ID** — длинную строку, оканчивающуюся
   на `.apps.googleusercontent.com`. Это не секрет, его видно в браузере у любого.
7. Вставь это значение в двух местах:
   - Railway → сервис `jobio` → **Variables** → `GOOGLE_CLIENT_ID`
   - Vercel → проект сайта → **Settings → Environment Variables** →
     `EXPO_PUBLIC_GOOGLE_CLIENT_ID` (то же самое значение)
8. Railway передеплой сделает сам. Сайт нужно пересобрать: `npm run deploy:web`.

**Вход через Apple** устроен так же, но требует платного Apple Developer Program
($99/год) — там создаётся **Services ID**, и его значение идёт в `APPLE_CLIENT_ID`.
Пока подписки нет, эта кнопка не появится.

## Стоимость

Railway ~$5/мес (Hobby). Vercel, Neon, Resend, Adzuna, вход через Google —
бесплатные тарифы.

## Если что-то пошло не так

- **Сайт открывается, но всё пустое / ошибка «нет связи»** — API лежит или у сайта
  неверный `EXPO_PUBLIC_API_URL`. Проверь `/health` (см. выше).
- **`/health` отвечает `"database": false`** — проблема с Neon, а не с кодом.
  Открой console.neon.tech и посмотри, не спит ли база и не кончился ли лимит.
- **Railway показывает Failed на деплое** — открой лог сборки, там красным написана
  причина. Чаще всего это ошибка TypeScript, которую поймал бы `npm run verify` до пуша.
- **Откатиться назад** — Railway → Deployments → нужный предыдущий деплой → Redeploy.
  На Vercel аналогично: Deployments → предыдущий → Promote to Production.
