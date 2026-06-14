import { buildApp } from './app.js';
import { config } from './config.js';

const app = buildApp();

async function start(): Promise<void> {
  try {
    await app.listen({ port: config.port, host: config.host });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    app.log.info(`${signal} получен, останавливаюсь...`);
    await app.close();
    process.exit(0);
  });
}

start();
