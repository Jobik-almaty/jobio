-- Прогресс по этапам пути трудоустройства (путь клиента, lib/journey.ts).
-- В базе только отметки пользователя: сами этапы живут в коде, чтобы правка текста
-- не требовала миграции. Уникальность (пользователь, страна, этап) обязательна —
-- без неё повторный PATCH создавал бы вторую строку и статус этапа становился
-- неопределённым.

-- CreateTable
CREATE TABLE "JourneyProgress" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "status" "TaskStatus" NOT NULL DEFAULT 'TODO',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JourneyProgress_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "JourneyProgress_userId_idx" ON "JourneyProgress"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "JourneyProgress_userId_country_stage_key" ON "JourneyProgress"("userId", "country", "stage");

-- AddForeignKey
ALTER TABLE "JourneyProgress" ADD CONSTRAINT "JourneyProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
