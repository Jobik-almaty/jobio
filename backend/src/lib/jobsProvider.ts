// Провайдер вакансий.
// Приоритет источников:
//   0) Сид — курируемые вакансии по рынкам, которые не покрывает Adzuna (MV, TR).
//   1) Adzuna — реальные вакансии по ВСЕМ секторам, если заданы ключи И страна
//      входит в его 19 рынков; по остальным странам каталога Adzuna не спрашиваем.
//   2) Remotive — живые IT-ремоут вакансии (без ключа), для категории IT.
//   3) Мок — детерминированный фолбэк (тесты и при сбое сети), с учётом категории.
import { config } from '../config.js';
import { resolveSeedCountry, seedJobs } from './seedJobs.js';

export type JobPosting = {
  externalId: string;
  source: string;
  title: string;
  company: string;
  location: string;
  country: string;
  salary: string;
  relocation: boolean;
  language: string;
  url: string;
  category: JobCategory;
};

export type JobCategory =
  | 'it' | 'farm' | 'food' | 'factory' | 'warehouse' | 'courier'
  | 'driver' | 'medical' | 'cleaning' | 'nanny' | 'smm' | 'media' | 'freelance';

// Каталог категорий: подпись для UI + англоязычный запрос для Adzuna.
export const JOB_CATEGORIES: { id: JobCategory; label: string; query: string }[] = [
  { id: 'it', label: 'IT-сфера', query: 'developer software engineer' },
  { id: 'farm', label: 'Фермы', query: 'farm worker agriculture harvest' },
  { id: 'food', label: 'Общепит', query: 'kitchen restaurant chef waiter' },
  { id: 'factory', label: 'Заводы', query: 'factory production operator' },
  { id: 'warehouse', label: 'Склады', query: 'warehouse picker packer logistics' },
  { id: 'courier', label: 'Курьеры', query: 'courier delivery rider' },
  { id: 'driver', label: 'Водители', query: 'driver chauffeur' },
  { id: 'medical', label: 'Врачи', query: 'nurse doctor caregiver medical' },
  { id: 'cleaning', label: 'Клининг', query: 'cleaner cleaning housekeeping' },
  { id: 'nanny', label: 'Няни', query: 'nanny babysitter au pair' },
  { id: 'smm', label: 'SMM', query: 'social media manager smm marketing' },
  { id: 'media', label: 'Мобилограф', query: 'videographer content creator photographer' },
  { id: 'freelance', label: 'Фриланс', query: 'freelance remote contract' },
];

export type JobQuery = { query?: string; country?: string; relocation?: boolean; category?: JobCategory };

// Выдача вместе с признаками её качества, чтобы роут мог честно предупредить:
//   degraded          — живые источники не ответили, показан выдуманный мок;
//   unsupportedMarket — по запрошенной стране живого странового фида нет вообще
//                       (ни сида, ни рынка Adzuna) — то, что показано, к ней не привязано.
export type JobsResult = { jobs: JobPosting[]; degraded: boolean; unsupportedMarket: boolean };

function categoryOf(id?: string): JobCategory {
  return (JOB_CATEGORIES.find((c) => c.id === id)?.id ?? 'it') as JobCategory;
}

// Кэш результатов на 30 минут: живые источники не дёргаются на каждый запрос,
// а выдача сама «обновляется» по истечении TTL.
const CACHE_TTL_MS = 30 * 60 * 1000;
// Деградированную выдачу держим не дольше минуты: иначе выдуманные компании
// (Globex, Initech) полчаса отдаются всем как настоящие вакансии и уходят в избранное.
const DEGRADED_TTL_MS = 60 * 1000;
// Ключ кэша строится из пользовательского ввода, поэтому число ключей ограничиваем:
// без потолка Map растёт по числу разных запросов и не освобождается никогда.
const CACHE_MAX_KEYS = 300;
// По той же причине обрезаем сам запрос: ключ должен соответствовать реально
// выполненному поиску, поэтому режем query до нормализации ключа, а не после.
const MAX_QUERY_LEN = 100;
const cache = new Map<string, { at: number; ttl: number; result: JobsResult }>();

function normalizeQuery(q: JobQuery): JobQuery {
  return { ...q, query: q.query?.trim().slice(0, MAX_QUERY_LEN) || undefined };
}

function cacheKey(q: JobQuery): string {
  // Все источники ищут без учёта регистра, поэтому регистр в ключ не входит.
  return JSON.stringify([
    q.query?.toLowerCase() ?? '',
    q.country?.trim().toUpperCase() ?? '',
    q.relocation ?? null,
    q.category ?? '',
  ]);
}

function cacheSet(key: string, result: JobsResult): void {
  const now = Date.now();
  const ttl = result.degraded ? DEGRADED_TTL_MS : CACHE_TTL_MS;
  // TTL проверяется только при чтении своего ключа, поэтому протухшее выметаем на записи.
  for (const [k, v] of cache) if (now - v.at >= v.ttl) cache.delete(k);
  // Map хранит порядок вставки, а на попадании ключ переставляется в конец —
  // значит, первый ключ и есть самый давно не использованный (LRU-вытеснение).
  while (cache.size >= CACHE_MAX_KEYS) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
  cache.set(key, { at: now, ttl, result });
}

// Точка входа роутов: только вакансии, без признаков качества выдачи.
export async function searchJobs(q: JobQuery): Promise<JobPosting[]> {
  return (await searchJobsDetailed(q)).jobs;
}

// То же самое, но с флагами degraded / unsupportedMarket для UI-предупреждения.
export async function searchJobsDetailed(q: JobQuery): Promise<JobsResult> {
  const norm = normalizeQuery(q);
  const key = cacheKey(norm);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < hit.ttl) {
    cache.delete(key);
    cache.set(key, hit); // освежаем позицию: недавно использованный ключ вытесняется последним
    return hit.result;
  }
  const result = await fetchJobs(norm);
  cacheSet(key, result);
  return result;
}

async function fetchJobs(q: JobQuery): Promise<JobsResult> {
  // 0) Сид-рынки (MV, TR) — у Adzuna их нет, поэтому отдаём курируемые вакансии.
  //    Иначе Adzuna молча подставил бы другую страну (GB) и выдал нерелевантное.
  const seedCountry = resolveSeedCountry(q.country);
  if (seedCountry) {
    return { jobs: seedJobs({ ...q, country: seedCountry }), degraded: false, unsupportedMarket: false };
  }

  // Рынок Adzuna для запрошенной страны; null — страны нет среди его рынков,
  // и тогда в Adzuna идти нельзя: он вернёт вакансии совсем другой страны.
  const market = adzunaCountry(q.country);
  const unsupportedMarket = market === null;

  // В тестах мок — штатный детерминированный источник, а не деградация.
  if (process.env.NODE_ENV === 'test') return { jobs: searchJobsMock(q), degraded: false, unsupportedMarket };

  // 1) Adzuna покрывает все категории — если есть ключи и страна входит в его рынки.
  if (market && config.adzunaAppId && config.adzunaAppKey) {
    try {
      return { jobs: await searchAdzuna(q, market), degraded: false, unsupportedMarket: false };
    } catch (err) {
      console.warn('[jobs] Adzuna недоступен:', (err as Error).message);
    }
  }

  // 2) Без Adzuna живой источник есть только для IT (Remotive) — ремоут, не привязан к стране.
  const cat = categoryOf(q.category);
  if (cat === 'it' || cat === 'freelance') {
    try {
      return { jobs: await searchRemotive(q), degraded: false, unsupportedMarket };
    } catch (err) {
      console.warn('[jobs] Remotive недоступен, отдаю мок:', (err as Error).message);
    }
  }

  // 3) Фолбэк — категорийный мок: вакансии выдуманные, поэтому выдача деградированная.
  return { jobs: searchJobsMock(q), degraded: true, unsupportedMarket };
}

// ── Adzuna ────────────────────────────────────────────────────
// Поддерживаемые страновые рынки Adzuna (ISO-2, нижний регистр).
const ADZUNA_COUNTRIES = new Set(['gb', 'us', 'at', 'au', 'be', 'br', 'ca', 'ch', 'de', 'es', 'fr', 'in', 'it', 'mx', 'nl', 'nz', 'pl', 'sg', 'za']);
const CURRENCY: Record<string, string> = {
  gb: '£', us: '$', ca: 'C$', au: 'A$', nz: 'NZ$', sg: 'S$', br: 'R$', mx: 'MX$', za: 'R', in: '₹',
  at: '€', be: '€', de: '€', es: '€', fr: '€', it: '€', nl: '€', ch: 'CHF ', pl: 'zł ',
};

// Рынок Adzuna по коду страны. null — рынка нет (из нашего каталога это MV, TR и SK):
// раньше сюда возвращалось 'gb', и пользователь получал британские вакансии с полем
// country: 'GB'. По Мальдивам и Турции выдачу закрывает собственная база (lib/seedJobs.ts).
// Пустая страна — не подмена: пользователь страну не выбирал (JobsScreen её не шлёт),
// поэтому ищем на рынке по умолчанию.
const ADZUNA_DEFAULT_COUNTRY = 'gb';

function adzunaCountry(country?: string): string | null {
  const c = (country ?? '').trim().toLowerCase();
  if (!c) return ADZUNA_DEFAULT_COUNTRY;
  return ADZUNA_COUNTRIES.has(c) ? c : null;
}

type AdzunaJob = {
  id: string;
  title: string;
  company?: { display_name?: string };
  location?: { display_name?: string };
  salary_min?: number;
  salary_max?: number;
  redirect_url: string;
};

// country — уже проверенный рынок Adzuna (см. adzunaCountry), поэтому подмены здесь нет.
async function searchAdzuna(q: JobQuery, country: string): Promise<JobPosting[]> {
  const cat = categoryOf(q.category);
  const what = (q.query?.trim() || JOB_CATEGORIES.find((c) => c.id === cat)?.query) ?? '';
  const cur = CURRENCY[country] ?? '';

  const params = new URLSearchParams({
    app_id: config.adzunaAppId,
    app_key: config.adzunaAppKey,
    results_per_page: '40',
    'content-type': 'application/json',
  });
  if (what) params.set('what', what);

  const res = await fetch(`https://api.adzuna.com/v1/api/jobs/${country}/search/1?${params.toString()}`, {
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Adzuna ${res.status}`);
  const data = (await res.json()) as { results: AdzunaJob[] };

  return data.results.map((j) => ({
    externalId: String(j.id),
    source: 'adzuna',
    title: j.title,
    company: j.company?.display_name || 'Компания',
    location: j.location?.display_name || country.toUpperCase(),
    country: country.toUpperCase(),
    salary: formatSalary(j.salary_min, j.salary_max, cur),
    relocation: false, // локальные вакансии — спонсорство не гарантировано
    language: 'Местный / английский',
    url: j.redirect_url,
    category: cat,
  }));
}

function formatSalary(min?: number, max?: number, cur = ''): string {
  if (!min && !max) return '—';
  const fmt = (n: number) => `${cur}${Math.round(n / 1000)}k`;
  if (min && max) return `${fmt(min)}–${fmt(max)}/год`;
  return `${fmt((min || max)!)}/год`;
}

// ── Remotive (IT-ремоут) ──────────────────────────────────────
type RemotiveJob = {
  id: number;
  url: string;
  title: string;
  company_name: string;
  candidate_required_location: string;
  salary: string;
};

async function searchRemotive(q: JobQuery): Promise<JobPosting[]> {
  const params = new URLSearchParams({ limit: '40' });
  if (q.query) params.set('search', q.query);
  const res = await fetch(`https://remotive.com/api/remote-jobs?${params.toString()}`, {
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Remotive ${res.status}`);
  const data = (await res.json()) as { jobs: RemotiveJob[] };
  return data.jobs.slice(0, 40).map((j) => ({
    externalId: String(j.id),
    source: 'remotive',
    title: j.title,
    company: j.company_name,
    location: j.candidate_required_location || 'Remote',
    country: (q.country ?? '').toUpperCase(),
    salary: j.salary || '—',
    relocation: true, // ремоут — без обязательного переезда
    language: 'English',
    url: j.url,
    category: categoryOf(q.category),
  }));
}

// ── Мок (офлайн/фолбэк), с учётом категории ──────────────────
const COMPANIES = ['Globex', 'Initech', 'Umbrella', 'Hooli', 'Stark Industries', 'Wonka Labs', 'Soylent', 'Vehement'];
// Города только по странам из каталога: мок не должен предлагать направления,
// по которым сервис не ведёт клиента.
const CITIES: Record<string, string[]> = {
  MV: ['Malé', 'Kaafu Atoll', 'Addu City'],
  TR: ['Istanbul', 'Antalya', 'Ankara'],
  DE: ['Berlin', 'Munich', 'Hamburg'],
  PL: ['Warsaw', 'Krakow', 'Wroclaw'],
  SK: ['Bratislava', 'Košice'],
};

// Реалистичные базовые позиции и зарплаты (USD/мес) по категориям.
const MOCK: Record<JobCategory, { titles: string[]; salary: [number, number] }> = {
  it: { titles: ['Backend Developer', 'Frontend Engineer', 'QA Engineer', 'DevOps Engineer'], salary: [3500, 7000] },
  farm: { titles: ['Сборщик урожая', 'Разнорабочий на ферме', 'Оператор теплицы', 'Работник птицефермы'], salary: [1500, 2500] },
  food: { titles: ['Повар', 'Помощник повара', 'Официант', 'Бариста', 'Посудомойщик'], salary: [1600, 2800] },
  factory: { titles: ['Оператор линии', 'Сборщик', 'Упаковщик', 'Контролёр качества'], salary: [1800, 3000] },
  warehouse: { titles: ['Комплектовщик', 'Грузчик', 'Кладовщик', 'Оператор погрузчика'], salary: [1700, 2900] },
  courier: { titles: ['Курьер пеший', 'Велокурьер', 'Курьер на авто'], salary: [1800, 3200] },
  driver: { titles: ['Водитель доставки', 'Водитель такси', 'Дальнобойщик', 'Водитель автобуса'], salary: [2200, 4000] },
  medical: { titles: ['Медсестра/медбрат', 'Сиделка', 'Санитар', 'Врач общей практики'], salary: [2500, 6000] },
  cleaning: { titles: ['Уборщик', 'Горничная', 'Клинер офисов'], salary: [1500, 2400] },
  nanny: { titles: ['Няня', 'Au pair', 'Гувернантка'], salary: [1600, 3000] },
  smm: { titles: ['SMM-менеджер', 'Контент-менеджер', 'Таргетолог'], salary: [1800, 3500] },
  media: { titles: ['Мобилограф', 'Видеограф', 'Фотограф контента'], salary: [1800, 3500] },
  freelance: { titles: ['Фриланс-дизайнер', 'Фриланс-разработчик', 'Копирайтер', 'Переводчик'], salary: [2000, 5000] },
};

function searchJobsMock(q: JobQuery): JobPosting[] {
  const cat = categoryOf(q.category);
  const conf = MOCK[cat];
  const countries = q.country ? [q.country.toUpperCase()] : Object.keys(CITIES);
  const out: JobPosting[] = [];
  let n = 0;
  for (const country of countries) {
    const cities = CITIES[country] ?? ['—'];
    for (const city of cities) {
      for (let i = 0; i < 4; i++) {
        const title = conf.titles[(n + i) % conf.titles.length];
        if (q.query && !title.toLowerCase().includes(q.query.toLowerCase())) continue;
        const relocation = (n + i) % 2 === 0;
        if (q.relocation && !relocation) continue;
        const lo = conf.salary[0] + ((n + i) % 4) * 150;
        const hi = conf.salary[1] - ((n + i) % 3) * 150;
        out.push({
          externalId: `${cat}-${country}-${city}-${n}-${i}`,
          source: 'mock',
          title,
          company: COMPANIES[(n + i) % COMPANIES.length],
          location: `${city}, ${country}`,
          country,
          salary: `$${lo}–${hi}/мес`,
          relocation,
          language: cat === 'it' ? 'English' : 'Местный / английский',
          url: 'https://example.com/job',
          category: cat,
        });
      }
      n++;
    }
  }
  return out.slice(0, 30);
}
