// Живой пинг Claude API: один дешёвый запрос на Haiku.
// Проверяет, что ключ валиден и на балансе есть средства. Тратит доли цента.
// Запуск: npm run ai:ping
import Anthropic from '@anthropic-ai/sdk';

try {
  process.loadEnvFile();
} catch {
  // .env нет — возьмём ключ из переменных окружения
}

const key = process.env.ANTHROPIC_API_KEY;
if (!key) {
  console.error('❌ ANTHROPIC_API_KEY не задан. Вставь ключ в backend/.env и повтори.');
  process.exit(1);
}
console.log(`🔑 Ключ найден: ${key.slice(0, 8)}…${key.slice(-4)}`);

const client = new Anthropic({ apiKey: key });

try {
  const res = await client.messages.create({
    model: 'claude-haiku-4-5',
    max_tokens: 64,
    messages: [{ role: 'user', content: 'Ответь одним словом: работает?' }],
  });

  const text = res.content.find((b) => b.type === 'text');
  console.log(`✅ Ответ Claude: ${text && text.type === 'text' ? text.text.trim() : '(пусто)'}`);

  const { input_tokens, output_tokens } = res.usage;
  const costUsd = (input_tokens * 1 + output_tokens * 5) / 1_000_000; // Haiku: $1/$5 за 1M
  console.log(`📊 Токены: вход ${input_tokens}, выход ${output_tokens} · стоимость ≈ $${costUsd.toFixed(6)}`);
  console.log('🎉 Ключ и баланс работают — можно убирать стаб и включать живой ИИ.');
} catch (e) {
  if (e instanceof Anthropic.AuthenticationError) {
    console.error('❌ Ключ неверный или отозван. Проверь ANTHROPIC_API_KEY.');
  } else if (e instanceof Anthropic.APIError && /credit balance|too low/i.test(e.message)) {
    console.error('❌ На балансе недостаточно средств. Пополни баланс (минимум ~$5) на console.anthropic.com.');
  } else if (e instanceof Anthropic.APIError) {
    console.error(`❌ Ошибка API ${e.status}: ${e.message}`);
  } else {
    console.error('❌ Не удалось связаться с Claude:', e);
  }
  process.exit(1);
}
