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
  popularity: number;
  clicks: number;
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
export const clickCountry = (token: string, code: string) =>
  api<{ code: string; clicks: number }>(`/countries/${code}/click`, { method: 'POST', token });

// Виза по выбранной стране (если не передать — по targetCountry из профиля).
export const getVisa = (token: string, country?: string) =>
  api<VisaInfo>(country ? `/visa?country=${encodeURIComponent(country)}` : '/visa', { token });
export const getVisaTasks = (token: string) => api<{ tasks: VisaTask[] }>('/visa/tasks', { token });
export const createVisaTasks = (token: string, visaType: string, labels: string[]) =>
  api<{ tasks: VisaTask[] }>('/visa/tasks', { method: 'POST', token, body: { visaType, labels } });
export const updateVisaTask = (token: string, id: string, status: VisaTask['status']) =>
  api<{ ok: boolean }>(`/visa/tasks/${id}`, { method: 'PATCH', token, body: { status } });

// Заявка на полное визовое сопровождение — с пользователем свяжется специалист.
export const createVisaLead = (token: string, body: { contact: string; country?: string; note?: string }) =>
  api<{ ok: boolean; leadId: string }>('/visa/lead', { method: 'POST', token, body });
