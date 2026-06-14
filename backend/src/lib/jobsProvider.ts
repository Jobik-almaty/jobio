// Провайдер вакансий. Сейчас — синтетические данные; интерфейс готов под замену
// реальным агрегатором (LinkedIn/Indeed/SerpApi) без изменения роутов.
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
};

const COMPANIES = ['Globex', 'Initech', 'Umbrella', 'Hooli', 'Stark Industries', 'Wonka Labs', 'Soylent', 'Vehement'];
const TITLES = ['Backend Developer', 'Frontend Engineer', 'Product Designer', 'Data Analyst', 'DevOps Engineer', 'QA Engineer', 'Mobile Developer', 'Project Manager'];
const CITIES: Record<string, string[]> = {
  DE: ['Berlin', 'Munich', 'Hamburg'],
  PT: ['Lisbon', 'Porto'],
  AE: ['Dubai', 'Abu Dhabi'],
  NL: ['Amsterdam', 'Rotterdam'],
  US: ['New York', 'Austin', 'Seattle'],
};

export type JobQuery = { query?: string; country?: string; relocation?: boolean };

export function searchJobs(q: JobQuery): JobPosting[] {
  const countries = q.country ? [q.country.toUpperCase()] : Object.keys(CITIES);
  const out: JobPosting[] = [];
  let n = 0;
  for (const country of countries) {
    const cities = CITIES[country] ?? ['—'];
    for (const city of cities) {
      for (let i = 0; i < 4; i++) {
        const title = TITLES[(n + i) % TITLES.length];
        if (q.query && !title.toLowerCase().includes(q.query.toLowerCase())) continue;
        const relocation = (n + i) % 2 === 0;
        if (q.relocation && !relocation) continue;
        out.push({
          externalId: `${country}-${city}-${n}-${i}`,
          source: 'mock',
          title,
          company: COMPANIES[(n + i) % COMPANIES.length],
          location: `${city}, ${country}`,
          country,
          salary: `€${50 + ((n + i) % 5) * 10}k–${70 + ((n + i) % 5) * 10}k`,
          relocation,
          language: 'English',
          url: 'https://example.com/job',
        });
      }
      n++;
    }
  }
  return out.slice(0, 30);
}
