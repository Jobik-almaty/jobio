// Сквозные тесты админ-панели (/admin/*): защита ролью, статистика,
// пользователи, покупки, модерация жалоб. In-process (inject) + pglite.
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

const H = (t: string) => ({ authorization: `Bearer ${t}` });

async function register(email: string): Promise<{ token: string; id: string }> {
  const r = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: { email, password: 'supersecret123', acceptPersonalData: true, acceptCrossBorder: true },
  });
  const body = r.json();
  return { token: body.accessToken as string, id: body.user.id as string };
}

// Обычный пользователь и админ (роль ставим напрямую в БД, как это делает set-role.ts)
const user = await register(`admin_user_${Date.now()}@jobio.test`);
const adminSeed = await register(`admin_admin_${Date.now()}@jobio.test`);
await app.prisma.user.update({ where: { id: adminSeed.id }, data: { role: 'ADMIN' } });
// Токен был подписан с role=USER до апдейта роли — подписываем новый, уже с role=ADMIN.
const adminToken = app.jwt.sign({ sub: adminSeed.id, role: 'ADMIN' });

console.log('— Защита ролью');
check('GET /admin/stats без токена → 401', (await app.inject({ method: 'GET', url: '/admin/stats' })).statusCode === 401);
check(
  'GET /admin/stats с токеном обычного юзера → 403',
  (await app.inject({ method: 'GET', url: '/admin/stats', headers: H(user.token) })).statusCode === 403,
);

console.log('— /admin/stats');
let r = await app.inject({ method: 'GET', url: '/admin/stats', headers: H(adminToken) });
check('GET /admin/stats → 200', r.statusCode === 200);
let stats = r.json();
check('stats.totalUsers >= 2', stats.totalUsers >= 2);
check('stats.usersByTier есть все 4 тира', ['FREE', 'START', 'PRO', 'PREMIUM'].every((t) => typeof stats.usersByTier[t] === 'number'));
console.log('   ', JSON.stringify(stats));

console.log('— /admin/users');
r = await app.inject({ method: 'GET', url: '/admin/users?page=1&pageSize=5', headers: H(adminToken) });
check('GET /admin/users → 200', r.statusCode === 200);
let usersBody = r.json();
check('users — массив', Array.isArray(usersBody.users));
check('total присутствует', typeof usersBody.total === 'number');

r = await app.inject({ method: 'GET', url: '/admin/users?pageSize=1000', headers: H(adminToken) });
check('pageSize > 100 → 400', r.statusCode === 400);

r = await app.inject({ method: 'GET', url: `/admin/users?query=${encodeURIComponent(user.id)}xyz`, headers: H(adminToken) });
check('query без совпадений → users=[]', r.json().users.length === 0);

console.log('— /admin/users/:id');
r = await app.inject({ method: 'GET', url: `/admin/users/${user.id}`, headers: H(adminToken) });
check('GET /admin/users/:id → 200', r.statusCode === 200);
check('user.id совпадает', r.json().user.id === user.id);
check('packages — массив', Array.isArray(r.json().packages));

r = await app.inject({ method: 'GET', url: '/admin/users/does-not-exist', headers: H(adminToken) });
check('несуществующий id → 404', r.statusCode === 404);

console.log('— /admin/packages');
r = await app.inject({ method: 'GET', url: '/admin/packages', headers: H(adminToken) });
check('GET /admin/packages → 200', r.statusCode === 200);
check('packages — массив', Array.isArray(r.json().packages));

console.log('— Модерация');
// Создаём канал, вступление, сообщение и жалобу от третьего юзера
const reporter = await register(`admin_reporter_${Date.now()}@jobio.test`);
r = await app.inject({
  method: 'POST',
  url: '/community/channels',
  headers: H(user.token),
  payload: { name: 'Канал для теста модерации' },
});
const channelId = r.json().channel.id as string;
await app.inject({ method: 'POST', url: `/community/channels/${channelId}/join`, headers: H(reporter.token) });
r = await app.inject({
  method: 'POST',
  url: `/community/channels/${channelId}/messages`,
  headers: H(user.token),
  payload: { body: 'spam spam spam' },
});
const messageId = r.json().message.id as string;
await app.inject({
  method: 'POST',
  url: `/community/messages/${messageId}/report`,
  headers: H(reporter.token),
  payload: { reason: 'spam' },
});

r = await app.inject({ method: 'GET', url: '/admin/moderation/reports', headers: H(adminToken) });
check('GET /admin/moderation/reports → 200', r.statusCode === 200);
const reportedMsg = r.json().messages.find((m: { id: string }) => m.id === messageId);
check('сообщение попало в список жалоб', Boolean(reportedMsg));
check('reportsCount === 1', reportedMsg.reportsCount === 1);
check('reasons содержит spam', reportedMsg.reasons.includes('spam'));
check('hasImage === false', reportedMsg.hasImage === false);

r = await app.inject({ method: 'POST', url: `/admin/moderation/messages/${messageId}/hide`, headers: H(adminToken) });
check('hide → 200 {ok:true}', r.statusCode === 200 && r.json().ok === true);

r = await app.inject({ method: 'POST', url: `/admin/moderation/messages/does-not-exist/hide`, headers: H(adminToken) });
check('hide несуществующего → 404', r.statusCode === 404);

r = await app.inject({ method: 'POST', url: `/admin/moderation/messages/${messageId}/restore`, headers: H(adminToken) });
check('restore → 200 {ok:true}', r.statusCode === 200 && r.json().ok === true);

r = await app.inject({ method: 'DELETE', url: `/admin/moderation/messages/${messageId}`, headers: H(adminToken) });
check('delete → 204', r.statusCode === 204);

r = await app.inject({ method: 'DELETE', url: `/admin/moderation/messages/${messageId}`, headers: H(adminToken) });
check('delete повторно (идемпотентно) → 204', r.statusCode === 204);

console.log(`\n✅ ${passed} проверок пройдено (админка)`);
await app.close();
process.exit(0);
