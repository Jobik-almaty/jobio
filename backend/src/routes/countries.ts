import type { FastifyInstance } from 'fastify';
import { COUNTRIES, findCountry } from '../lib/countries.js';

export async function countriesRoutes(app: FastifyInstance): Promise<void> {
  app.get('/countries', async () => ({ countries: COUNTRIES }));

  app.get('/countries/:code', async (req, reply) => {
    const { code } = req.params as { code: string };
    const country = findCountry(code);
    if (!country) return reply.code(404).send({ error: 'NotFound' });
    return { country };
  });
}
