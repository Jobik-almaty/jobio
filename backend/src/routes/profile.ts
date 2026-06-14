import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

const isoDate = z.string().datetime().or(z.string().date()).nullable().optional();

const profileSchema = z.object({
  firstName: z.string().max(80).nullable().optional(),
  lastName: z.string().max(80).nullable().optional(),
  photoUrl: z.string().url().nullable().optional(),
  birthDate: isoDate,
  citizenship: z.string().max(80).nullable().optional(),
  languages: z.array(z.string()).optional(),
  occupation: z.string().max(120).nullable().optional(),
  experienceYears: z.number().int().min(0).max(70).nullable().optional(),
  skills: z.array(z.string()).optional(),
  portfolioUrl: z.string().url().nullable().optional(),
  education: z.string().max(200).nullable().optional(),
  passportStatus: z.enum(['VALID', 'EXPIRED', 'NONE']).optional(),
  passportSeries: z.string().max(40).nullable().optional(),
  passportExpiry: isoDate,
  relocationBudget: z.number().int().min(0).nullable().optional(),
  salaryMin: z.number().int().min(0).nullable().optional(),
  salaryMax: z.number().int().min(0).nullable().optional(),
  currency: z.string().max(8).optional(),
  goal: z.enum(['WORK', 'STUDY', 'BUSINESS', 'PERSONAL', 'FAMILY_REUNION']).nullable().optional(),
  targetCountry: z.string().max(80).nullable().optional(),
  targetMoveDate: isoDate,
  desiredVisaType: z.string().max(80).nullable().optional(),
  hobbies: z.array(z.string()).optional(),
  climatePref: z.string().max(40).nullable().optional(),
  citySizePref: z.string().max(40).nullable().optional(),
  familyStatus: z.enum(['SINGLE', 'COUPLE', 'FAMILY_WITH_KIDS']).optional(),
  childrenCount: z.number().int().min(0).max(20).optional(),
  childrenAges: z.array(z.number().int().min(0).max(30)).optional(),
});

// Приводит ISO-строки дат к Date для Prisma.
function coerceDates(data: Record<string, unknown>): Record<string, unknown> {
  for (const key of ['birthDate', 'passportExpiry', 'targetMoveDate']) {
    const v = data[key];
    if (typeof v === 'string') data[key] = new Date(v);
  }
  return data;
}

export async function profileRoutes(app: FastifyInstance): Promise<void> {
  app.get('/profile', { preHandler: [app.authenticate] }, async (req) => {
    const userId = req.user.sub;
    const profile =
      (await app.prisma.profile.findUnique({ where: { userId } })) ??
      (await app.prisma.profile.create({ data: { userId } }));
    return { profile };
  });

  app.patch('/profile', { preHandler: [app.authenticate] }, async (req, reply) => {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
    const userId = req.user.sub;
    const data = coerceDates({ ...parsed.data });
    const profile = await app.prisma.profile.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });
    return { profile };
  });
}
