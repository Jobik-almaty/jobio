import { buildApp } from './app.js';
import { config } from './config.js';

const app = buildApp();

// Сколько ждём корректной остановки. /chat/message держит сокет через reply.hijack()
// всё время генерации, поэтому close() может не вернуться вообще — без сторожевого
// таймера контейнер висит до жёсткого kill от платформы.
const SHUTDOWN_TIMEOUT_MS = 15_000;

async function start(): Promise<void> {
  try {
    await app.listen({ port: config.port, host: config.host });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

let shuttingDown = false;
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    // Двойной Ctrl+C или SIGTERM следом за SIGINT не должен запускать вторую остановку.
    if (shuttingDown) return;
    shuttingDown = true;
    app.log.info(`${signal} получен, останавливаюсь...`);

    const watchdog = setTimeout(() => {
      app.log.error(`остановка не уложилась в ${SHUTDOWN_TIMEOUT_MS} мс, выхожу принудительно`);
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    watchdog.unref();

    // Не async-обработчик: отклонение промиса в нём осталось бы незамеченным,
    // и process.exit() никогда бы не выполнился.
    app.close().then(
      () => {
        clearTimeout(watchdog);
        process.exit(0);
      },
      (err) => {
        app.log.error(err, 'ошибка при остановке сервера');
        clearTimeout(watchdog);
        process.exit(1);
      },
    );
  });
}

// Без этих обработчиков упавший фоновый промис исчезал бесследно — в логах прода
// не оставалось ничего, по чему можно было бы понять причину.
process.on('unhandledRejection', (reason) => {
  app.log.error({ err: reason }, 'необработанное отклонение промиса');
});
process.on('uncaughtException', (err) => {
  app.log.error(err, 'необработанное исключение, завершаюсь');
  process.exit(1);
});

start();
