// Назначить роль пользователю (например, сделать ADMIN для панели управления).
// Запуск: npm run set-role -- email@example.com ADMIN
import { PrismaClient } from '@prisma/client';

try {
  process.loadEnvFile();
} catch {
  // .env нет — возьмём DATABASE_URL из переменных окружения
}

const [email, role] = process.argv.slice(2);
const VALID_ROLES = ['USER', 'EMPLOYER', 'ADMIN'];

if (!email || !role) {
  console.error('❌ Нужны email и роль. Пример: npm run set-role -- email@example.com ADMIN');
  process.exit(1);
}
if (!VALID_ROLES.includes(role)) {
  console.error(`❌ Неизвестная роль «${role}». Допустимые: ${VALID_ROLES.join(', ')}`);
  process.exit(1);
}

console.log(`🔎 Ищу пользователя ${email}…`);

const prisma = new PrismaClient();

try {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    console.error(`❌ Пользователь с email «${email}» не найден. Проверьте:`);
    console.error('   — опечатку в адресе');
    console.error('   — регистр букв (email хранится как есть)');
    console.error('   — что пользователь уже зарегистрирован в этой базе (DATABASE_URL из .env)');
    process.exit(1);
  }

  const updated = await prisma.user.update({ where: { id: user.id }, data: { role: role as 'USER' | 'EMPLOYER' | 'ADMIN' } });
  console.log(`✅ Готово: ${updated.email} теперь имеет роль ${updated.role} (было: ${user.role}).`);
} catch (e) {
  console.error('❌ Не удалось обновить роль:', e);
  process.exit(1);
} finally {
  await prisma.$disconnect();
}
