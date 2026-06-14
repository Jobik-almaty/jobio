import Anthropic from '@anthropic-ai/sdk';
import { config } from '../config.js';

export type ChatTurn = { role: 'user' | 'assistant'; content: string };
export type CompletionResult = { text: string; outputTokens: number };

let client: Anthropic | null = null;
function getClient(): Anthropic {
  if (!client) client = new Anthropic({ apiKey: config.anthropicApiKey });
  return client;
}

// Стримит ответ Claude, отдавая дельты через onText. Возвращает полный текст и usage.
// AI_FAKE=1 → офлайн-стаб без обращения к API (для тестов и локальной разработки без ключа).
export async function streamCompletion(params: {
  model: string;
  system: string;
  messages: ChatTurn[];
  onText: (delta: string) => void;
}): Promise<CompletionResult> {
  if (process.env.AI_FAKE === '1' || !config.anthropicApiKey) {
    const last = params.messages.at(-1)?.content ?? '';
    const reply = `[Jobio AI · ${params.model}] Ответ-заглушка на: "${last}". Укажите ANTHROPIC_API_KEY для реальных ответов.`;
    for (const ch of reply) params.onText(ch);
    return { text: reply, outputTokens: reply.length };
  }

  const stream = getClient().messages.stream({
    model: params.model,
    max_tokens: 4096,
    system: [{ type: 'text', text: params.system, cache_control: { type: 'ephemeral' } }],
    messages: params.messages.map((m) => ({ role: m.role, content: m.content })),
  });

  let text = '';
  stream.on('text', (delta) => {
    text += delta;
    params.onText(delta);
  });

  const final = await stream.finalMessage();
  return { text, outputTokens: final.usage.output_tokens };
}
