import type { PrismaClient } from '@prisma/client';

// Пакеты доступа по стране. Цена фиксированная за период; oldPriceUsd —
// зачёркнутая «спец-цена» для отображения выгоды. credits — сколько кредитов
// ИИ начисляется при покупке (питает чат/CV под капотом).
export type PackagePlan = {
  months: number;
  priceUsd: number;
  oldPriceUsd: number | null;
  credits: number;
  label: string;
};

export const PACKAGE_PLANS: PackagePlan[] = [
  { months: 1, priceUsd: 40, oldPriceUsd: null, credits: 500, label: '1 месяц' },
  { months: 3, priceUsd: 90, oldPriceUsd: 120, credits: 1500, label: '3 месяца' },
  { months: 6, priceUsd: 160, oldPriceUsd: 240, credits: 3000, label: '6 месяцев' },
];

const DAY_MS = 24 * 60 * 60 * 1000;

export function planByMonths(months: number): PackagePlan | undefined {
  return PACKAGE_PLANS.find((p) => p.months === months);
}

// Есть ли у пользователя активный (не истёкший) пакет по стране.
export async function hasActivePackage(prisma: PrismaClient, userId: string, country: string): Promise<boolean> {
  const now = new Date();
  const found = await prisma.countryPackage.findFirst({
    where: { userId, country: country.toUpperCase(), expiresAt: { gt: now } },
  });
  return found !== null;
}

// Активные пакеты пользователя.
export function activePackages(prisma: PrismaClient, userId: string) {
  return prisma.countryPackage.findMany({
    where: { userId, expiresAt: { gt: new Date() } },
    orderBy: { expiresAt: 'desc' },
  });
}

export function expiryFromNow(months: number): Date {
  return new Date(Date.now() + months * 30 * DAY_MS);
}

// Срок нового пакета: продлеваем от действующего, если он ещё не истёк, иначе от «сейчас».
// Без этого повторная покупка до окончания срока просто сжигала бы оплаченные дни.
export async function expiryForPurchase(
  prisma: PrismaClient,
  userId: string,
  country: string,
  months: number,
): Promise<Date> {
  const active = await prisma.countryPackage.findFirst({
    where: { userId, country: country.toUpperCase(), expiresAt: { gt: new Date() } },
    orderBy: { expiresAt: 'desc' },
  });
  const base = active ? active.expiresAt.getTime() : Date.now();
  return new Date(base + months * 30 * DAY_MS);
}
