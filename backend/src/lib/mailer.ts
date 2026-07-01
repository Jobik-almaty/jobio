// Отправка транзакционных писем через Resend (https://resend.com, HTTP API без SDK).
// Без RESEND_API_KEY письма не уходят: код пишется в лог (dev) и в devOutbox (тесты).
import { config } from '../config.js';

/** Последнее письмо на адрес (только без реального ключа) — для тестов и dev. */
export const devOutbox = new Map<string, string>();

export async function sendPasswordResetEmail(to: string, code: string): Promise<void> {
  if (!config.resendApiKey) {
    devOutbox.set(to, code);
    console.log(`[mailer] RESEND_API_KEY не задан — код восстановления для ${to}: ${code}`);
    return;
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: config.mailFrom,
      to: [to],
      subject: `${code} — код восстановления пароля Jobio`,
      html: `<p>Ваш код восстановления пароля:</p><p style="font-size:28px;font-weight:bold;letter-spacing:4px">${code}</p><p>Код действует 15 минут. Если вы не запрашивали сброс — просто игнорируйте письмо.</p>`,
    }),
  });
  if (!res.ok) {
    throw new Error(`Resend: ${res.status} ${await res.text()}`);
  }
}
