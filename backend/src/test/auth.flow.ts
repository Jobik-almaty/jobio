// Сквозной сценарий аутентификации через fastify.inject (без реальной сети).
// Требует поднятого pglite-server и применённой схемы (см. scripts/test-auth.sh).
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

const email = `user_${Date.now()}@jobio.test`;
const password = 'supersecret123';

// — Регистрация
let r = await app.inject({ method: 'POST', url: '/auth/register', payload: { email, password } });
check('register → 201', r.statusCode === 201);
const reg = r.json();
check('register выдаёт accessToken', typeof reg.accessToken === 'string');
check('register выдаёт refreshToken', typeof reg.refreshToken === 'string');
check('ответ НЕ содержит passwordHash', !('passwordHash' in reg.user));
const access = reg.accessToken as string;
const refresh1 = reg.refreshToken as string;

// — Дубликат email
r = await app.inject({ method: 'POST', url: '/auth/register', payload: { email, password } });
check('повторная регистрация → 409', r.statusCode === 409);

// — Слабый пароль
r = await app.inject({ method: 'POST', url: '/auth/register', payload: { email: 'x@y.io', password: '123' } });
check('слабый пароль → 400', r.statusCode === 400);

// — /me с токеном
r = await app.inject({ method: 'GET', url: '/auth/me', headers: { authorization: `Bearer ${access}` } });
check('me с токеном → 200', r.statusCode === 200);
check('me возвращает тот же email', r.json().user.email === email);

// — /me без токена
r = await app.inject({ method: 'GET', url: '/auth/me' });
check('me без токена → 401', r.statusCode === 401);

// — Вход с неверным паролем
r = await app.inject({ method: 'POST', url: '/auth/login', payload: { email, password: 'wrongpass' } });
check('login с неверным паролем → 401', r.statusCode === 401);

// — Вход корректный
r = await app.inject({ method: 'POST', url: '/auth/login', payload: { email, password } });
check('login → 200', r.statusCode === 200);

// — Обновление токенов + ротация
r = await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: refresh1 } });
check('refresh → 200', r.statusCode === 200);
const refresh2 = r.json().refreshToken as string;
check('refresh выдаёт новый токен (ротация)', refresh2 !== refresh1);

// — Старый refresh после ротации недействителен
r = await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: refresh1 } });
check('старый refresh после ротации → 401', r.statusCode === 401);

// — Выход отзывает refresh
r = await app.inject({ method: 'POST', url: '/auth/logout', payload: { refreshToken: refresh2 } });
check('logout → 204', r.statusCode === 204);
r = await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: refresh2 } });
check('refresh после logout → 401', r.statusCode === 401);

// — OAuth-заглушка
r = await app.inject({ method: 'POST', url: '/auth/google', payload: {} });
check('google заглушка → 501', r.statusCode === 501);

// ── Восстановление пароля ───────────────────────────────────
const { devOutbox } = await import('../lib/mailer.js');

// — Запрос кода: несуществующий email не палится
r = await app.inject({ method: 'POST', url: '/auth/forgot', payload: { email: 'nobody@jobio.test' } });
check('forgot для чужого email → 200 (не палим базу)', r.statusCode === 200);
check('письмо чужому не отправлено', !devOutbox.has('nobody@jobio.test'));

// — Запрос кода для своего email
r = await app.inject({ method: 'POST', url: '/auth/forgot', payload: { email } });
check('forgot → 200', r.statusCode === 200);
const code = devOutbox.get(email) ?? '';
check('код из 6 цифр доставлен', /^\d{6}$/.test(code));

// — Неверный код
r = await app.inject({ method: 'POST', url: '/auth/reset', payload: { email, code: '000000', newPassword: 'brandnewpass1' } });
check('reset с неверным кодом → 401', r.statusCode === 401);

// — Сброс с верным кодом
r = await app.inject({ method: 'POST', url: '/auth/reset', payload: { email, code, newPassword: 'brandnewpass1' } });
check('reset → 200', r.statusCode === 200);
const resetBody = r.json();
check('reset выдаёт токены (автологин)', typeof resetBody.accessToken === 'string');

// — Код одноразовый
r = await app.inject({ method: 'POST', url: '/auth/reset', payload: { email, code, newPassword: 'anotherpass99' } });
check('повторный reset тем же кодом → 401', r.statusCode === 401);

// — Старый пароль больше не работает, новый — работает
r = await app.inject({ method: 'POST', url: '/auth/login', payload: { email, password } });
check('login со старым паролем → 401', r.statusCode === 401);
r = await app.inject({ method: 'POST', url: '/auth/login', payload: { email, password: 'brandnewpass1' } });
check('login с новым паролем → 200', r.statusCode === 200);

// ── Rate-limit: перебор паролей упирается в 429 ─────────────
let limited = false;
for (let i = 0; i < 15 && !limited; i++) {
  r = await app.inject({ method: 'POST', url: '/auth/login', payload: { email, password: 'bruteforce' } });
  limited = r.statusCode === 429;
}
check('перебор паролей → 429 (rate-limit)', limited);

await app.close();
console.log(`\n✅ ${passed} проверок пройдено`);
process.exit(0);
