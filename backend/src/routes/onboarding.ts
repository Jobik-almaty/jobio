import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

// Онбординг копит ответы по шагам в JSON, при завершении переносит в профиль.
const patchSchema = z.object({
  currentStep: z.number().int().min(1).max(5).optional(),
  answers: z.record(z.string(), z.unknown()).optional(),
});

// Маппинг ответов онбординга в поля профиля.
const PROFILE_FIELDS = [
  'goal', 'targetCountry', 'occupation', 'experienceYears', 'skills', 'salaryMin',
  'passportStatus', 'citizenship', 'familyStatus', 'relocationBudget', 'targetMoveDate',
] as const;

export async function onboardingRoutes(app: FastifyInstance): Promise<void> {
  app.get('/onboarding', { preHandler: [app.authenticate] }, async (req) => {
    const userId = req.user.sub;
    const onboarding =
      (await app.prisma.onboarding.findUnique({ where: { userId } })) ??
      (await app.prisma.onboarding.create({ data: { userId } }));
    return { onboarding };
  });

  app.patch('/onboarding', { preHandler: [app.authenticate] }, async (req, reply) => {
    const parsed = patchSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'ValidationError' });
    const userId = req.user.sub;
    const existing = await app.prisma.onboarding.findUnique({ where: { userId } });
    const mergedAnswers = { ...((existing?.answers as object) ?? {}), ...(parsed.data.answers ?? {}) } as never;
    const onboarding = await app.prisma.onboarding.upsert({
      where: { userId },
      create: { userId, currentStep: parsed.data.currentStep ?? 1, answers: mergedAnswers },
      update: { ...(parsed.data.currentStep ? { currentStep: parsed.data.currentStep } : {}), answers: mergedAnswers },
    });
    return { onboarding };
  });

  app.post('/onboarding/complete', { preHandler: [app.authenticate] }, async (req) => {
    const userId = req.user.sub;
    const ob = await app.prisma.onboarding.findUnique({ where: { userId } });
    const answers = (ob?.answers as Record<string, unknown>) ?? {};

    // Переносим известные поля в профиль.
    const profileData: Record<string, unknown> = {};
    for (const f of PROFILE_FIELDS) if (answers[f] !== undefined) profileData[f] = answers[f];
    if (typeof profileData.targetMoveDate === 'string') profileData.targetMoveDate = new Date(profileData.targetMoveDate);

    await app.prisma.profile.upsert({
      where: { userId },
      create: { userId, ...profileData },
      update: profileData,
    });
    const onboarding = await app.prisma.onboarding.update({
      where: { userId },
      data: { completed: true },
    });
    return { onboarding };
  });
}
