// Отправка транзакционных писем через Resend (https://resend.com, HTTP API без SDK).
// Без RESEND_API_KEY письма не уходят: код пишется в лог (dev) и в devOutbox (тесты).
import { config, isProd } from '../config.js';

/** Последнее письмо на адрес (только без реального ключа) — для тестов и dev. */
export const devOutbox = new Map<string, string>();

export async function sendPasswordResetEmail(to: string, code: string): Promise<void> {
  if (!config.resendApiKey) {
    // В проде это не «тихий dev-режим», а сломанное восстановление пароля: письмо
    // не уйдёт никогда. Падаем, чтобы роут ответил честной ошибкой, и НЕ пишем код
    // в лог — пара «email + действующий код» в логах равносильна отданному аккаунту.
    if (isProd) throw new Error('RESEND_API_KEY не задан — отправка писем недоступна');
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
