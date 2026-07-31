import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { LEGAL, CONSENT_VERSION } from '../lib/legalDocs.js';

const kindSchema = z.object({ kind: z.enum(['PERSONAL_DATA', 'CROSS_BORDER']) });

// Отзыв согласия на обработку убирает законное основание вести аккаунт целиком, поэтому
// после отзыва честно говорим, что дальше сервисом пользоваться нельзя, и показываем
// исполнимый выход — удаление аккаунта. Молчаливый {ok:true} оставил бы пользователя в
// состоянии «согласие отозвано, но данные всё ещё лежат в базе».
const REVOKE_WARNING =
  'Согласие отозвано. Без согласия на обработку персональных данных пользоваться сервисом ' +
  'невозможно: мы не сможем вести ваш профиль, подбирать вакансии и отвечать в ИИ-ассистенте. ' +
  'Чтобы обработка прекратилась полностью, удалите аккаунт — все ваши данные будут удалены ' +
  'без возможности восстановления.';

export async function legalRoutes(app: FastifyInstance): Promise<void> {
  // ── Актуальные версии документов ──────────────────────────
  // Публичный намеренно: клиент должен знать версию ДО регистрации, чтобы показать
  // текст, под которым человек ставит галочку. Требовать здесь токен значило бы
  // «сначала согласитесь, потом покажем на что».
  app.get('/legal/documents', async () => LEGAL);

  // ── Что подписал текущий пользователь ─────────────────────
  app.get('/legal/consents', { preHandler: [app.authenticate] }, async (req) => {
    // ip/userAgent наружу не отдаём: они нужны только как внутреннее доказательство
    // факта согласия, в ответе от них пользы нет.
    const consents = await app.prisma.consent.findMany({
      where: { userId: req.user.sub },
      orderBy: { acceptedAt: 'asc' },
      select: { kind: true, documentVersion: true, acceptedAt: true, revokedAt: true },
    });

    // Чего не хватает прямо сейчас. Считает сервер, а не клиент: правило «согласие
    // действует, только если оно не отозвано И дано на текущую редакцию документа»
    // юридическое, и разъехаться между платформами оно не должно.
    // Непустой pending — это про две ситуации сразу: аккаунт заведён до того, как
    // согласия появились (57 таких на момент 31.07.2026), либо текст документа
    // обновился и старое согласие больше не покрывает новую редакцию.
    const pending = (Object.keys(CONSENT_VERSION) as (keyof typeof CONSENT_VERSION)[]).filter(
      (kind) =>
        !consents.some(
          (c) => c.kind === kind && c.revokedAt === null && c.documentVersion === CONSENT_VERSION[kind],
        ),
    );
    return { consents, pending, versions: CONSENT_VERSION };
  });

  // ── Согласие с актуальной версией документа ───────────────
  // Нужно, когда политика обновилась: старая запись остаётся в истории, добавляется
  // новая — так видно, на какую именно редакцию человек согласился и когда.
  app.post('/legal/consents/accept', { preHandler: [app.authenticate] }, async (req, reply) => {
    const parsed = kindSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
    }
    const { kind } = parsed.data;
    await app.prisma.consent.create({
      data: {
        userId: req.user.sub,
        kind,
        documentVersion: CONSENT_VERSION[kind],
        ip: req.ip,
        userAgent: req.headers['user-agent'] ?? null,
      },
    });
    return reply.send({ ok: true });
  });

  // ── Отзыв согласия ────────────────────────────────────────
  app.post('/legal/consents/revoke', { preHandler: [app.authenticate] }, async (req, reply) => {
    const parsed = kindSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
    }
    // Гасим все действующие согласия этого вида: если их накопилось несколько
    // (несколько редакций документа), отозвать надо все, иначе часть останется активной.
    await app.prisma.consent.updateMany({
      where: { userId: req.user.sub, kind: parsed.data.kind, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return reply.send({ ok: true, warning: REVOKE_WARNING });
  });

  // ── Удаление аккаунта ─────────────────────────────────────
  // Техническая реализация права «отозвать согласие и потребовать удаления данных».
  app.delete('/legal/account', { preHandler: [app.authenticate] }, async (req, reply) => {
    // Одного удаления пользователя достаточно: в schema.prisma onDelete: Cascade стоит
    // на всех связях User (профиль, онбординг, подписка, документы, чаты, вакансии,
    // визы, посты, каналы и участие в них, пакеты, лиды, жалобы, refresh-токены и сами
    // согласия) — осиротевших данных не остаётся.
    // deleteMany, а не delete: access-токен живёт свой час и после удаления, повторный
    // вызов на delete упал бы P2025 → 500, тогда как «аккаунта уже нет» — это ровно тот
    // результат, которого просил клиент.
    await app.prisma.user.deleteMany({ where: { id: req.user.sub } });
    return reply.code(204).send();
  });
}
