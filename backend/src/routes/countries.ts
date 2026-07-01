import type { FastifyInstance } from 'fastify';
import { COUNTRIES, findCountry } from '../lib/countries.js';

export async function countriesRoutes(app: FastifyInstance): Promise<void> {
  // Список стран. Порядок — по интересу аудитории СНГ (popularity);
  // дополнительно отдаём `clicks` — рейтинг кликабельности (соц. proof).
  app.get('/countries', async () => {
    // Рейтинг кликов — необязательный «соц. proof». Если таблицы статистики ещё
    // нет (не накатили миграцию), список стран всё равно должен загрузиться.
    let clicks = new Map<string, number>();
    try {
      const stats = await app.prisma.countryStat.findMany();
      clicks = new Map(stats.map((s) => [s.code, s.clicks]));
    } catch (err) {
      app.log.warn({ err }, 'countryStat недоступна — отдаю страны без рейтинга');
    }
    const countries = COUNTRIES
      .map((c) => ({ ...c, clicks: clicks.get(c.code) ?? 0 }))
      .sort((a, b) => b.popularity - a.popularity);
    return { countries };
  });

  app.get('/countries/:code', async (req, reply) => {
    const { code } = req.params as { code: string };
    const country = findCountry(code);
    if (!country) return reply.code(404).send({ error: 'NotFound' });
    const stat = await app.prisma.countryStat.findUnique({ where: { code: country.code } });
    return { country: { ...country, clicks: stat?.clicks ?? 0 } };
  });

  // Засчитать интерес к стране (открытие/переход) — растит рейтинг кликабельности.
  app.post('/countries/:code/click', { preHandler: [app.authenticate] }, async (req, reply) => {
    const { code } = req.params as { code: string };
    const country = findCountry(code);
    if (!country) return reply.code(404).send({ error: 'NotFound' });
    const stat = await app.prisma.countryStat.upsert({
      where: { code: country.code },
      create: { code: country.code, clicks: 1 },
      update: { clicks: { increment: 1 } },
    });
    return { code: country.code, clicks: stat.clicks };
  });
}
