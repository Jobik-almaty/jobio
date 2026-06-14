// Провайдер вакансий. В рантайме — живой Remotive API (бесплатно, без ключа);
// в тестах и при сбое сети — синтетический мок (детерминированный, офлайн).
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

// Точка входа роутов. В тестах и при недоступности Remotive — детерминированный мок.
export async function searchJobs(q: JobQuery): Promise<JobPosting[]> {
  if (process.env.NODE_ENV === 'test') return searchJobsMock(q);
  try {
    return await searchRemotive(q);
  } catch (err) {
    console.warn('[jobs] Remotive недоступен, отдаю мок:', (err as Error).message);
    return searchJobsMock(q);
  }
}

type RemotiveJob = {
  id: number;
  url: string;
  title: string;
  company_name: string;
  candidate_required_location: string;
  salary: string;
};

// Живой источник вакансий — Remotive (ремоут-вакансии, без ключа).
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
  }));
}

function searchJobsMock(q: JobQuery): JobPosting[] {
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
