-- Согласия на обработку персональных данных (закон РК «О персональных данных и их
-- защите» № 94-V). Регистрация без явного согласия становится невозможной, поэтому
-- сам факт согласия нужно хранить с доказательствами: версия документа, на которую
-- человек согласился, плюс ip и user-agent — при споре надо показать, КТО и НА ЧТО
-- согласился.
-- Отзыв согласия помечается revokedAt, а не удалением строки: отзыв — самостоятельный
-- юридический факт, и историю согласий терять нельзя.

-- CreateEnum
CREATE TYPE "ConsentKind" AS ENUM ('PERSONAL_DATA', 'CROSS_BORDER');

-- CreateTable
CREATE TABLE "Consent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "ConsentKind" NOT NULL,
    "documentVersion" TEXT NOT NULL,
    "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    "ip" TEXT,
    "userAgent" TEXT,

    CONSTRAINT "Consent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Consent_userId_idx" ON "Consent"("userId");

-- AddForeignKey
ALTER TABLE "Consent" ADD CONSTRAINT "Consent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
