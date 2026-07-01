// Курируемый сид вакансий для рынков, которые не покрывают job-API (Adzuna и пр.).
// Сейчас: Мальдивы (MV) — резорт/гостеприимство, Турция (TR) — туризм + общепит + IT.
//
// ВАЖНО: это стартовые данные под MVP, чтобы матчинг работал по этим странам
// прямо сейчас. URL ведут на карьерные страницы реальных работодателей, но их
// нужно сверить/освежить перед публичным запуском. Позже сид заменяется на
// живой фид (партнёрские агентства, парсинг, прямые интеграции с сетями отелей).
import type { JobPosting, JobQuery } from './jobsProvider.js';

// Какие страны обслуживаются сидом (ISO-2). Имена/коды резолвятся в resolveSeedCountry.
export const SEED_COUNTRIES = new Set(['MV', 'TR']);

// Алиасы названий → код, чтобы ловить и 'Мальдивы', и 'Maldives', и 'mv'.
const COUNTRY_ALIASES: Record<string, string> = {
  mv: 'MV', maldives: 'MV', мальдивы: 'MV',
  tr: 'TR', turkey: 'TR', türkiye: 'TR', турция: 'TR',
};

// Приводит произвольный ввод страны к коду сида или null.
export function resolveSeedCountry(input?: string | null): string | null {
  if (!input) return null;
  const key = input.trim().toLowerCase();
  const code = COUNTRY_ALIASES[key] ?? (SEED_COUNTRIES.has(input.toUpperCase()) ? input.toUpperCase() : null);
  return code && SEED_COUNTRIES.has(code) ? code : null;
}

// Мальдивы: занятость завязана на резорты — найм через сети отелей и дайв-центры.
// Спонсорство визы, проживание и питание, как правило, на стороне работодателя.
const MALDIVES: JobPosting[] = [
  { externalId: 'mv-soneva-waiter', source: 'seed', title: 'Официант (F&B Service)', company: 'Soneva', location: 'Noonu Atoll', country: 'MV', salary: '$900–1300/мес + проживание', relocation: true, language: 'Английский', url: 'https://www.soneva.com/careers', category: 'food' },
  { externalId: 'mv-sunsiyam-commis', source: 'seed', title: 'Повар (Commis Chef)', company: 'Sun Siyam Resorts', location: 'Dhaalu Atoll', country: 'MV', salary: '$850–1200/мес + проживание', relocation: true, language: 'Английский', url: 'https://www.sunsiyam.com/careers', category: 'food' },
  { externalId: 'mv-lux-spa', source: 'seed', title: 'Спа-терапевт', company: 'LUX* South Ari Atoll', location: 'South Ari Atoll', country: 'MV', salary: '$800–1400/мес + проживание', relocation: true, language: 'Английский', url: 'https://luxresorts.com/en/careers', category: 'medical' },
  { externalId: 'mv-eurodivers-padi', source: 'seed', title: 'Дайв-инструктор (PADI)', company: 'Euro-Divers Maldives', location: 'Malé', country: 'MV', salary: '$1000–1800/мес + проживание', relocation: true, language: 'Английский', url: 'https://www.euro-divers.com/about/jobs', category: 'freelance' },
  { externalId: 'mv-crownchampa-watersports', source: 'seed', title: 'Инструктор по водным видам спорта', company: 'Crown & Champa Resorts', location: 'Lhaviyani Atoll', country: 'MV', salary: '$900–1500/мес + проживание', relocation: true, language: 'Английский', url: 'https://crownandchamparesorts.com/careers', category: 'freelance' },
  { externalId: 'mv-universal-housekeeping', source: 'seed', title: 'Хаускипинг (горничная/стюард)', company: 'Universal Resorts', location: 'Baa Atoll', country: 'MV', salary: '$700–950/мес + проживание', relocation: true, language: 'Английский', url: 'https://www.universalresorts.com.mv/careers', category: 'cleaning' },
  { externalId: 'mv-atmosphere-guestrelations', source: 'seed', title: 'Guest Relations (англ./рус.)', company: 'Atmosphere Hotels & Resorts', location: 'Malé', country: 'MV', salary: '$1100–1600/мес + проживание', relocation: true, language: 'Английский / русский', url: 'https://www.atmospherehotelsandresorts.com/careers', category: 'food' },
  { externalId: 'mv-soneva-photographer', source: 'seed', title: 'Резорт-фотограф / контент-мейкер', company: 'Soneva', location: 'Baa Atoll', country: 'MV', salary: '$1000–1500/мес + проживание', relocation: true, language: 'Английский', url: 'https://www.soneva.com/careers', category: 'media' },
];

// Турция: сильный спрос на русскоязычный персонал в туризме (Анталья) и IT в Стамбуле.
const TURKEY: JobPosting[] = [
  { externalId: 'tr-rixos-animator', source: 'seed', title: 'Аниматор (русскоязычный)', company: 'Rixos Hotels', location: 'Antalya', country: 'TR', salary: '$900–1400/мес + проживание', relocation: true, language: 'Русский / английский', url: 'https://careers.accor.com', category: 'media' },
  { externalId: 'tr-maxxroyal-guestrelations', source: 'seed', title: 'Guest Relations (рус./англ.)', company: 'Maxx Royal Resorts', location: 'Antalya', country: 'TR', salary: '$1000–1600/мес + проживание', relocation: true, language: 'Русский / английский', url: 'https://www.maxxroyal.com/en/career', category: 'food' },
  { externalId: 'tr-titanic-waiter', source: 'seed', title: 'Официант', company: 'Titanic Hotels', location: 'Antalya', country: 'TR', salary: '$800–1200/мес + проживание', relocation: true, language: 'Турецкий / русский', url: 'https://www.titanic.com.tr', category: 'food' },
  { externalId: 'tr-trendyol-frontend', source: 'seed', title: 'Frontend Developer (React)', company: 'Trendyol', location: 'Istanbul', country: 'TR', salary: '$2500–4000/мес', relocation: true, language: 'Английский', url: 'https://careers.trendyol.com', category: 'it' },
  { externalId: 'tr-getir-backend', source: 'seed', title: 'Backend Developer (Node.js)', company: 'Getir', location: 'Istanbul', country: 'TR', salary: '$2500–4200/мес', relocation: true, language: 'Английский', url: 'https://www.getir.com/en/careers/', category: 'it' },
  { externalId: 'tr-insider-smm', source: 'seed', title: 'SMM-менеджер (русскоязычный)', company: 'Insider', location: 'Istanbul', country: 'TR', salary: '$1500–2500/мес', relocation: false, language: 'Русский / английский', url: 'https://useinsider.com/careers/', category: 'smm' },
  { externalId: 'tr-guide-antalya', source: 'seed', title: 'Гид-экскурсовод (русскоязычный)', company: 'Pegas / локальный туроператор', location: 'Antalya', country: 'TR', salary: '$1000–1800/мес (сезон)', relocation: true, language: 'Русский / турецкий', url: 'https://www.kariyer.net', category: 'freelance' },
];

const BY_COUNTRY: Record<string, JobPosting[]> = { MV: MALDIVES, TR: TURKEY };

// Отдаёт сид по стране с учётом фильтров (категория, текстовый запрос, релокация).
export function seedJobs(q: JobQuery & { country: string }): JobPosting[] {
  const code = resolveSeedCountry(q.country);
  let list = code ? BY_COUNTRY[code] ?? [] : [];

  if (q.category) list = list.filter((j) => j.category === q.category);
  if (q.relocation) list = list.filter((j) => j.relocation);
  if (q.query) {
    const needle = q.query.toLowerCase();
    // Совпадение по названию или компании — мягкий полнотекст для сида.
    const hit = list.filter((j) => j.title.toLowerCase().includes(needle) || j.company.toLowerCase().includes(needle));
    // Если по запросу ничего не нашли — не возвращаем пусто, отдаём весь рынок страны.
    if (hit.length > 0) list = hit;
  }
  return list;
}
