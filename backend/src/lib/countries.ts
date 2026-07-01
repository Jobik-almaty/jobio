// Карточки рынка труда по странам (раздел 2.4.3 / роадмап п.8).
// Список покрывает основные направления, куда реально едут работать из СНГ —
// от безвиза/лёгкого старта (Грузия, Сербия, Армения) до ЕС, Залива и Азии.
// `popularity` — ориентир интереса аудитории СНГ (выше = популярнее), исходный
// порядок выдачи. Рейтинг кликабельности считается отдельно по реальным переходам.
export type Country = {
  code: string;
  name: string;
  flag: string;
  avgSalaryUsd: number; // средняя для квалифицированных, в месяц
  topEmployers: string[];
  language: string; // требование к языку
  easeForForeigners: number; // 1..5 — лёгкость трудоустройства иностранцу
  visaNote: string;
  popularity: number; // 1..100 — интерес аудитории СНГ
};

export const COUNTRIES: Country[] = [
  { code: 'AE', name: 'ОАЭ', flag: '🇦🇪', avgSalaryUsd: 4500, topEmployers: ['Careem', 'Emirates', 'e&'], language: 'Английский', easeForForeigners: 4, visaNote: 'Work permit от работодателя, Golden Visa для топ-специалистов', popularity: 95 },
  { code: 'DE', name: 'Германия', flag: '🇩🇪', avgSalaryUsd: 5200, topEmployers: ['SAP', 'Siemens', 'Zalando'], language: 'Английский ок в IT, немецкий B1 — плюс', easeForForeigners: 4, visaNote: 'EU Blue Card для квалифицированных специалистов', popularity: 90 },
  { code: 'US', name: 'США', flag: '🇺🇸', avgSalaryUsd: 9000, topEmployers: ['Google', 'Amazon', 'Microsoft'], language: 'Английский', easeForForeigners: 2, visaNote: 'H-1B (лотерея), O-1, L-1 — сложно и долго', popularity: 88 },
  { code: 'GE', name: 'Грузия', flag: '🇬🇪', avgSalaryUsd: 2000, topEmployers: ['TBC', 'Bank of Georgia', 'Wissol'], language: 'Английский / русский', easeForForeigners: 5, visaNote: '1 год без визы для многих, простая регистрация ИП', popularity: 85 },
  { code: 'RS', name: 'Сербия', flag: '🇷🇸', avgSalaryUsd: 1800, topEmployers: ['Nordeus', 'Endava', 'Vega IT'], language: 'Английский в IT, сербский — плюс', easeForForeigners: 5, visaNote: 'ВНЖ по работе/фрилансу, лёгкая релокация', popularity: 82 },
  { code: 'TR', name: 'Турция', flag: '🇹🇷', avgSalaryUsd: 2200, topEmployers: ['Trendyol', 'Getir', 'Peak Games'], language: 'Турецкий, английский в IT', easeForForeigners: 4, visaNote: 'ВНЖ (икамет), work permit от работодателя', popularity: 80 },
  { code: 'MV', name: 'Мальдивы', flag: '🇲🇻', avgSalaryUsd: 1200, topEmployers: ['Soneva', 'Sun Siyam', 'LUX*'], language: 'Английский', easeForForeigners: 4, visaNote: 'Work permit от резорта/отеля — спонсорство работодателя; проживание, питание и перелёт обычно за счёт нанимателя', popularity: 58 },
  { code: 'PL', name: 'Польша', flag: '🇵🇱', avgSalaryUsd: 3000, topEmployers: ['Allegro', 'CD Projekt', 'Asseco'], language: 'Английский в IT, польский — плюс', easeForForeigners: 4, visaNote: 'Type D + work permit, Blue Card', popularity: 78 },
  { code: 'NL', name: 'Нидерланды', flag: '🇳🇱', avgSalaryUsd: 5000, topEmployers: ['Booking', 'Adyen', 'ASML'], language: 'Английский повсеместно', easeForForeigners: 5, visaNote: 'Highly Skilled Migrant — спонсорство работодателя', popularity: 76 },
  { code: 'ES', name: 'Испания', flag: '🇪🇸', avgSalaryUsd: 3300, topEmployers: ['Glovo', 'Cabify', 'Telefónica'], language: 'Испанский важен, английский в IT', easeForForeigners: 3, visaNote: 'Digital Nomad Visa, Highly Qualified Professional', popularity: 75 },
  { code: 'GB', name: 'Великобритания', flag: '🇬🇧', avgSalaryUsd: 6500, topEmployers: ['Revolut', 'Monzo', 'DeepMind'], language: 'Английский', easeForForeigners: 3, visaNote: 'Skilled Worker Visa — спонсорство работодателя', popularity: 74 },
  { code: 'CA', name: 'Канада', flag: '🇨🇦', avgSalaryUsd: 5500, topEmployers: ['Shopify', 'RBC', 'Telus'], language: 'Английский / французский', easeForForeigners: 4, visaNote: 'Express Entry (баллы), Global Talent Stream', popularity: 73 },
  { code: 'AM', name: 'Армения', flag: '🇦🇲', avgSalaryUsd: 1600, topEmployers: ['PicsArt', 'Krisp', 'ServiceTitan'], language: 'Русский / английский', easeForForeigners: 5, visaNote: '180 дней без визы, простая регистрация ИП', popularity: 72 },
  { code: 'PT', name: 'Португалия', flag: '🇵🇹', avgSalaryUsd: 3200, topEmployers: ['Farfetch', 'OutSystems', 'Talkdesk'], language: 'Английский в IT, португальский желателен', easeForForeigners: 4, visaNote: 'D3 (квалифицированный труд), D7, Digital Nomad', popularity: 70 },
  { code: 'KZ', name: 'Казахстан', flag: '🇰🇿', avgSalaryUsd: 1500, topEmployers: ['Kaspi.kz', 'Halyk', 'Air Astana'], language: 'Русский / казахский', easeForForeigners: 5, visaNote: 'Безвиз для СНГ, простой выход на работу', popularity: 69 },
  { code: 'CY', name: 'Кипр', flag: '🇨🇾', avgSalaryUsd: 3500, topEmployers: ['Wargaming', 'JetBrains', 'Exness'], language: 'Английский', easeForForeigners: 4, visaNote: 'Work permit, релокационные пакеты IT-компаний', popularity: 68 },
  { code: 'ME', name: 'Черногория', flag: '🇲🇪', avgSalaryUsd: 1500, topEmployers: ['Domen', 'Coinis', 'локальный туризм'], language: 'Английский / сербский', easeForForeigners: 5, visaNote: 'ВНЖ по работе/фирме, лёгкий въезд', popularity: 64 },
  { code: 'TH', name: 'Таиланд', flag: '🇹🇭', avgSalaryUsd: 1800, topEmployers: ['Agoda', 'LINE MAN', 'Lazada'], language: 'Английский в туризме/IT', easeForForeigners: 3, visaNote: 'LTR / Smart Visa, Non-B work permit', popularity: 63 },
  { code: 'CZ', name: 'Чехия', flag: '🇨🇿', avgSalaryUsd: 3000, topEmployers: ['Avast', 'JetBrains', 'Productboard'], language: 'Английский в IT, чешский — плюс', easeForForeigners: 4, visaNote: 'Employee Card, Blue Card', popularity: 62 },
  { code: 'ID', name: 'Индонезия (Бали)', flag: '🇮🇩', avgSalaryUsd: 1500, topEmployers: ['Gojek', 'Tokopedia', 'Traveloka'], language: 'Английский в IT/туризме', easeForForeigners: 3, visaNote: 'KITAS, Second Home / Remote Worker Visa', popularity: 60 },
  { code: 'IL', name: 'Израиль', flag: '🇮🇱', avgSalaryUsd: 6000, topEmployers: ['Wix', 'Monday', 'Check Point'], language: 'Иврит / английский', easeForForeigners: 3, visaNote: 'Репатриация, work visa B-1', popularity: 58 },
  { code: 'FR', name: 'Франция', flag: '🇫🇷', avgSalaryUsd: 4200, topEmployers: ['Dassault', 'Doctolib', 'BlaBlaCar'], language: 'Французский важен, английский в IT', easeForForeigners: 3, visaNote: 'Passeport Talent, Carte Bleue', popularity: 56 },
  { code: 'IT', name: 'Италия', flag: '🇮🇹', avgSalaryUsd: 3200, topEmployers: ['Bending Spoons', 'Ferrero', 'Enel'], language: 'Итальянский важен, английский в IT', easeForForeigners: 3, visaNote: 'Nulla Osta, Blue Card, Digital Nomad', popularity: 54 },
  { code: 'AT', name: 'Австрия', flag: '🇦🇹', avgSalaryUsd: 4500, topEmployers: ['Bitpanda', 'Dynatrace', 'Red Bull'], language: 'Немецкий, английский в IT', easeForForeigners: 3, visaNote: 'Rot-Weiß-Rot Karte, Blue Card', popularity: 52 },
  { code: 'IE', name: 'Ирландия', flag: '🇮🇪', avgSalaryUsd: 5500, topEmployers: ['Google', 'Stripe', 'Intercom'], language: 'Английский', easeForForeigners: 4, visaNote: 'Critical Skills Employment Permit', popularity: 52 },
  { code: 'CH', name: 'Швейцария', flag: '🇨🇭', avgSalaryUsd: 9500, topEmployers: ['Google', 'Nestlé', 'UBS'], language: 'Немецкий / французский / английский', easeForForeigners: 2, visaNote: 'Квоты на work permit, сложно для non-EU', popularity: 51 },
  { code: 'SE', name: 'Швеция', flag: '🇸🇪', avgSalaryUsd: 4800, topEmployers: ['Spotify', 'Klarna', 'King'], language: 'Английский повсеместно', easeForForeigners: 4, visaNote: 'Work permit от работодателя', popularity: 50 },
  { code: 'SG', name: 'Сингапур', flag: '🇸🇬', avgSalaryUsd: 6500, topEmployers: ['Grab', 'Sea', 'Shopee'], language: 'Английский', easeForForeigners: 3, visaNote: 'Employment Pass, Tech.Pass', popularity: 50 },
  { code: 'AU', name: 'Австралия', flag: '🇦🇺', avgSalaryUsd: 6000, topEmployers: ['Atlassian', 'Canva', 'Telstra'], language: 'Английский', easeForForeigners: 3, visaNote: 'Skilled Independent (189), Employer Sponsored (482)', popularity: 49 },
  { code: 'EE', name: 'Эстония', flag: '🇪🇪', avgSalaryUsd: 3000, topEmployers: ['Wise', 'Bolt', 'Pipedrive'], language: 'Английский в IT', easeForForeigners: 4, visaNote: 'Digital Nomad Visa, work permit, e-Residency', popularity: 48 },
  { code: 'QA', name: 'Катар', flag: '🇶🇦', avgSalaryUsd: 4200, topEmployers: ['Qatar Airways', 'Ooredoo', 'QNB'], language: 'Английский', easeForForeigners: 4, visaNote: 'Work visa от работодателя', popularity: 47 },
  { code: 'KR', name: 'Южная Корея', flag: '🇰🇷', avgSalaryUsd: 4000, topEmployers: ['Samsung', 'Naver', 'Kakao'], language: 'Корейский, английский ограниченно', easeForForeigners: 2, visaNote: 'E-7 (квалифицированный труд), D-8', popularity: 46 },
  { code: 'LT', name: 'Литва', flag: '🇱🇹', avgSalaryUsd: 2800, topEmployers: ['Vinted', 'Nord Security', 'Hostinger'], language: 'Английский в IT', easeForForeigners: 4, visaNote: 'Work permit, Blue Card, стартап-виза', popularity: 44 },
  { code: 'VN', name: 'Вьетнам', flag: '🇻🇳', avgSalaryUsd: 1500, topEmployers: ['VNG', 'Tiki', 'FPT'], language: 'Английский в IT/туризме', easeForForeigners: 3, visaNote: 'Work permit + TRC', popularity: 42 },
  { code: 'SA', name: 'Саудовская Аравия', flag: '🇸🇦', avgSalaryUsd: 4500, topEmployers: ['Aramco', 'STC', 'NEOM'], language: 'Английский в найме', easeForForeigners: 3, visaNote: 'Work visa (Iqama) от работодателя', popularity: 40 },
  { code: 'AZ', name: 'Азербайджан', flag: '🇦🇿', avgSalaryUsd: 1400, topEmployers: ['Kapital Bank', 'Azercell', 'PASHA'], language: 'Русский / азербайджанский', easeForForeigners: 4, visaNote: 'Простой въезд для СНГ, work permit', popularity: 36 },
];

export function findCountry(code: string): Country | undefined {
  return COUNTRIES.find((c) => c.code.toLowerCase() === code.toLowerCase());
}
