import { api } from './client';

export type Profile = {
  firstName: string | null;
  lastName: string | null;
  citizenship: string | null;
  occupation: string | null;
  experienceYears: number | null;
  skills: string[];
  passportStatus: 'VALID' | 'EXPIRED' | 'NONE';
  relocationBudget: number | null;
  salaryMin: number | null;
  goal: 'WORK' | 'STUDY' | 'BUSINESS' | 'PERSONAL' | 'FAMILY_REUNION' | null;
  targetCountry: string | null;
  familyStatus: 'SINGLE' | 'COUPLE' | 'FAMILY_WITH_KIDS';
  [k: string]: unknown;
};

export const getProfile = (token: string) => api<{ profile: Profile }>('/profile', { token });
export const updateProfile = (token: string, patch: Partial<Profile>) =>
  api<{ profile: Profile }>('/profile', { method: 'PATCH', token, body: patch });
export const aiFillProfile = (token: string, text: string) =>
  api<{ profile: Profile; filledFields: string[]; creditsRemaining: number }>('/profile/ai-fill', { method: 'POST', token, body: { text } });

export const getOnboarding = (token: string) =>
  api<{ onboarding: { completed: boolean } }>('/onboarding', { token });
export const completeOnboarding = (token: string) =>
  api<{ onboarding: unknown }>('/onboarding/complete', { method: 'POST', token, body: {} });
export const patchOnboarding = (token: string, body: { currentStep?: number; answers?: Record<string, unknown> }) =>
  api<{ onboarding: unknown }>('/onboarding', { method: 'PATCH', token, body });
