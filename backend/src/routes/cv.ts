import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { streamCompletion } from '../lib/ai.js';
import { chooseModel, creditCost } from '../lib/tiers.js';
import { debitCredits, getSubscription } from '../lib/credits.js';

const STANDARDS: Record<string, string> = {
  europass: 'Europass (стандарт ЕС)',
  us: 'US resume (1 страница, без фото и личных данных)',
  uk: 'British CV',
};

// Генерация резюме из профиля под стандарт страны.
export async function cvRoutes(app: FastifyInstance): Promise<void> {
  app.post('/cv', { preHandler: [app.authenticate] }, async (req, reply) => {
    const parsed = z.object({ standard: z.enum(['europass', 'us', 'uk']).default('europass') }).safeParse(req.body ?? {});
    if (!parsed.success) return reply.code(400).send({ error: 'ValidationError' });

    const userId = req.user.sub;
    const sub = await getSubscription(app.prisma, userId);
    const cost = creditCost('cv');
    if (sub.credits < cost) {
      return reply.code(402).send({ error: 'InsufficientCredits', remaining: sub.credits, required: cost });
    }

    const profile = await app.prisma.profile.findUnique({ where: { userId } });
    if (!profile) return reply.code(400).send({ error: 'NoProfile', message: 'Заполните профиль перед генерацией CV' });

    const model = chooseModel('cv', sub.tier);
    const system = `Ты — ассистент по составлению резюме. Сгенерируй профессиональное резюме в формате ${STANDARDS[parsed.data.standard]}. Только текст резюме, без комментариев. Структурируй по секциям.`;
    const userMsg = `Данные кандидата (JSON):\n${JSON.stringify(profile, null, 2)}`;

    const result = await streamCompletion({ model, system, messages: [{ role: 'user', content: userMsg }], onText: () => {} });
    const remaining = await debitCredits(app.prisma, userId, cost);

    return { cv: result.text, standard: parsed.data.standard, model, creditsSpent: cost, creditsRemaining: remaining };
  });
}
