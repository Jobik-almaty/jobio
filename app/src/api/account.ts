import { api } from './client';
import type { Tier } from './chat';

export type CatalogItem = { tier: Tier; priceUsd: number; credits: number; assistant: string; features: string[] };
export type SubInfo = { subscription: { tier: Tier; credits: number; periodResetAt: string }; catalog: CatalogItem[] };

export const getSubscription = (token: string) => api<SubInfo>('/subscription', { token });
export const changeTier = (token: string, tier: Tier) =>
  api<{ subscription: { tier: Tier; credits: number } }>('/subscription/change', { method: 'POST', token, body: { tier } });

import type { CvDesign } from '../lib/cvHtml';
export const generateCv = (token: string, standard: 'europass' | 'us' | 'uk', language: 'ru' | 'en', country?: string) =>
  api<{ cv: string; design?: CvDesign; standard: string; language: string; creditsRemaining: number }>('/cv', { method: 'POST', token, body: { standard, language, country } });

// Список приходит без содержимого файла — иначе каждое открытие экрана тянуло бы
// все документы пользователя целиком. Содержимое запрашивается по одному, при открытии.
export type Doc = { id: string; category: string; fileName: string; mimeType?: string; sizeBytes?: number; createdAt: string };
export type DocWithFile = Doc & { fileUrl: string };
export const getDocuments = (token: string) => api<{ documents: Doc[] }>('/documents', { token });
export const getDocument = (token: string, id: string) =>
  api<{ document: DocWithFile }>(`/documents/${id}`, { token });
export const addDocument = (
  token: string,
  body: { category: string; fileName: string; fileUrl: string; mimeType?: string; sizeBytes?: number },
) => api<{ document: DocWithFile }>('/documents', { method: 'POST', token, body });
export const deleteDocument = (token: string, id: string) => api<void>(`/documents/${id}`, { method: 'DELETE', token });

export type Post = { id: string; country: string; city: string | null; title: string; body: string; createdAt: string; user?: { profile?: { firstName?: string | null } | null } };
export const getFeed = (token: string, country?: string) =>
  api<{ posts: Post[] }>(`/community/feed${country ? `?country=${country}` : ''}`, { token });
export const createPost = (token: string, body: { country: string; city?: string; title: string; body: string }) =>
  api<{ post: Post }>('/community/post', { method: 'POST', token, body });

// ── Пакеты доступа по странам ──────────────────────────────
export type PackagePlan = { months: number; priceUsd: number; oldPriceUsd: number | null; credits: number; label: string };
export type CountryRef = { code: string; name: string; flag: string };
export type ActivePackage = { id: string; country: string; months: number; priceUsd: number; expiresAt: string };
export type PackagesInfo = { plans: PackagePlan[]; countries: CountryRef[]; active: ActivePackage[] };

export const getPackages = (token: string) => api<PackagesInfo>('/packages', { token });
export const buyPackage = (token: string, country: string, months: number) =>
  api<{ package: ActivePackage; creditsAdded: number }>('/packages/buy', { method: 'POST', token, body: { country, months } });

// ── Каналы сообщества ──────────────────────────────────────
export type Channel = { id: string; name: string; description: string | null; country: string | null; topic: string | null; members: number; messages: number; joined: boolean };
// hasImage вместо самой картинки: список опрашивается раз в 5 секунд, и data-URI
// до 5 МБ на сообщение перекачивался бы целиком при каждом опросе.
export type ChannelMessage = { id: string; body: string; hasImage?: boolean; createdAt: string; author: string; mine: boolean };
export type ChannelCategory = { id: string; label: string };

export const getChannelCategories = () => api<{ categories: ChannelCategory[] }>('/community/channel-categories');
export const getChannels = (token: string, topic?: string) =>
  api<{ channels: Channel[] }>(`/community/channels${topic ? `?topic=${encodeURIComponent(topic)}` : ''}`, { token });
export const createChannel = (token: string, body: { name: string; description?: string; country?: string; topic?: string }) =>
  api<{ channel: Channel }>('/community/channels', { method: 'POST', token, body });
export const joinChannel = (token: string, id: string) =>
  api<{ ok: boolean }>(`/community/channels/${id}/join`, { method: 'POST', token });
export const leaveChannel = (token: string, id: string) =>
  api<void>(`/community/channels/${id}/join`, { method: 'DELETE', token });
// before — id сообщения, от которого листаем в прошлое (страница отдаётся последними
// сообщениями, nextBefore из ответа передаётся сюда для подгрузки истории).
export const getChannelMessages = (token: string, id: string, before?: string) =>
  api<{ messages: ChannelMessage[]; hasMore: boolean; nextBefore: string | null }>(
    `/community/channels/${id}/messages${before ? `?before=${encodeURIComponent(before)}` : ''}`,
    { token },
  );
export const getChannelMessageImage = (token: string, messageId: string) =>
  api<{ imageData: string }>(`/community/messages/${messageId}/image`, { token });
export const postChannelMessage = (token: string, id: string, body: string, imageData?: string) =>
  api<{ message: unknown }>(`/community/channels/${id}/messages`, { method: 'POST', token, body: { body, imageData } });
export const reportMessage = (token: string, messageId: string, reason?: string) =>
  api<{ ok: boolean; hidden: boolean }>(`/community/messages/${messageId}/report`, { method: 'POST', token, body: { reason } });
