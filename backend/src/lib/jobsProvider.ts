// Провайдер вакансий.
// Приоритет источников:
//   0) Сид — курируемые вакансии по рынкам, которые не покрывает Adzuna (MV, TR).
//   1) Adzuna — реальные вакансии по ВСЕМ секторам (~20 стран), если заданы ключи.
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

function categoryOf(id?: string): JobCategory {
  return (JOB_CATEGORIES.find((c) => c.id === id)?.id ?? 'it') as JobCategory;
}

// Кэш результатов на 30 минут: живые источники не дёргаются на каждый запрос,
// а выдача сама «обновляется» по истечении TTL.
const CACHE_TTL_MS = 30 * 60 * 1000;
const cache = new Map<string, { at: number; jobs: JobPosting[] }>();

// Точка входа роутов.
export async function searchJobs(q: JobQuery): Promise<JobPosting[]> {
  const key = JSON.stringify([q.query ?? '', q.country ?? '', q.relocation ?? null, q.category ?? '']);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.jobs;
  const jobs = await fetchJobs(q);
  cache.set(key, { at: Date.now(), jobs });
  return jobs;
}

async function fetchJobs(q: JobQuery): Promise<JobPosting[]> {
  // 0) Сид-рынки (MV, TR) — у Adzuna их нет, поэтому отдаём курируемые вакансии.
  //    Иначе Adzuna молча подставил бы другую страну (GB) и выдал нерелевантное.
  const seedCountry = resolveSeedCountry(q.country);
  if (seedCountry) return seedJobs({ ...q, country: seedCountry });

  if (process.env.NODE_ENV === 'test') return searchJobsMock(q);

  // 1) Adzuna покрывает все категории — если есть ключи.
  if (config.adzunaAppId && config.adzunaAppKey) {
    try {
      return await searchAdzuna(q);
    } catch (err) {
      console.warn('[jobs] Adzuna недоступен:', (err as Error).message);
    }
  }

  // 2) Без ключей Adzuna живой источник есть только для IT (Remotive).
  const cat = categoryOf(q.category);
  if (cat === 'it' || cat === 'freelance') {
    try {
      return await searchRemotive(q);
    } catch (err) {
      console.warn('[jobs] Remotive недоступен, отдаю мок:', (err as Error).message);
    }
  }

  // 3) Фолбэк — категорийный мок.
  return searchJobsMock(q);
}

// ── Adzuna ────────────────────────────────────────────────────
// Поддерживаемые страновые рынки Adzuna (ISO-2, нижний регистр).
const ADZUNA_COUNTRIES = new Set(['gb', 'us', 'at', 'au', 'be', 'br', 'ca', 'ch', 'de', 'es', 'fr', 'in', 'it', 'mx', 'nl', 'nz', 'pl', 'sg', 'za']);
const CURRENCY: Record<string, string> = {
  gb: '£', us: '$', ca: 'C$', au: 'A$', nz: 'NZ$', sg: 'S$', br: 'R$', mx: 'MX$', za: 'R', in: '₹',
  at: '€', be: '€', de: '€', es: '€', fr: '€', it: '€', nl: '€', ch: 'CHF ', pl: 'zł ',
};

function adzunaCountry(country?: string): string {
  const c = (country ?? '').toLowerCase();
  return ADZUNA_COUNTRIES.has(c) ? c : 'gb';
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

async function searchAdzuna(q: JobQuery): Promise<JobPosting[]> {
  const cat = categoryOf(q.category);
  const what = (q.query?.trim() || JOB_CATEGORIES.find((c) => c.id === cat)?.query) ?? '';
  const country = adzunaCountry(q.country);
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
const CITIES: Record<string, string[]> = {
  DE: ['Berlin', 'Munich', 'Hamburg'],
  PT: ['Lisbon', 'Porto'],
  AE: ['Dubai', 'Abu Dhabi'],
  NL: ['Amsterdam', 'Rotterdam'],
  US: ['New York', 'Austin', 'Seattle'],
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
