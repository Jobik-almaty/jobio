import { api } from './client';
import type { Tier } from './chat';

export type CatalogItem = { tier: Tier; priceUsd: number; credits: number; assistant: string; features: string[] };
export type SubInfo = { subscription: { tier: Tier; credits: number; periodResetAt: string }; catalog: CatalogItem[] };

export const getSubscription = (token: string) => api<SubInfo>('/subscription', { token });
export const changeTier = (token: string, tier: Tier) =>
  api<{ subscription: { tier: Tier; credits: number } }>('/subscription/change', { method: 'POST', token, body: { tier } });

export const generateCv = (token: string, standard: 'europass' | 'us' | 'uk', language: 'ru' | 'en') =>
  api<{ cv: string; standard: string; language: string; creditsRemaining: number }>('/cv', { method: 'POST', token, body: { standard, language } });

export type Doc = { id: string; category: string; fileName: string; fileUrl: string; mimeType?: string; createdAt: string };
export const getDocuments = (token: string) => api<{ documents: Doc[] }>('/documents', { token });
export const addDocument = (
  token: string,
  body: { category: string; fileName: string; fileUrl: string; mimeType?: string; sizeBytes?: number },
) => api<{ document: Doc }>('/documents', { method: 'POST', token, body });
export const deleteDocument = (token: string, id: string) => api<void>(`/documents/${id}`, { method: 'DELETE', token });

export type Post = { id: string; country: string; city: string | null; title: string; body: string; createdAt: string; user?: { profile?: { firstName?: string | null } | null } };
export const getFeed = (token: string, country?: string) =>
  api<{ posts: Post[] }>(`/community/feed${country ? `?country=${country}` : ''}`, { token });
export const createPost = (token: string, body: { country: string; city?: string; title: string; body: string }) =>
  api<{ post: Post }>('/community/post', { method: 'POST', token, body });
