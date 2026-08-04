// Конфигурация из переменных окружения. Без жёсткой валидации секретов,
// чтобы сервер поднимался в dev даже до настройки всех интеграций.

// Подгружаем .env для dev/prod. В тестах пропускаем — там переменные (DATABASE_URL
// на встраиваемый PGlite и пр.) задаются инлайн и не должны перетираться файлом.
if (process.env.NODE_ENV !== 'test') {
  try {
    process.loadEnvFile();
  } catch {
    // .env отсутствует — работаем на переменных окружения и дефолтах
  }
}

export const config = {
  env: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? '0.0.0.0',
  jwtSecret: process.env.JWT_SECRET ?? 'dev-insecure-secret-change-me',
  jwtAccessTtl: process.env.JWT_ACCESS_TTL ?? '1h',
  jwtRefreshTtl: process.env.JWT_REFRESH_TTL ?? '30d',
  anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? '',
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
  // Adzuna — агрегатор вакансий по всем секторам (~20 стран). Бесплатная
  // регистрация на https://developer.adzuna.com/ → app_id + app_key.
  adzunaAppId: process.env.ADZUNA_APP_ID ?? '',
  adzunaAppKey: process.env.ADZUNA_APP_KEY ?? '',
  // Resend — транзакционные письма (восстановление пароля). Бесплатно 3000/мес.
  resendApiKey: process.env.RESEND_API_KEY ?? '',
  mailFrom: process.env.MAIL_FROM ?? 'Jobio <onboarding@resend.dev>',
  // Вход через провайдеров. Client ID — публичный идентификатор приложения, не секрет:
  // он всё равно виден в браузере. Пустое значение = кнопка провайдера выключена,
  // роут честно отвечает 501. Google: console.cloud.google.com → Credentials →
  // OAuth client ID (Web application). Apple: Services ID (нужен Apple Developer Program).
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? '',
  appleClientId: process.env.APPLE_CLIENT_ID ?? '',
  // Куда отправлять человека, пришедшего на адрес API за сайтом. Сайт живёт на Vercel,
  // API — здесь; раньше этот сервер держал вторую копию сайта, и она расходилась
  // с основной при деплое только одной из них.
  webUrl: process.env.WEB_URL ?? 'https://jobio-five.vercel.app',
} as const;

export const isProd = config.env === 'production';

// Мок-покупки (смена тарифа и покупка пакета без оплаты) открыты только вне прода:
// иначе любой авторизованный пользователь бесконечно пополняет себе кредиты и тратит
// деньги на Claude API. На время демо включаются осознанно: ALLOW_MOCK_PURCHASES=1.
export const allowMockPurchases = !isProd || process.env.ALLOW_MOCK_PURCHASES === '1';

// В проде секрет подписи JWT обязателен. С дефолтом из репозитория любой, кто видел
// исходники, подписал бы токен от имени любого пользователя — падаем до старта сервера.
if (isProd && (process.env.JWT_SECRET ?? '').length < 32) {
  throw new Error('JWT_SECRET обязателен в production и должен быть не короче 32 символов');
}
