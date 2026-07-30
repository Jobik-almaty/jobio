// Сквозной сценарий ИИ-чата: кредиты, маршрутизация моделей, SSE, история.
// Один процесс через fastify.inject + единый app.prisma (стаб ИИ, AI_FAKE=1).
import assert from 'node:assert';
import { buildApp } from '../app.js';

const app = buildApp();
await app.ready();

let passed = 0;
function check(name: string, cond: boolean): void {
  assert.ok(cond, `ПРОВАЛ: ${name}`);
  console.log(`  ✓ ${name}`);
  passed++;
}

type SseEvent = { type: string; [k: string]: unknown };
function parseSse(payload: string): SseEvent[] {
  return payload
    .split('\n\n')
    .map((block) => block.split('\n').find((l) => l.startsWith('data: ')))
    .filter((l): l is string => Boolean(l))
    .map((l) => JSON.parse(l.slice(6)) as SseEvent);
}

const auth = (token: string) => ({ authorization: `Bearer ${token}` });

// — Регистрация
let r = await app.inject({
  method: 'POST',
  url: '/auth/register',
  payload: {
    email: `chat_${Date.now()}@jobio.test`,
    password: 'supersecret123',
    acceptPersonalData: true,
    acceptCrossBorder: true,
  },
});
check('register → 201', r.statusCode === 201);
const token = r.json().accessToken as string;
const userId = r.json().user.id as string;

// — Стартовый баланс
r = await app.inject({ method: 'GET', url: '/credits', headers: auth(token) });
check('начальный тариф FREE', r.json().tier === 'FREE');
check('начальные кредиты = 30', r.json().credits === 30);

// — Простое сообщение: FREE → Haiku, цена 1
r = await app.inject({ method: 'POST', url: '/chat/message', headers: auth(token), payload: { content: 'Куда мне переехать?', kind: 'simple' } });
check('SSE статус 200', r.statusCode === 200);
let ev = parseSse(r.payload);
const meta1 = ev.find((e) => e.type === 'meta')!;
check('FREE → модель haiku', String(meta1.model).includes('haiku'));
check('simple стоит 1 кредит', meta1.cost === 1);
check('пришли delta-события', ev.some((e) => e.type === 'delta'));
check('после ответа остаток 29', ev.find((e) => e.type === 'done')!.creditsRemaining === 29);
const threadId = meta1.threadId as string;

// — Тред и история
r = await app.inject({ method: 'GET', url: '/chat/threads', headers: auth(token) });
check('создан 1 тред', r.json().threads.length === 1);
r = await app.inject({ method: 'GET', url: `/chat/threads/${threadId}/messages`, headers: auth(token) });
const msgs = r.json().messages;
check('история: user + assistant', msgs.length === 2);
check('порядок ролей верный', msgs[0].role === 'USER' && msgs[1].role === 'ASSISTANT');
check('у ответа сохранена модель', String(msgs[1].model).includes('haiku'));

// — Маршрутизация на PRO: тяжёлый запрос → Opus, цена 10
await app.prisma.subscription.update({ where: { userId }, data: { tier: 'PRO', credits: 1000 } });
r = await app.inject({ method: 'POST', url: '/chat/message', headers: auth(token), payload: { content: 'Сравни Германию, Португалию и ОАЭ', kind: 'compare' } });
ev = parseSse(r.payload);
const meta2 = ev.find((e) => e.type === 'meta')!;
check('PRO + compare → opus', String(meta2.model).includes('opus'));
check('compare стоит 10 кредитов', meta2.cost === 10);
check('после compare остаток 990', ev.find((e) => e.type === 'done')!.creditsRemaining === 990);

// — Продолжение в том же треде
r = await app.inject({ method: 'POST', url: '/chat/message', headers: auth(token), payload: { content: 'А что по визам?', kind: 'simple', threadId } });
check('тот же тред переиспользован', parseSse(r.payload).find((e) => e.type === 'meta')!.threadId === threadId);

// — Нет кредитов → 402
await app.prisma.subscription.update({ where: { userId }, data: { credits: 0 } });
r = await app.inject({ method: 'POST', url: '/chat/message', headers: auth(token), payload: { content: 'ещё', kind: 'simple' } });
check('нет кредитов → 402', r.statusCode === 402);

await app.close();
console.log(`\n✅ ${passed} проверок пройдено`);
process.exit(0);
