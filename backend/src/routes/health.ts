import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { config } from '../config.js';

// Версия берётся из package.json, а не из константы в коде: захардкоженное значение
// разъезжается с релизом, и по /health нельзя понять, какой билд реально в проде.
// Путь одинаков и для src/routes, и для dist/routes — оба на два уровня ниже backend/.
function readVersion(): string {
  try {
    const pkg = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'package.json');
    return (JSON.parse(readFileSync(pkg, 'utf8')) as { version?: string }).version ?? 'unknown';
  } catch {
    return 'unknown';
  }
}

const version = readVersion();
// Коммит меняется на каждом деплое, в отличие от версии — по нему билд опознаётся точно.
const commit = (process.env.RAILWAY_GIT_COMMIT_SHA ?? '').slice(0, 7) || null;

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  // Health-check с дешёвой проверкой БД — на него смотрит healthcheck Railway.
  // integrations — только булевы «ключ задан?», чтобы с прода было видно,
  // дошли ли переменные окружения (сами секреты не раскрываются).
  app.get('/health', async () => {
    // SELECT 1 вместо статики: инстанс с отвалившимся Neon раньше отвечал «ok»
    // и оставался в проде. Ответ намеренно остаётся 200 — Railway дёргает роут
    // каждые несколько секунд, и 503 на моргании базы снял бы с эксплуатации
    // живой сервер. Признак деградации отдаём полем database.
    let database = false;
    try {
      await app.prisma.$queryRaw`SELECT 1`;
      database = true;
    } catch (err) {
      app.log.error({ err }, 'health: база не отвечает');
    }

    return {
      status: database ? 'ok' : 'degraded',
      service: 'jobio-backend',
      version,
      commit,
      database,
      timestamp: new Date().toISOString(),
      integrations: {
        anthropic: Boolean(config.anthropicApiKey),
        adzuna: Boolean(config.adzunaAppId && config.adzunaAppKey),
        resend: Boolean(config.resendApiKey),
      },
    };
  });
}
