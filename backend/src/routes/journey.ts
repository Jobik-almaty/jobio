import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { COUNTRIES, findCountry } from '../lib/countries.js';
import { findJourney } from '../lib/journey.js';

// Путь клиента: этапы трудоустройства по стране и отметки пользователя по ним.
export async function journeyRoutes(app: FastifyInstance): Promise<void> {
  // Список направлений: по каким странам путь готов и сколько этапов уже пройдено.
  app.get('/journey', { preHandler: [app.authenticate] }, async (req) => {
    const rows = await app.prisma.journeyProgress.findMany({
      where: { userId: req.user.sub, status: 'DONE' },
      select: { country: true },
    });
    // Считаем пройденные этапы по стране в памяти: стран пять, отметок у одного
    // человека — десятки, отдельный groupBy тут дороже самой выборки.
    const doneByCountry = new Map<string, number>();
    for (const r of rows) doneByCountry.set(r.country, (doneByCountry.get(r.country) ?? 0) + 1);

    const countries = COUNTRIES.map((c) => {
      const journey = findJourney(c.code);
      return {
        code: c.code,
        name: c.name,
        flag: c.flag,
        title: journey?.title ?? null,
        stagesTotal: journey?.stages.length ?? 0,
        stagesDone: journey ? Math.min(doneByCountry.get(c.code) ?? 0, journey.stages.length) : 0,
        available: !!journey,
      };
    });
    return { countries };
  });

  // Этапы конкретной страны вместе со статусами пользователя.
  app.get('/journey/:country', { preHandler: [app.authenticate] }, async (req, reply) => {
    const { country } = req.params as { country: string };
    const card = findCountry(country);
    if (!card) return reply.code(404).send({ error: 'NotFound' });

    const journey = findJourney(card.code);
    if (!journey) {
      // Страна в каталоге есть, но процесс по ней ещё не отработан. Это не ошибка:
      // приложение честно показывает «путь готовится», а не выдуманные этапы.
      return { country: { code: card.code, name: card.name, flag: card.flag }, available: false, stages: [] };
    }

    const rows = await app.prisma.journeyProgress.findMany({
      where: { userId: req.user.sub, country: card.code },
      select: { stage: true, status: true },
    });
    const status = new Map(rows.map((r) => [r.stage, r.status]));

    return {
      country: { code: card.code, name: card.name, flag: card.flag },
      available: true,
      title: journey.title,
      intro: journey.intro,
      stages: journey.stages.map((s) => ({ ...s, status: status.get(s.key) ?? 'TODO' })),
    };
  });

  // Отметить этап. Ключ этапа проверяем по коду: иначе в базу попадали бы
  // произвольные строки от клиента, и прогресс переставал сходиться с путём.
  app.patch('/journey/:country/:stage', { preHandler: [app.authenticate] }, async (req, reply) => {
    const parsed = z.object({ status: z.enum(['TODO', 'IN_PROGRESS', 'DONE']) }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'ValidationError' });

    const { country, stage } = req.params as { country: string; stage: string };
    const card = findCountry(country);
    const journey = card ? findJourney(card.code) : undefined;
    if (!card || !journey || !journey.stages.some((s) => s.key === stage)) {
      return reply.code(404).send({ error: 'NotFound' });
    }

    await app.prisma.journeyProgress.upsert({
      where: { userId_country_stage: { userId: req.user.sub, country: card.code, stage } },
      create: { userId: req.user.sub, country: card.code, stage, status: parsed.data.status },
      update: { status: parsed.data.status },
    });
    return { ok: true, country: card.code, stage, status: parsed.data.status };
  });
}
