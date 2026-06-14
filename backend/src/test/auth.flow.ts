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

await app.close();
console.log(`\n✅ ${passed} проверок пройдено`);
process.exit(0);
