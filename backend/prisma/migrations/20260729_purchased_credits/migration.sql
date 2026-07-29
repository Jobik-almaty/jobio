-- Купленные пакетами кредиты отделяются от месячной квоты тарифа.
-- До этой миграции сброс периода присваивал credits = квота тарифа и стирал оплаченные кредиты.
ALTER TABLE "Subscription" ADD COLUMN "purchasedCredits" INTEGER NOT NULL DEFAULT 0;
