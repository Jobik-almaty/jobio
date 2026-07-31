// Вызовы legal-эндпоинтов backend: версии документов, согласия, удаление аккаунта.
import { api } from './client';

export type ConsentKind = 'PERSONAL_DATA' | 'CROSS_BORDER';

// Версии актуальных редакций документов. Приходят без токена: клиенту нужно знать,
// под какой версией человек ставит галочку, ещё до регистрации.
export type LegalDocuments = {
  privacyPolicyVersion: string;
  personalDataConsentVersion: string;
  crossBorderConsentVersion: string;
  updatedAt: string;
};

// История согласий: на каждую редакцию документа своя запись, отозванные остаются
// в истории с заполненным revokedAt. Действующее согласие — то, где revokedAt === null.
export type Consent = {
  kind: ConsentKind;
  documentVersion: string;
  acceptedAt: string;
  revokedAt: string | null;
};

export const getLegalDocuments = () => api<LegalDocuments>('/legal/documents');

// pending — виды согласий, которых у пользователя сейчас нет: либо аккаунт заведён
// до появления согласий, либо документ обновился. Считает сервер (см. routes/legal.ts),
// клиент только показывает; своего правила «чего не хватает» у приложения быть не должно.
export type ConsentsResponse = {
  consents: Consent[];
  pending: ConsentKind[];
  versions: Record<ConsentKind, string>;
};

export const getConsents = (token: string) => api<ConsentsResponse>('/legal/consents', { token });

// Версию не передаём: сервер сам фиксирует свою текущую, иначе клиент мог бы
// записать согласие на редакцию, которой нет.
export const acceptConsent = (token: string, kind: ConsentKind) =>
  api<{ ok: boolean }>('/legal/consents/accept', { method: 'POST', token, body: { kind } });

// warning — готовый текст последствий отзыва, его показываем пользователю как есть.
export const revokeConsent = (token: string, kind: ConsentKind) =>
  api<{ ok: boolean; warning: string }>('/legal/consents/revoke', { method: 'POST', token, body: { kind } });

// 204 без тела — разбирать нечего.
export const deleteAccount = (token: string) => api<void>('/legal/account', { method: 'DELETE', token });
