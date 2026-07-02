# Деплой Jobio (веб-версия) — пошагово

Один сервис на Railway хостит и API, и сайт (backend раздаёт собранную веб-статику).
Всё уже настроено в репозитории (`railway.json`), твоя часть — три коротких шага.

## Шаг 1. GitHub (5 мин) — код в облако

1. Зарегистрируйся / войди: https://github.com
2. Создай репозиторий: https://github.com/new → имя `jobio`, **Private** → Create
3. В Терминале (замени `ТВОЙ_ЛОГИН`):
   ```bash
   cd ~/Desktop/приложуха
   git remote add origin https://github.com/ТВОЙ_ЛОГИН/jobio.git
   git push -u origin main
   ```
   GitHub спросит логин и пароль. Вместо пароля нужен токен:
   https://github.com/settings/tokens → Generate new token (classic) → галочка `repo` → сгенерировать и вставить.

## Шаг 2. Railway (10 мин) — запуск в интернете

1. https://railway.app → Login with GitHub
2. New Project → **Deploy from GitHub repo** → выбери `jobio`
   (Railway попросит доступ к репозиторию — разреши)
3. В сервисе открой вкладку **Variables** и добавь (значения — из `backend/.env` на твоём Маке):
   | Переменная | Откуда |
   |---|---|
   | `DATABASE_URL` | из backend/.env (Neon) |
   | `JWT_SECRET` | **новый!** выполни `openssl rand -base64 48` и вставь результат |
   | `ANTHROPIC_API_KEY` | из backend/.env |
   | `RESEND_API_KEY` | resend.com → API Keys (см. шаг 3) |
   | `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` | developer.adzuna.com (опционально) |
   | `NODE_ENV` | `production` |
4. Вкладка **Settings → Networking → Generate Domain** — получишь ссылку вида
   `jobio-production-xxxx.up.railway.app`. **Это и есть сайт.**

Дальше при каждом `git push` Railway пересобирает и обновляет сайт сам.

## Шаг 3. Ключи сервисов (по 5 мин, бесплатно)

- **Resend** (письма восстановления пароля): https://resend.com → Sign up →
  API Keys → Create → вставить в Railway Variables как `RESEND_API_KEY`.
- **Adzuna** (вакансии вне IT): https://developer.adzuna.com → Register →
  получишь `app_id` и `app_key` → в Railway Variables.

## Проверка после деплоя

1. Открой `https://<твой-домен>/health` — должен ответить `{"status":"ok",...}`
2. Открой сам домен — сайт Jobio, зарегистрируйся, напиши Джобику.
3. «Забыли пароль?» — письмо должно прийти на почту (если ключ Resend задан).

## Стоимость

Railway ~$5/мес (Hobby). Neon, Resend, Adzuna — бесплатные тиры.

## Локальная пересборка веб-статики (для разработки)

```bash
./scripts/build-web.sh   # соберёт app → backend/public
```
