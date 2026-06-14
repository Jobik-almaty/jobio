import { api } from './client';

export type Country = {
  code: string;
  name: string;
  flag: string;
  avgSalaryUsd: number;
  topEmployers: string[];
  language: string;
  easeForForeigners: number;
  visaNote: string;
};

export type VisaInfo = {
  country: string | null;
  recommendations: { type: string; note: string }[];
  checklist: string[];
  firstStep: string | null;
};

export type VisaTask = { id: string; visaType: string; label: string; status: 'TODO' | 'IN_PROGRESS' | 'DONE' };

export const getCountries = (token: string) => api<{ countries: Country[] }>('/countries', { token });
export const getCountry = (token: string, code: string) => api<{ country: Country }>(`/countries/${code}`, { token });

export const getVisa = (token: string) => api<VisaInfo>('/visa', { token });
export const getVisaTasks = (token: string) => api<{ tasks: VisaTask[] }>('/visa/tasks', { token });
export const createVisaTasks = (token: string, visaType: string, labels: string[]) =>
  api<{ tasks: VisaTask[] }>('/visa/tasks', { method: 'POST', token, body: { visaType, labels } });
export const updateVisaTask = (token: string, id: string, status: VisaTask['status']) =>
  api<{ ok: boolean }>(`/visa/tasks/${id}`, { method: 'PATCH', token, body: { status } });
