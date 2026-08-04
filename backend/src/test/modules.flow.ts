// Сквозные тесты всех модулей: профиль, онбординг, вакансии, страны, визы,
// CV, документы, сообщество, подписка. In-process (inject) + pglite, стаб ИИ.
import assert from 'node:assert';
import type { LightMyRequestResponse } from 'fastify';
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
async function register(email: string): Promise<string> {
  const r = await app.inject({
    method: 'POST',
    url: '/auth/register',
    payload: { email, password: 'supersecret123', acceptPersonalData: true, acceptCrossBorder: true },
  });
  return r.json().accessToken as string;
}

type Res = Promise<LightMyRequestResponse>;
const token = await register(`mod_${Date.now()}@jobio.test`);
const get = (url: string, t = token): Res => app.inject({ method: 'GET', url, headers: H(t) });
const post = (url: string, payload?: object, t = token): Res => app.inject({ method: 'POST', url, headers: H(t), payload });
const patch = (url: string, payload?: object): Res => app.inject({ method: 'PATCH', url, headers: H(token), payload });
const del = (url: string): Res => app.inject({ method: 'DELETE', url, headers: H(token) });

// ─── АВТОРИЗАЦИЯ ───────────────────────────────────────────
console.log('— Авторизация');
check('GET /profile без токена → 401', (await app.inject({ method: 'GET', url: '/profile' })).statusCode === 401);
check('GET /jobs без токена → 401', (await app.inject({ method: 'GET', url: '/jobs' })).statusCode === 401);
check('GET /visa без токена → 401', (await app.inject({ method: 'GET', url: '/visa' })).statusCode === 401);

// ─── ОНБОРДИНГ → ПРОФИЛЬ ──────────────────────────────────
console.log('— Онбординг');
let r = await patch('/onboarding', { currentStep: 2, answers: { goal: 'WORK' } });
check('PATCH /onboarding → currentStep 2', r.json().onboarding.currentStep === 2);
r = await patch('/onboarding', { answers: { targetCountry: 'DE' } });
check('answers мёржатся (goal + targetCountry)', r.json().onboarding.answers.goal === 'WORK' && r.json().onboarding.answers.targetCountry === 'DE');
r = await post('/onboarding/complete', {});
check('complete → completed=true', r.json().onboarding.completed === true);
r = await get('/profile');
check('профиль получил goal из онбординга', r.json().profile.goal === 'WORK');
check('профиль получил targetCountry', r.json().profile.targetCountry === 'DE');

// — Дата переезда вводится текстом, и на проде это роняло завершение онбординга:
//   «09.2026» превращалось в Invalid Date и уходило в Prisma (500), а «сентябрь 2026»
//   молча записывалось как 31 декабря 2025. Ни то ни другое до базы доходить не должно.
r = await patch('/onboarding', { answers: { targetMoveDate: '09.2026' } });
check('PATCH принимает дату как есть (это черновик ответов)', r.statusCode === 200);
r = await post('/onboarding/complete', {});
check('complete с неразобранной датой → не 500', r.statusCode === 200);
r = await get('/profile');
check('неразобранная дата в профиль не попала', r.json().profile.targetMoveDate === null);

r = await patch('/onboarding', { answers: { targetMoveDate: 'сентябрь 2026' } });
r = await post('/onboarding/complete', {});
check('дата словами тоже не записывается', r.statusCode === 200);
r = await get('/profile');
check('вольный текст не превратился в чужую дату', r.json().profile.targetMoveDate === null);

r = await patch('/onboarding', { answers: { targetMoveDate: '2026-09' } });
r = await post('/onboarding/complete', {});
r = await get('/profile');
check('месяц в формате 2026-09 разбирается', (r.json().profile.targetMoveDate ?? '').startsWith('2026-09-01'));

r = await patch('/onboarding', { answers: { targetMoveDate: '2026-09-15' } });
r = await post('/onboarding/complete', {});
r = await get('/profile');
check('полная дата тоже разбирается', (r.json().profile.targetMoveDate ?? '').startsWith('2026-09-15'));

// ─── ПРОФИЛЬ ──────────────────────────────────────────────
console.log('— Профиль');
r = await patch('/profile', { occupation: 'Backend Developer', skills: ['Node.js', 'PostgreSQL'], salaryMin: 4000 });
check('PATCH /profile → 200', r.statusCode === 200);
check('массив навыков сохранён', JSON.stringify(r.json().profile.skills) === JSON.stringify(['Node.js', 'PostgreSQL']));
r = await get('/profile');
check('изменения профиля персистентны', r.json().profile.occupation === 'Backend Developer' && r.json().profile.salaryMin === 4000);
r = await patch('/profile', { experienceYears: -5 });
check('невалидный профиль → 400', r.statusCode === 400);

// ─── ИИ-ЗАПОЛНЕНИЕ ПРОФИЛЯ ────────────────────────────────
console.log('— Заполнить с Джобиком');
r = await post('/profile/ai-fill', { text: 'коротко' });
check('слишком короткий рассказ → 400', r.statusCode === 400);
// В AI_FAKE модель отдаёт не-JSON заглушку → корректный 422, профиль не тронут.
r = await post('/profile/ai-fill', { text: 'Я сварщик из Караганды, 12 лет опыта, хочу в Германию с семьёй.' });
check('нераспознанный ответ модели → 422', r.statusCode === 422);
check('профиль не изменён при 422', (await get('/profile')).json().profile.occupation === 'Backend Developer');
// Модель отработала — токены оплачены, поэтому кредит списывается и при неудачном разборе.
check('за неудачный разбор списан 1 кредит (30−1)', r.json().creditsRemaining === 29);

// ─── ВАКАНСИИ ─────────────────────────────────────────────
console.log('— Вакансии');
r = await get('/jobs');
check('GET /jobs → есть результаты', r.json().jobs.length > 0);
r = await get('/jobs?country=DE');
check('фильтр по стране DE', r.json().jobs.every((j: { country: string }) => j.country === 'DE'));
r = await get('/jobs?relocation=true');
check('фильтр релокации', r.json().jobs.every((j: { relocation: boolean }) => j.relocation === true));
const sampleJob = (await get('/jobs?country=DE')).json().jobs[0];
r = await post('/jobs/saved', sampleJob);
check('сохранение вакансии → 201', r.statusCode === 201);
const savedId = r.json().saved.id;
r = await post('/jobs/saved', sampleJob);
check('повторное сохранение идемпотентно', (await get('/jobs/saved')).json().saved.length === 1);
r = await del(`/jobs/saved/${savedId}`);
check('удаление из избранного → 204', r.statusCode === 204);
check('избранное пусто', (await get('/jobs/saved')).json().saved.length === 0);

// ─── СТРАНЫ ───────────────────────────────────────────────
console.log('— Страны');
r = await get('/countries');
// Каталог намеренно короткий: только направления, по которым сервис ведёт клиента.
check('GET /countries → пять направлений', r.json().countries.length === 5);
check('в каталоге ровно Мальдивы, Турция, Германия, Польша, Словакия', (() => {
  const codes = (r.json().countries as { code: string }[]).map((c) => c.code).sort();
  return JSON.stringify(codes) === JSON.stringify(['DE', 'MV', 'PL', 'SK', 'TR']);
})());
check('страны отсортированы по популярности', (() => {
  const cs = r.json().countries as { popularity: number }[];
  return cs.every((c, i) => i === 0 || cs[i - 1].popularity >= c.popularity);
})());
r = await get('/countries/DE');
check('GET /countries/DE → Германия', r.json().country.name === 'Германия');
r = await get('/countries/XX');
check('неизвестная страна → 404', r.statusCode === 404);

// ─── ПУТЬ КЛИЕНТА ─────────────────────────────────────────
console.log('— Путь клиента');
check('GET /journey без токена → 401', (await app.inject({ method: 'GET', url: '/journey' })).statusCode === 401);
r = await get('/journey');
check('GET /journey → пять направлений', r.json().countries.length === 5);
const mvCard = (r.json().countries as { code: string; available: boolean; stagesTotal: number; stagesDone: number }[]).find((c) => c.code === 'MV')!;
check('по Мальдивам путь доступен и в нём 7 этапов', mvCard.available === true && mvCard.stagesTotal === 7);
check('пройденных этапов пока нет', mvCard.stagesDone === 0);
check('по стране без пути available=false', (r.json().countries as { code: string; available: boolean }[]).find((c) => c.code === 'DE')!.available === false);

r = await get('/journey/MV');
check('GET /journey/MV → 7 этапов', r.json().stages.length === 7);
check('этапы по умолчанию не начаты', (r.json().stages as { status: string }[]).every((s) => s.status === 'TODO'));
check('у этапа есть что делает кандидат и что берут на себя', (() => {
  const s = r.json().stages[0] as { youDo: string[]; weDo: string[] };
  return s.youDo.length > 0 && s.weDo.length > 0;
})());
r = await get('/journey/DE');
check('страна из каталога без пути → available=false, этапов нет', r.json().available === false && r.json().stages.length === 0);
r = await get('/journey/XX');
check('страна вне каталога → 404', r.statusCode === 404);

r = await patch('/journey/MV/interview-prep', { status: 'DONE' });
check('отметка этапа → 200', r.statusCode === 200);
r = await get('/journey/MV');
check('статус этапа сохранился', (r.json().stages as { key: string; status: string }[]).find((s) => s.key === 'interview-prep')!.status === 'DONE');
check('счётчик пройденных вырос', (await get('/journey')).json().countries.find((c: { code: string }) => c.code === 'MV').stagesDone === 1);
// Повторная отметка не должна плодить строки: иначе счётчик пройденных этапов
// начинает расти от кликов, а не от реального прогресса.
await patch('/journey/MV/interview-prep', { status: 'DONE' });
check('повторная отметка не задваивает прогресс', (await get('/journey')).json().countries.find((c: { code: string }) => c.code === 'MV').stagesDone === 1);
r = await patch('/journey/MV/interview-prep', { status: 'TODO' });
check('отметку можно снять', (await get('/journey')).json().countries.find((c: { code: string }) => c.code === 'MV').stagesDone === 0);

check('несуществующий этап → 404', (await patch('/journey/MV/no-such-stage', { status: 'DONE' })).statusCode === 404);
check('этап у страны без пути → 404', (await patch('/journey/DE/interview-prep', { status: 'DONE' })).statusCode === 404);
check('неизвестный статус → 400', (await patch('/journey/MV/interview-prep', { status: 'MAYBE' })).statusCode === 400);

// Прогресс — персональный: чужие отметки не должны подмешиваться в свой путь.
await patch('/journey/MV/documents', { status: 'DONE' });
const otherToken = await register(`journey_other_${Date.now()}@jobio.test`);
check('у другого пользователя свой прогресс', (await get('/journey', otherToken)).json().countries.find((c: { code: string }) => c.code === 'MV').stagesDone === 0);
check('чужие отметки не видны в этапах', (await get('/journey/MV', otherToken)).json().stages.every((s: { status: string }) => s.status === 'TODO'));
await patch('/journey/MV/documents', { status: 'TODO' });

// ─── ВИЗЫ + ТРЕКЕР ────────────────────────────────────────
console.log('— Визы');
r = await get('/visa');
check('GET /visa → есть рекомендации', r.json().recommendations.length > 0);
check('firstStep про паспорт (статус NONE)', typeof r.json().firstStep === 'string' && r.json().firstStep.length > 0);
check('чеклист непустой', r.json().checklist.length > 0);
r = await post('/visa/tasks', { visaType: 'Blue Card', labels: ['Паспорт', 'Диплом', 'Оффер'] });
check('создание чеклиста → 201', r.statusCode === 201);
const tasks = (await get('/visa/tasks')).json().tasks;
check('3 задачи в трекере', tasks.length === 3);
r = await patch(`/visa/tasks/${tasks[0].id}`, { status: 'DONE' });
check('смена статуса задачи → ok', r.json().ok === true);
r = await patch('/visa/tasks/nonexistent', { status: 'DONE' });
check('несуществующая задача → 404', r.statusCode === 404);
r = await del(`/visa/tasks/${tasks[0].id}`);
check('удаление задачи → 204', r.statusCode === 204);

// Заявка на полное визовое сопровождение
r = await post('/visa/lead', { contact: 'me@example.com', country: 'Германия', note: 'Нужна помощь с Blue Card' });
check('заявка на сопровождение → 201', r.statusCode === 201 && r.json().ok === true);
r = await post('/visa/lead', { contact: '' });
check('заявка без контакта → 400', r.statusCode === 400);

// ─── CV-ГЕНЕРАТОР (списание кредитов) ─────────────────────
console.log('— CV-генератор');
// Паспортные данные и состав семьи не нужны для резюме, а уходили бы за границу
// вместе с профилем. Заполняем их, чтобы проверка ниже была не пустой.
await patch('/profile', { passportSeries: 'N01234567', citizenship: 'Казахстан', childrenCount: 2 });
r = await post('/cv', { standard: 'europass' });
check('POST /cv → 200', r.statusCode === 200);
// Заглушка ИИ возвращает эхо отправленного промпта — по нему видно, что реально ушло в модель.
check('серия паспорта не уходит в модель', !r.json().cv.includes('N01234567'));
check('состав семьи не уходит в модель', !r.json().cv.includes('childrenCount'));
check('профессия в модель уходит', r.json().cv.includes('Backend Developer'));
check('CV-текст получен', typeof r.json().cv === 'string' && r.json().cv.length > 0);
check('списано до 21 кредита (29−8)', r.json().creditsRemaining === 21);
const design = r.json().design as { accent?: string; font?: string; layout?: string } | undefined;
check('дизайн-токены в ответе', !!design && /^#[0-9a-f]{6}$/i.test(design.accent ?? '') && !!design.font && !!design.layout);
await app.prisma.subscription.update({ where: { userId: tokenUserId(token) }, data: { credits: 0 } });
r = await post('/cv', { standard: 'us' });
check('CV без кредитов → 402', r.statusCode === 402);
const fresh = await register(`mod2_${Date.now()}@jobio.test`);
r = await post('/cv', { standard: 'us' }, fresh);
check('CV без профиля → 400 NoProfile', r.statusCode === 400 && r.json().error === 'NoProfile');

// ─── ДОКУМЕНТЫ ────────────────────────────────────────────
console.log('— Документы');
r = await post('/documents', { category: 'PASSPORT', fileName: 'pass.pdf', fileUrl: 'https://example.com/pass.pdf' });
check('добавление документа → 201', r.statusCode === 201);
const docId = r.json().document.id;
check('документ в списке', (await get('/documents')).json().documents.length === 1);
r = await post('/documents', { category: 'PASSPORT', fileName: 'x', fileUrl: 'не-url' });
check('невалидный документ → 400', r.statusCode === 400);
r = await del(`/documents/${docId}`);
check('удаление документа → 204', r.statusCode === 204);

// ─── СООБЩЕСТВО ───────────────────────────────────────────
console.log('— Сообщество');
r = await post('/community/post', { country: 'Германия', title: 'Мой переезд', body: 'Было непросто, но получилось!' });
check('создание поста → 201', r.statusCode === 201);
const postId = r.json().post.id;
check('пост в общей ленте', (await get('/community/feed')).json().posts.length >= 1);
check('фильтр ленты по стране', (await get('/community/feed?country=Германия')).json().posts.length >= 1);
check('фильтр по другой стране пуст', (await get('/community/feed?country=Франция')).json().posts.length === 0);
r = await del(`/community/post/${postId}`);
check('удаление поста → 204', r.statusCode === 204);

// ─── ПОДПИСКА / PAYWALL ───────────────────────────────────
console.log('— Подписка');
r = await get('/subscription');
check('GET /subscription → каталог из 4 тарифов', r.json().catalog.length === 4);
r = await post('/subscription/change', { tier: 'PRO' });
check('смена тарифа → PRO', r.json().subscription.tier === 'PRO');
check('начислены кредиты PRO (1000)', r.json().subscription.credits === 1000);
check('/credits отражает PRO', (await get('/credits')).json().tier === 'PRO');
r = await post('/subscription/change', { tier: 'BAD' });
check('невалидный тариф → 400', r.statusCode === 400);

// ─── ПАКЕТЫ ПО СТРАНАМ ────────────────────────────────────
console.log('— Пакеты по странам');
r = await get('/packages');
check('GET /packages → 3 тарифа-срока', r.json().plans.length === 3);
check('пакеты: список стран совпадает с каталогом', r.json().countries.length === 5);
r = await post('/packages/buy', { country: 'DE', months: 3 });
check('покупка пакета DE на 3 мес → 201', r.statusCode === 201);
check('покупка вернула пакет на нужную страну', r.json().package.country === 'DE');
check('покупка пополнила кредиты', r.json().creditsAdded > 0);
check('активный пакет виден', (await get('/packages/active')).json().active.some((p: { country: string }) => p.country === 'DE'));
r = await post('/packages/buy', { country: 'XX', months: 3 });
check('покупка неизвестной страны → 404', r.statusCode === 404);
r = await post('/packages/buy', { country: 'DE', months: 99 });
check('неизвестный срок → 400', r.statusCode === 400);

// ─── КАНАЛЫ СООБЩЕСТВА ────────────────────────────────────
console.log('— Каналы');
r = await post('/community/channels', { name: 'Берлин IT', description: 'Чат айтишников', country: 'Германия' });
check('создание канала → 201', r.statusCode === 201);
const channelId = r.json().channel.id;
r = await get('/community/channels');
check('канал в списке + автор участник', r.json().channels.some((c: { id: string; joined: boolean }) => c.id === channelId && c.joined));
r = await post(`/community/channels/${channelId}/messages`, { body: 'Всем привет!' });
check('сообщение в канал → 201', r.statusCode === 201);
check('сообщение видно в канале', (await get(`/community/channels/${channelId}/messages`)).json().messages.length === 1);
r = await del(`/community/channels/${channelId}/join`);
check('выход из канала → 204', r.statusCode === 204);
r = await post(`/community/channels/${channelId}/messages`, { body: 'Я вышел' });
check('не-участник не может писать → 403', r.statusCode === 403);
r = await post('/community/channels/nonexistent/join', {});
check('вступление в несуществующий канал → 404', r.statusCode === 404);

// ─── ФОТО В КАНАЛАХ + ЖАЛОБЫ ──────────────────────────────
console.log('— Фото и жалобы');
await post(`/community/channels/${channelId}/join`, {}); // возвращаемся в канал
const PNG_URI = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
r = await post(`/community/channels/${channelId}/messages`, { body: '', imageData: PNG_URI });
check('фото-сообщение → 201', r.statusCode === 201);
const photoMsgId = r.json().message.id as string;
r = await get(`/community/channels/${channelId}/messages`);
check('фото помечено hasImage в ленте', r.json().messages.some((m: { id: string; hasImage?: boolean }) => m.id === photoMsgId && m.hasImage === true));
r = await get(`/community/messages/${photoMsgId}/image`);
check('содержимое фото отдаётся отдельным роутом', r.statusCode === 200 && r.json().imageData === PNG_URI);
r = await post(`/community/channels/${channelId}/messages`, { body: '', imageData: 'data:text/html;base64,PGI+' });
check('не-изображение отклоняется → 400', r.statusCode === 400);
r = await post(`/community/channels/${channelId}/messages`, { body: '' });
check('пустое сообщение без фото → 400', r.statusCode === 400);

// Жалобы: на своё нельзя, после 3 чужих — автоскрытие.
r = await post(`/community/messages/${photoMsgId}/report`, { reason: 'спам' });
check('жалоба на своё сообщение → 400', r.statusCode === 400);
const reporters = await Promise.all([1, 2, 3].map((i) => register(`rep${i}_${Date.now()}@jobio.test`)));
for (const [i, rt] of reporters.entries()) {
  await post(`/community/channels/${channelId}/join`, {}, rt);
  r = await post(`/community/messages/${photoMsgId}/report`, { reason: 'запрещённый контент' }, rt);
  check(`жалоба ${i + 1} принята`, r.statusCode === 200);
}
check('после 3 жалоб сообщение скрыто', r.json().hidden === true);
r = await get(`/community/channels/${channelId}/messages`);
check('скрытое не отдаётся в ленте', !r.json().messages.some((m: { id: string }) => m.id === photoMsgId));
r = await get(`/community/messages/${photoMsgId}/image`);
check('картинка скрытого сообщения → 404', r.statusCode === 404);
r = await post(`/community/messages/${photoMsgId}/report`, {}, reporters[0]);
check('жалоба на скрытое → 404', r.statusCode === 404);

await app.close();
console.log(`\n✅ ${passed} проверок пройдено`);
process.exit(0);

// Достаёт userId из JWT (payload.sub) без верификации — только для теста.
function tokenUserId(t: string): string {
  const payload = JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString());
  return payload.sub as string;
}
