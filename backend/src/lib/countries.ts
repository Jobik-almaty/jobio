// Карточки рынка труда по странам (раздел 2.4.3 / роадмап п.8).
// Список намеренно короткий: сервис ведёт человека по конкретному пути трудоустройства
// (см. lib/journey.ts), а путь можно вести только там, где процесс реально отработан.
// Раньше здесь было 38 стран-витрин без сопровождения — их убрали.
// `popularity` — приоритет направления в выдаче (выше = выше в списке).
// Рейтинг кликабельности считается отдельно по реальным переходам.
export type Country = {
  code: string;
  name: string;
  flag: string;
  avgSalaryUsd: number; // средняя для квалифицированных, в месяц
  topEmployers: string[];
  language: string; // требование к языку
  easeForForeigners: number; // 1..5 — лёгкость трудоустройства иностранцу
  visaNote: string;
  popularity: number; // 1..100 — приоритет направления
};

export const COUNTRIES: Country[] = [
  { code: 'MV', name: 'Мальдивы', flag: '🇲🇻', avgSalaryUsd: 1200, topEmployers: ['Soneva', 'Sun Siyam', 'LUX*'], language: 'Английский', easeForForeigners: 4, visaNote: 'Work permit оформляет резорт-работодатель; проживание, питание и перелёт обычно за его счёт', popularity: 95 },
  { code: 'TR', name: 'Турция', flag: '🇹🇷', avgSalaryUsd: 2200, topEmployers: ['Trendyol', 'Getir', 'Peak Games'], language: 'Турецкий, английский в IT и туризме', easeForForeigners: 4, visaNote: 'ВНЖ (икамет), work permit от работодателя', popularity: 88 },
  { code: 'DE', name: 'Германия', flag: '🇩🇪', avgSalaryUsd: 5200, topEmployers: ['SAP', 'Siemens', 'Zalando'], language: 'Английский ок в IT, немецкий B1 — плюс', easeForForeigners: 4, visaNote: 'EU Blue Card для квалифицированных специалистов', popularity: 84 },
  { code: 'PL', name: 'Польша', flag: '🇵🇱', avgSalaryUsd: 3000, topEmployers: ['Allegro', 'CD Projekt', 'Asseco'], language: 'Английский в IT, польский — плюс', easeForForeigners: 4, visaNote: 'Виза D + разрешение на работу, Blue Card', popularity: 80 },
  { code: 'SK', name: 'Словакия', flag: '🇸🇰', avgSalaryUsd: 2100, topEmployers: ['Volkswagen Slovakia', 'ESET', 'Kia Slovakia'], language: 'Словацкий, английский в IT', easeForForeigners: 4, visaNote: 'Единое разрешение на пребывание с целью работы (виза D), Blue Card', popularity: 76 },
];

export function findCountry(code: string): Country | undefined {
  return COUNTRIES.find((c) => c.code.toLowerCase() === code.toLowerCase());
}
