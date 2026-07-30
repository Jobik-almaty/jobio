import { api } from './client';

export type Job = {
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
  category?: string;
};

export type JobCategory = { id: string; label: string; query: string };

export type SavedJob = Job & { id: string };

export const getJobCategories = () => api<{ categories: JobCategory[] }>('/jobs/categories');

export const searchJobs = (token: string, q: { query?: string; country?: string; relocation?: boolean; category?: string }) => {
  const params = new URLSearchParams();
  if (q.query) params.set('query', q.query);
  if (q.country) params.set('country', q.country);
  if (q.relocation) params.set('relocation', 'true');
  if (q.category) params.set('category', q.category);
  return api<{ jobs: Job[]; degraded: boolean; unsupportedMarket: boolean }>(`/jobs?${params.toString()}`, { token });
};

export const getSavedJobs = (token: string) => api<{ saved: SavedJob[] }>('/jobs/saved', { token });
export const saveJob = (token: string, job: Job) => api<{ saved: SavedJob }>('/jobs/saved', { method: 'POST', token, body: job });
export const unsaveJob = (token: string, id: string) => api<void>(`/jobs/saved/${id}`, { method: 'DELETE', token });
