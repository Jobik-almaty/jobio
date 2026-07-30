// Вызовы админ-эндпоинтов backend. Все требуют роль ADMIN — при обычном токене
// сервер ответит 403, поэтому экраны админки показываются только владельцу роли.
import { api } from './client';

export type AdminStats = {
  totalUsers: number;
  usersByTier: { FREE: number; START: number; PRO: number; PREMIUM: number };
  totalPackagesSold: number;
  totalRevenueUsd: number;
  activePackages: number;
  pendingReports: number;
  hiddenMessages: number;
};

export type AdminUserRow = {
  id: string;
  email: string | null;
  phone: string | null;
  role: string;
  locale: string;
  createdAt: string;
  tier: string;
  credits: number;
  purchasedCredits: number;
  periodResetAt: string | null;
  activePackagesCount: number;
};

export type AdminPackage = {
  id: string;
  country: string;
  months: number;
  priceUsd: number;
  startedAt: string;
  expiresAt: string;
};

export type AdminUserDetail = {
  user: { id: string; email: string | null; phone: string | null; role: string; locale: string; createdAt: string };
  subscription: {
    tier: string;
    status: string;
    credits: number;
    purchasedCredits: number;
    periodResetAt: string;
  } | null;
  profile: {
    occupation: string | null;
    targetCountry: string | null;
    citizenship: string | null;
    goal: string | null;
  } | null;
  packages: AdminPackage[];
  documentsCount: number;
  chatThreadsCount: number;
};

export type AdminPackageRow = AdminPackage & { userId: string; userEmail: string | null };

export type AdminReport = {
  id: string;
  channelId: string;
  channelName: string;
  authorEmail: string | null;
  body: string;
  hasImage: boolean;
  hidden: boolean;
  reportsCount: number;
  reasons: string[];
  createdAt: string;
};

type Page = { query?: string; page?: number; pageSize?: number };

function pageParams(p: Page): string {
  const params = new URLSearchParams();
  if (p.query) params.set('query', p.query);
  if (p.page) params.set('page', String(p.page));
  if (p.pageSize) params.set('pageSize', String(p.pageSize));
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export const getAdminStats = (token: string) => api<AdminStats>('/admin/stats', { token });

export const getAdminUsers = (token: string, p: Page = {}) =>
  api<{ users: AdminUserRow[]; total: number; page: number; pageSize: number }>(`/admin/users${pageParams(p)}`, { token });

export const getAdminUserDetail = (token: string, id: string) =>
  api<AdminUserDetail>(`/admin/users/${id}`, { token });

export const getAdminPackages = (token: string, p: Omit<Page, 'query'> = {}) =>
  api<{ packages: AdminPackageRow[]; total: number; page: number; pageSize: number }>(`/admin/packages${pageParams(p)}`, { token });

export const getAdminReports = (token: string) =>
  api<{ messages: AdminReport[] }>('/admin/moderation/reports', { token });

export const hideMessage = (token: string, id: string) =>
  api<{ ok: boolean }>(`/admin/moderation/messages/${id}/hide`, { method: 'POST', token });

export const restoreMessage = (token: string, id: string) =>
  api<{ ok: boolean }>(`/admin/moderation/messages/${id}/restore`, { method: 'POST', token });

// Ответ 204 без тела — клиент это уже умеет (см. api<void> в client.ts).
export const deleteMessage = (token: string, id: string) =>
  api<void>(`/admin/moderation/messages/${id}`, { method: 'DELETE', token });
