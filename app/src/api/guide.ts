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

export const getCountries = (token: string) => api<{ countries: Country[] }>('/countries', { token });
export const getCountry = (token: string, code: string) => api<{ country: Country }>(`/countries/${code}`, { token });
export const clickCountry = (token: string, code: string) =>
  api<{ code: string; clicks: number }>(`/countries/${code}/click`, { method: 'POST', token });

// Путь клиента: этапы трудоустройства по стране и отметки пользователя.
export type StageStatus = 'TODO' | 'IN_PROGRESS' | 'DONE';

export type JourneyCountry = {
  code: string;
  name: string;
  flag: string;
  title: string | null;
  stagesTotal: number;
  stagesDone: number;
  available: boolean;
};

export type JourneyStage = {
  key: string;
  title: string;
  summary: string;
  youDo: string[];
  weDo: string[];
  note?: string;
  status: StageStatus;
};

// available: false — страна в каталоге есть, но путь по ней ещё готовится.
export type JourneyDetail = {
  country: { code: string; name: string; flag: string };
  available: boolean;
  title?: string;
  intro?: string;
  stages: JourneyStage[];
};

export const getJourneys = (token: string) => api<{ countries: JourneyCountry[] }>('/journey', { token });
export const getJourney = (token: string, code: string) => api<JourneyDetail>(`/journey/${code}`, { token });
export const setJourneyStage = (token: string, code: string, stage: string, status: StageStatus) =>
  api<{ ok: boolean }>(`/journey/${code}/${stage}`, { method: 'PATCH', token, body: { status } });
