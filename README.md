# Jobio

Мобильное приложение для международной релокации с ИИ-помощником в ядре.
iOS + Android. Подробности — в [docs/ReloMate_PRD_v1.0.docx](docs/ReloMate_PRD_v1.0.docx).

## Структура монорепозитория

```
jobio/
├── app/        — мобильное приложение (React Native + Expo)
├── backend/    — API (Node.js + Fastify + Prisma + PostgreSQL)
└── docs/       — PRD, ERD, прочая документация
```

## Стек

**Backend:** Node.js 20+ · Fastify · TypeScript · Prisma · PostgreSQL 16 · Redis · Claude API
**App:** React Native (Expo) · React Navigation · Zustand · React Query · NativeWind

## Быстрый старт (backend)

```bash
cd backend
cp .env.example .env      # заполнить переменные
npm install
npm run dev               # http://localhost:3000/health
```

## Статус

Фаза 0 (MVP) — в работе. См. роадмап в [docs/ReloMate_PRD_v1.0.docx](docs/ReloMate_PRD_v1.0.docx).
