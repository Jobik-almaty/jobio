import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { streamCompletion, AiUnavailableError, type ChatTurn } from '../lib/ai.js';
import { buildSystemPrompt } from '../lib/prompt.js';
import { chooseModel, creditCost, type RequestKind } from '../lib/tiers.js';
import { debitCredits, getSubscription, availableCredits } from '../lib/credits.js';
import { searchJobs, type JobPosting } from '../lib/jobsProvider.js';

const messageSchema = z.object({
  content: z.string().min(1).max(8000),
  threadId: z.string().optional(),
  kind: z.enum(['simple', 'plan', 'resume', 'cv', 'compare']).default('simple'),
});

const HISTORY_LIMIT = 50; // последних сообщений в контексте (раздел 2.3.3 PRD)
// Потолок контекста в символах (~8000 токенов): 50 длинных сообщений иначе
// разгоняют стоимость одного запроса в десятки раз и упираются в лимит модели.
const HISTORY_CHAR_BUDGET = 24_000;

// Собирает историю с конца, пока влезает в бюджет, и отрезает ведущие ответы
// ассистента: Anthropic API требует, чтобы диалог начинался с сообщения пользователя.
function buildHistory(messages: { role: string; content: string }[]): ChatTurn[] {
  const turns: ChatTurn[] = [];
  let budget = HISTORY_CHAR_BUDGET;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (m.role !== 'USER' && m.role !== 'ASSISTANT') continue;
    if (m.content.length > budget) break;
    budget -= m.content.length;
    turns.unshift({ role: m.role === 'USER' ? 'user' : 'assistant', content: m.content });
  }
  while (turns.length > 0 && turns[0].role === 'assistant') turns.shift();
  return turns;
}

export async function chatRoutes(app: FastifyInstance): Promise<void> {
  // ── Баланс кредитов и тариф ───────────────────────────────
  app.get('/credits', { preHandler: [app.authenticate] }, async (req) => {
    const sub = await getSubscription(app.prisma, req.user.sub);
    return { tier: sub.tier, credits: availableCredits(sub), periodResetAt: sub.periodResetAt };
  });

  // ── Список тредов ─────────────────────────────────────────
  app.get('/chat/threads', { preHandler: [app.authenticate] }, async (req) => {
    const threads = await app.prisma.chatThread.findMany({
      where: { userId: req.user.sub },
      orderBy: { createdAt: 'desc' },
    });
    return { threads };
  });

  // ── История треда ─────────────────────────────────────────
  app.get('/chat/threads/:id/messages', { preHandler: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const thread = await app.prisma.chatThread.findFirst({ where: { id, userId: req.user.sub } });
    if (!thread) return reply.code(404).send({ error: 'NotFound' });
    const messages = await app.prisma.chatMessage.findMany({
      where: { threadId: id },
      orderBy: { createdAt: 'asc' },
    });
    return { messages };
  });

  // ── Отправка сообщения боту (SSE-стриминг) ────────────────
  app.post('/chat/message', { preHandler: [app.authenticate] }, async (req, reply) => {
    const parsed = messageSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
    const { content, kind } = parsed.data;
    const userId = req.user.sub;

    const sub = await getSubscription(app.prisma, userId);
    const cost = creditCost(kind as RequestKind);
    const model = chooseModel(kind as RequestKind, sub.tier);

    // Проверка кредитов до запроса — без SSE, обычный 402.
    if (availableCredits(sub) < cost) {
      return reply.code(402).send({
        error: 'InsufficientCredits',
        remaining: availableCredits(sub),
        required: cost,
        message: 'Недостаточно кредитов. Обновите тариф для продолжения.',
      });
    }

    // Тред: существующий (своего пользователя) или новый.
    let threadId = parsed.data.threadId;
    if (threadId) {
      const owned = await app.prisma.chatThread.findFirst({ where: { id: threadId, userId } });
      if (!owned) return reply.code(404).send({ error: 'ThreadNotFound' });
    } else {
      const thread = await app.prisma.chatThread.create({
        data: { userId, title: content.slice(0, 60) },
      });
      threadId = thread.id;
    }

    // Контекст: история + профиль.
    const recent = await app.prisma.chatMessage.findMany({
      where: { threadId },
      orderBy: { createdAt: 'desc' },
      take: HISTORY_LIMIT,
    });
    const history = buildHistory(recent.reverse());
    const turns: ChatTurn[] = [...history, { role: 'user', content }];

    const profile = await app.prisma.profile.findUnique({ where: { userId } });

    // Живые вакансии под профиль — Джобик советует конкретные, а не абстрактные.
    // Ошибки источников не валят чат: без вакансий, но с ответом.
    let jobs: JobPosting[] = [];
    if (profile?.occupation) {
      try {
        const found = await searchJobs({
          query: [profile.occupation, ...(profile.skills ?? []).slice(0, 2)].filter(Boolean).join(' '),
          country: profile.targetCountry ?? undefined,
        });
        jobs = found.slice(0, 5);
      } catch {
        /* вакансии недоступны — отвечаем без них */
      }
    }
    const system = buildSystemPrompt(profile, jobs);

    // Сохраняем сообщение пользователя.
    await app.prisma.chatMessage.create({ data: { threadId, role: 'USER', content } });

    // Открываем SSE-поток.
    reply.hijack();
    const raw = reply.raw;
    raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      // Hijack обходит @fastify/cors — без этого заголовка браузер (веб-версия)
      // блокирует SSE-ответ, хотя нативным клиентам он не нужен.
      'Access-Control-Allow-Origin': '*',
    });
    const send = (data: unknown) => raw.write(`data: ${JSON.stringify(data)}\n\n`);
    send({ type: 'meta', threadId, model, kind, cost });

    // Ушёл пользователь — прекращаем генерацию: иначе токены продолжают тратиться
    // на ответ, который никто не получит.
    const abort = new AbortController();
    let done = false;
    raw.on('close', () => {
      if (!done) abort.abort();
    });

    let text = '';
    try {
      const result = await streamCompletion({
        model,
        system,
        messages: turns,
        signal: abort.signal,
        onText: (delta) => {
          text += delta;
          send({ type: 'delta', text: delta });
        },
      });

      const saved = await app.prisma.chatMessage.create({
        data: { threadId, role: 'ASSISTANT', content: result.text, model, creditsCost: cost },
      });
      const remaining = await debitCredits(app.prisma, userId, cost);

      send({
        type: 'done',
        messageId: saved.id,
        creditsSpent: cost,
        creditsRemaining: remaining,
        truncated: result.truncated,
      });
    } catch (err) {
      app.log.error(err);
      // Ответ оборвался на полуслове — сохраняем то, что пользователь уже увидел,
      // и списываем: эти токены Anthropic уже посчитал. Без единого символа — не списываем.
      if (text.length > 0) {
        await app.prisma.chatMessage
          .create({ data: { threadId, role: 'ASSISTANT', content: text, model, creditsCost: cost } })
          .catch(() => undefined);
        await debitCredits(app.prisma, userId, cost).catch(() => undefined);
      }
      send({
        type: 'error',
        message: err instanceof AiUnavailableError ? 'ИИ временно недоступен' : 'Ошибка генерации ответа',
      });
    } finally {
      done = true;
      raw.end();
    }
  });
}
