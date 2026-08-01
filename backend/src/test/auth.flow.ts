// Сквозной сценарий аутентификации через fastify.inject (без реальной сети).
// Требует поднятого pglite-server и применённой схемы (см. scripts/test-auth.sh).
import assert from 'node:assert';
import { buildApp } from '../app.js';
import { LEGAL } from '../lib/legalDocs.js';
import { hashToken, usedTokenMarker } from '../lib/tokens.js';
import { config } from '../config.js';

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
// Регистрация без обоих согласий невозможна, поэтому они входят в базовый payload.
const consent = { acceptPersonalData: true, acceptCrossBorder: true } as const;
const bearer = (t: string) => ({ authorization: `Bearer ${t}` });

// — Адрес API больше не раздаёт сайт, но старые ссылки на него не должны ломаться:
//   браузер уводим на сайт, а клиенты API получают честный JSON-404, а не HTML.
let r = await app.inject({ method: 'GET', url: '/', headers: { accept: 'text/html' } });
check('GET / из браузера → редирект на сайт', r.statusCode === 302 && r.headers.location === config.webUrl);
r = await app.inject({ method: 'GET', url: '/какая-то/страница', headers: { accept: 'text/html' } });
check('произвольный путь из браузера → редирект на сайт', r.statusCode === 302);
r = await app.inject({ method: 'GET', url: '/no-such-route' });
check('несуществующий роут без accept:text/html → 404 JSON', r.statusCode === 404 && r.json().error === 'NotFound');
r = await app.inject({ method: 'GET', url: '/health', headers: { accept: 'text/html' } });
check('/health не перехватывается редиректом', r.statusCode === 200 && r.json().status === 'ok');

// — Регистрация
r = await app.inject({ method: 'POST', url: '/auth/register', payload: { email, password, ...consent } });
check('register → 201', r.statusCode === 201);
const reg = r.json();
check('register выдаёт accessToken', typeof reg.accessToken === 'string');
check('register выдаёт refreshToken', typeof reg.refreshToken === 'string');
check('ответ НЕ содержит passwordHash', !('passwordHash' in reg.user));
const access = reg.accessToken as string;
const refresh1 = reg.refreshToken as string;

// — Дубликат email
r = await app.inject({ method: 'POST', url: '/auth/register', payload: { email, password, ...consent } });
check('повторная регистрация → 409', r.statusCode === 409);

// — Слабый пароль
r = await app.inject({ method: 'POST', url: '/auth/register', payload: { email: 'x@y.io', password: '123', ...consent } });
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

// — Повтор сразу после ротации = гонка вкладок, а не кража: обе вкладки должны
//   продолжить работать. Раньше такой повтор отзывал все сессии пользователя.
r = await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: refresh1 } });
check('повтор старого refresh в окне гонки → 200', r.statusCode === 200);
const refresh2b = r.json().refreshToken as string;
check('в окне гонки выдаётся новая пара', typeof refresh2b === 'string' && refresh2b !== refresh1);
r = await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: refresh2 } });
check('сессия первой вкладки не отозвана', r.statusCode === 200);
const refresh3 = r.json().refreshToken as string;

// — Тот же повтор, но позже окна гонки, — считаем утечкой: отзываем ВСЕ сессии.
//   Сдвигаем отметку ротации в прошлое, чтобы не ждать реальную минуту.
await app.prisma.refreshToken.updateMany({
  where: { token: usedTokenMarker(hashToken(refresh1)) },
  data: { rotatedAt: new Date(Date.now() - 10 * 60_000) },
});
r = await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: refresh1 } });
check('повтор старого refresh вне окна гонки → 401', r.statusCode === 401);
r = await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: refresh3 } });
check('после подозрения на кражу отозваны все сессии', r.statusCode === 401);

// — Сессии, выданные до перехода на хэширование, продолжают работать.
//   Проверка переходного кода (findRefreshRow): в базе лежит сырое значение.
r = await app.inject({ method: 'POST', url: '/auth/login', payload: { email, password } });
const legacyRaw = r.json().refreshToken as string;
await app.prisma.refreshToken.update({
  where: { token: hashToken(legacyRaw) },
  data: { token: legacyRaw },
});
r = await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: legacyRaw } });
check('старая сессия с сырым токеном в базе → 200', r.statusCode === 200);
const afterLegacy = r.json().refreshToken as string;
check('после ротации сырое значение из базы исчезло',
  (await app.prisma.refreshToken.findUnique({ where: { token: legacyRaw } })) === null);
check('новый токен хранится хэшем',
  (await app.prisma.refreshToken.findUnique({ where: { token: hashToken(afterLegacy) } })) !== null);

// — Выход отзывает refresh
r = await app.inject({ method: 'POST', url: '/auth/logout', payload: { refreshToken: afterLegacy } });
check('logout → 204', r.statusCode === 204);
r = await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: afterLegacy } });
check('refresh после logout → 401', r.statusCode === 401);

// — Выход по старому (сырому) токену тоже должен отзывать сессию.
r = await app.inject({ method: 'POST', url: '/auth/login', payload: { email, password } });
const legacyLogout = r.json().refreshToken as string;
await app.prisma.refreshToken.update({
  where: { token: hashToken(legacyLogout) },
  data: { token: legacyLogout },
});
await app.inject({ method: 'POST', url: '/auth/logout', payload: { refreshToken: legacyLogout } });
r = await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: legacyLogout } });
check('logout по сырому токену отзывает сессию', r.statusCode === 401);

// — OAuth-заглушка
r = await app.inject({ method: 'POST', url: '/auth/google', payload: {} });
check('google заглушка → 501', r.statusCode === 501);

// ── Согласия на обработку персональных данных (закон РК № 94-V) ──
type ConsentRow = { kind: string; documentVersion: string; acceptedAt: string; revokedAt: string | null };
async function consentsOf(token: string): Promise<ConsentRow[]> {
  const res = await app.inject({ method: 'GET', url: '/legal/consents', headers: bearer(token) });
  return res.json().consents as ConsentRow[];
}

// — Без согласия регистрация не проходит: поле обязательно, а не «по умолчанию true»
r = await app.inject({
  method: 'POST',
  url: '/auth/register',
  payload: { email: `noconsent_${Date.now()}@jobio.test`, password },
});
check('регистрация без acceptPersonalData → 400', r.statusCode === 400);

// — Снятая галочка = отказ, а не «пропустим»
r = await app.inject({
  method: 'POST',
  url: '/auth/register',
  payload: {
    email: `refused_${Date.now()}@jobio.test`,
    password,
    acceptPersonalData: false,
    acceptCrossBorder: true,
  },
});
check('регистрация с acceptPersonalData: false → 400', r.statusCode === 400);

// — Версии документов нужны клиенту ДО регистрации, значит роут публичный
r = await app.inject({ method: 'GET', url: '/legal/documents' });
check('legal/documents без токена → 200', r.statusCode === 200);
check('legal/documents отдаёт версию политики', r.json().privacyPolicyVersion === LEGAL.privacyPolicyVersion);
check(
  'legal/documents отдаёт версию согласия на трансграничную передачу',
  r.json().crossBorderConsentVersion === LEGAL.crossBorderConsentVersion,
);

// — После успешной регистрации записаны два действующих согласия
r = await app.inject({ method: 'GET', url: '/legal/consents', headers: bearer(access) });
check('legal/consents → 200', r.statusCode === 200);
let consents = r.json().consents as ConsentRow[];
check('после регистрации два согласия', consents.length === 2);
check('оба согласия действуют (revokedAt = null)', consents.every((c) => c.revokedAt === null));
check(
  'есть отдельное согласие на трансграничную передачу',
  consents.some((c) => c.kind === 'CROSS_BORDER'),
);
check(
  'согласие записано на актуальную версию документа',
  consents.find((c) => c.kind === 'PERSONAL_DATA')?.documentVersion === LEGAL.personalDataConsentVersion,
);

// — Отзыв: строка не исчезает, а помечается датой отзыва
r = await app.inject({
  method: 'POST',
  url: '/legal/consents/revoke',
  headers: bearer(access),
  payload: { kind: 'CROSS_BORDER' },
});
check('consents/revoke → 200', r.statusCode === 200);
check('revoke предупреждает о последствиях', typeof r.json().warning === 'string' && r.json().warning.length > 20);
consents = await consentsOf(access);
check(
  'отозванное согласие получило revokedAt',
  consents.find((c) => c.kind === 'CROSS_BORDER')?.revokedAt !== null,
);
check(
  'согласие на обработку отзывом не задето',
  consents.find((c) => c.kind === 'PERSONAL_DATA')?.revokedAt === null,
);

// — Повторное согласие (сценарий обновлённой политики): история сохраняется
r = await app.inject({
  method: 'POST',
  url: '/legal/consents/accept',
  headers: bearer(access),
  payload: { kind: 'CROSS_BORDER' },
});
check('consents/accept → 200', r.statusCode === 200);
consents = await consentsOf(access);
check(
  'после повторного согласия действующее CROSS_BORDER снова есть',
  consents.some((c) => c.kind === 'CROSS_BORDER' && c.revokedAt === null),
);
check('отозванное согласие осталось в истории', consents.filter((c) => c.kind === 'CROSS_BORDER').length === 2);

// — pending: чего пользователю не хватает прямо сейчас. По этому полю приложение
//   решает, показывать ли экран-заслон с согласиями, поэтому оно проверяется отдельно.
r = await app.inject({ method: 'GET', url: '/legal/consents', headers: bearer(access) });
check('у пользователя со всеми согласиями pending пуст', r.json().pending.length === 0);
check('отдаются актуальные версии документов', r.json().versions.PERSONAL_DATA === LEGAL.personalDataConsentVersion);

r = await app.inject({
  method: 'POST',
  url: '/legal/consents/revoke',
  headers: bearer(access),
  payload: { kind: 'CROSS_BORDER' },
});
r = await app.inject({ method: 'GET', url: '/legal/consents', headers: bearer(access) });
check('после отзыва вид попадает в pending', JSON.stringify(r.json().pending) === JSON.stringify(['CROSS_BORDER']));
await app.inject({
  method: 'POST',
  url: '/legal/consents/accept',
  headers: bearer(access),
  payload: { kind: 'CROSS_BORDER' },
});
r = await app.inject({ method: 'GET', url: '/legal/consents', headers: bearer(access) });
check('после согласия pending снова пуст', r.json().pending.length === 0);

// — Аккаунт, заведённый до появления согласий: записей Consent нет вообще.
//   Ровно таких пользователей на проде 57, и войти они должны на экран-заслон,
//   а не в приложение — иначе обработка идёт без законного основания.
const legacyEmail = `legacy_${Date.now()}@jobio.test`;
r = await app.inject({ method: 'POST', url: '/auth/register', payload: { email: legacyEmail, password, ...consent } });
const legacyAccess = r.json().accessToken as string;
await app.prisma.consent.deleteMany({ where: { user: { email: legacyEmail } } });
r = await app.inject({ method: 'GET', url: '/legal/consents', headers: bearer(legacyAccess) });
check('старый аккаунт без согласий: pending содержит оба вида', r.json().pending.length === 2);
check('вход при этом не сломан (роут отвечает 200)', r.statusCode === 200);
for (const kind of ['PERSONAL_DATA', 'CROSS_BORDER']) {
  await app.inject({ method: 'POST', url: '/legal/consents/accept', headers: bearer(legacyAccess), payload: { kind } });
}
r = await app.inject({ method: 'GET', url: '/legal/consents', headers: bearer(legacyAccess) });
check('после принятия условий старый аккаунт проходит заслон', r.json().pending.length === 0);
check('согласия записаны на актуальные версии',
  (r.json().consents as ConsentRow[]).every((c) => c.documentVersion === LEGAL.personalDataConsentVersion));

// — Согласие на устаревшую редакцию документа не считается действующим: если текст
//   обновили, человек должен увидеть заслон снова.
await app.prisma.consent.updateMany({
  where: { user: { email: legacyEmail }, kind: 'PERSONAL_DATA' },
  data: { documentVersion: '2000-01-01' },
});
r = await app.inject({ method: 'GET', url: '/legal/consents', headers: bearer(legacyAccess) });
check('согласие на старую редакцию → снова в pending', r.json().pending.includes('PERSONAL_DATA'));

// — Право «отозвать согласие и потребовать удаления»: удаление аккаунта
const doomedEmail = `doomed_${Date.now()}@jobio.test`;
r = await app.inject({ method: 'POST', url: '/auth/register', payload: { email: doomedEmail, password, ...consent } });
check('register для проверки удаления → 201', r.statusCode === 201);
const doomed = r.json() as { accessToken: string; refreshToken: string };
r = await app.inject({ method: 'DELETE', url: '/legal/account', headers: bearer(doomed.accessToken) });
check('legal/account DELETE → 204', r.statusCode === 204);
r = await app.inject({ method: 'POST', url: '/auth/login', payload: { email: doomedEmail, password } });
check('вход после удаления аккаунта → 401', r.statusCode === 401);
r = await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: doomed.refreshToken } });
check('refresh-токен удалённого аккаунта → 401 (ушёл каскадом)', r.statusCode === 401);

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
