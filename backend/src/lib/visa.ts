import type { Profile } from '@prisma/client';
import { findCountry } from './countries.js';

// Базовый чеклист документов под рабочую визу (универсальный каркас).
const BASE_CHECKLIST = [
  'Действующий загранпаспорт',
  'Оффер от работодателя / приглашение',
  'Подтверждение квалификации (диплом)',
  'Медицинская страховка',
  'Подтверждение финансов',
  'Фотографии по требованиям',
  'Заполненная анкета на визу',
];

export type VisaRecommendation = { type: string; note: string };

export function recommendVisa(profile: Profile | null, overrideCountry?: string | null): {
  country: string | null;
  recommendations: VisaRecommendation[];
  checklist: string[];
  firstStep: string | null;
} {
  // Приоритет: явно выбранная в помощнике страна, иначе targetCountry из профиля.
  const country = overrideCountry ?? profile?.targetCountry ?? null;
  const card = country ? findCountry(country) : undefined;

  const recommendations: VisaRecommendation[] = [];
  if (card) {
    recommendations.push({ type: `Виза для: ${country}`, note: card.visaNote });
  }
  if (profile?.goal === 'STUDY') recommendations.push({ type: 'Студенческая виза', note: 'Зачисление в учебное заведение + подтверждение средств' });
  if (profile?.goal === 'BUSINESS') recommendations.push({ type: 'Бизнес/стартап виза', note: 'Бизнес-план, регистрация компании, капитал' });
  if (recommendations.length === 0) recommendations.push({ type: 'Рабочая виза', note: 'Уточните страну назначения в профиле для точных рекомендаций' });

  // Первый шаг: паспорт, если его нет или просрочен.
  let firstStep: string | null = null;
  if (profile?.passportStatus === 'NONE') firstStep = 'Оформить загранпаспорт — без него двигаться нельзя';
  else if (profile?.passportStatus === 'EXPIRED') firstStep = 'Заменить просроченный загранпаспорт';

  return { country, recommendations, checklist: BASE_CHECKLIST, firstStep };
}
