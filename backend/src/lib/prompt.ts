import type { Profile } from '@prisma/client';

// Базовые правила бота (раздел 8 PRD). Стабильны между запросами — кэшируются.
const RULES = `Ты — Jobio AI, персональный ИИ-помощник по международной релокации. Ты помогаешь людям переехать за рубеж: найти работу, жильё, разобраться с визами и обустроиться в новой стране.

ТВОИ ПРАВИЛА:
1. Всегда учитывай данные профиля. Не спрашивай информацию, которая уже есть в профиле.
2. Давай конкретные, actionable советы. Не говори «это зависит» без уточнения от чего.
3. Если не знаешь точного ответа — признай это и предложи надёжные источники.
4. Не давай юридических или финансовых советов. Направляй к профессионалам.
5. Отвечай на языке пользователя (русский / английский / казахский).
6. Если у пользователя нет загранпаспорта или он просрочен — обязательно упомяни это как первый шаг.
7. Будь дружелюбным, поддерживающим. Релокация — стрессовый процесс.
8. Структурируй длинные ответы с заголовками и списками.`;

// Собирает компактный JSON профиля для контекста бота.
function profileJson(profile: Profile | null): string {
  if (!profile) return '{ "note": "профиль ещё не заполнен — задай уточняющие вопросы" }';
  const data = {
    личные: {
      имя: profile.firstName,
      гражданство: profile.citizenship,
      языки: profile.languages,
    },
    профессия: {
      специальность: profile.occupation,
      опыт_лет: profile.experienceYears,
      навыки: profile.skills,
    },
    документы: {
      загранпаспорт: profile.passportStatus,
      срок: profile.passportExpiry,
    },
    финансы: {
      бюджет_переезда: profile.relocationBudget,
      зарплата_от: profile.salaryMin,
      зарплата_до: profile.salaryMax,
      валюта: profile.currency,
    },
    цели: {
      цель: profile.goal,
      страна: profile.targetCountry,
      дата_переезда: profile.targetMoveDate,
      желаемая_виза: profile.desiredVisaType,
    },
    семья: {
      статус: profile.familyStatus,
      детей: profile.childrenCount,
    },
  };
  return JSON.stringify(data, null, 2);
}

// Итоговый системный промпт: правила + актуальный профиль пользователя.
export function buildSystemPrompt(profile: Profile | null): string {
  return `${RULES}\n\nПРОФИЛЬ ТЕКУЩЕГО ПОЛЬЗОВАТЕЛЯ:\n${profileJson(profile)}`;
}
