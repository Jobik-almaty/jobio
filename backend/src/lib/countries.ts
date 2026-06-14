// Статичные карточки рынка труда по странам (раздел 2.4.3 / роадмап п.8).
export type Country = {
  code: string;
  name: string;
  flag: string;
  avgSalaryUsd: number; // средняя для IT/квалифицированных, в месяц
  topEmployers: string[];
  language: string; // требование к языку
  easeForForeigners: number; // 1..5 — лёгкость трудоустройства иностранцу
  visaNote: string;
};

export const COUNTRIES: Country[] = [
  { code: 'DE', name: 'Германия', flag: '🇩🇪', avgSalaryUsd: 5200, topEmployers: ['SAP', 'Siemens', 'Zalando'], language: 'Английский ок в IT, немецкий B1 — плюс', easeForForeigners: 4, visaNote: 'EU Blue Card для квалифицированных специалистов' },
  { code: 'PT', name: 'Португалия', flag: '🇵🇹', avgSalaryUsd: 3200, topEmployers: ['Farfetch', 'OutSystems', 'Talkdesk'], language: 'Английский в IT, португальский желателен', easeForForeigners: 4, visaNote: 'D3 (квалифицированный труд), D7 (пассивный доход), Digital Nomad' },
  { code: 'NL', name: 'Нидерланды', flag: '🇳🇱', avgSalaryUsd: 5000, topEmployers: ['Booking', 'Adyen', 'ASML'], language: 'Английский повсеместно', easeForForeigners: 5, visaNote: 'Highly Skilled Migrant — спонсорство работодателя' },
  { code: 'AE', name: 'ОАЭ', flag: '🇦🇪', avgSalaryUsd: 4500, topEmployers: ['Careem', 'Emirates', 'e&'], language: 'Английский', easeForForeigners: 4, visaNote: 'Work permit от работодателя, Golden Visa для топ-специалистов' },
  { code: 'US', name: 'США', flag: '🇺🇸', avgSalaryUsd: 9000, topEmployers: ['Google', 'Amazon', 'Microsoft'], language: 'Английский', easeForForeigners: 2, visaNote: 'H-1B (лотерея), O-1, L-1 — сложно и долго' },
  { code: 'ES', name: 'Испания', flag: '🇪🇸', avgSalaryUsd: 3300, topEmployers: ['Glovo', 'Cabify', 'Telefónica'], language: 'Испанский важен, английский в IT', easeForForeigners: 3, visaNote: 'Digital Nomad Visa, Highly Qualified Professional' },
  { code: 'CA', name: 'Канада', flag: '🇨🇦', avgSalaryUsd: 5500, topEmployers: ['Shopify', 'RBC', 'Telus'], language: 'Английский / французский', easeForForeigners: 4, visaNote: 'Express Entry (баллы), Global Talent Stream' },
  { code: 'PL', name: 'Польша', flag: '🇵🇱', avgSalaryUsd: 3000, topEmployers: ['Allegro', 'CD Projekt', 'Asseco'], language: 'Английский в IT, польский — плюс', easeForForeigners: 4, visaNote: 'Type D + work permit, Blue Card' },
  { code: 'GB', name: 'Великобритания', flag: '🇬🇧', avgSalaryUsd: 6500, topEmployers: ['Revolut', 'Monzo', 'DeepMind'], language: 'Английский', easeForForeigners: 3, visaNote: 'Skilled Worker Visa — спонсорство работодателя' },
  { code: 'GE', name: 'Грузия', flag: '🇬🇪', avgSalaryUsd: 2000, topEmployers: ['TBC', 'Bank of Georgia', 'Wissol'], language: 'Английский / русский', easeForForeigners: 5, visaNote: '1 год без визы для многих, простая регистрация ИП' },
];

export function findCountry(code: string): Country | undefined {
  return COUNTRIES.find((c) => c.code.toLowerCase() === code.toLowerCase());
}
