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
};

export type SavedJob = Job & { id: string };

export const searchJobs = (token: string, q: { query?: string; country?: string; relocation?: boolean }) => {
  const params = new URLSearchParams();
  if (q.query) params.set('query', q.query);
  if (q.country) params.set('country', q.country);
  if (q.relocation) params.set('relocation', 'true');
  return api<{ jobs: Job[] }>(`/jobs?${params.toString()}`, { token });
};

export const getSavedJobs = (token: string) => api<{ saved: SavedJob[] }>('/jobs/saved', { token });
export const saveJob = (token: string, job: Job) => api<{ saved: SavedJob }>('/jobs/saved', { method: 'POST', token, body: job });
export const unsaveJob = (token: string, id: string) => api<void>(`/jobs/saved/${id}`, { method: 'DELETE', token });
