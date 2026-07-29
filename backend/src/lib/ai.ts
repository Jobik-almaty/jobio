import Anthropic from '@anthropic-ai/sdk';
import { config, isProd } from '../config.js';

export type ChatTurn = { role: 'user' | 'assistant'; content: string };
export type CompletionResult = {
  text: string;
  inputTokens: number;
  outputTokens: number;
  truncated: boolean; // ответ упёрся в max_tokens и оборван на полуслове
};

// Потолок ответа. Чат укладывается в 2048 токенов, CV длиннее — просит больше явно.
const DEFAULT_MAX_TOKENS = 2048;
// Без таймаута запрос висел бы до победного; ретраи — на 429 и 5xx.
const REQUEST_TIMEOUT_MS = 120_000;

let client: Anthropic | null = null;
function getClient(): Anthropic {
  if (!client) {
    client = new Anthropic({ apiKey: config.anthropicApiKey, timeout: REQUEST_TIMEOUT_MS, maxRetries: 2 });
  }
  return client;
}

// Работает ли слой ИИ на заглушке вместо реальной модели.
export function isAiStubbed(): boolean {
  return process.env.AI_FAKE === '1' || !config.anthropicApiKey;
}

export class AiUnavailableError extends Error {
  constructor() {
    super('ИИ временно недоступен');
  }
}

// Стримит ответ Claude, отдавая дельты через onText. Возвращает полный текст и usage.
// AI_FAKE=1 → офлайн-стаб без обращения к API (для тестов и локальной разработки без ключа).
export async function streamCompletion(params: {
  model: string;
  system: string;
  messages: ChatTurn[];
  onText: (delta: string) => void;
  signal?: AbortSignal;
  maxTokens?: number;
}): Promise<CompletionResult> {
  if (isAiStubbed()) {
    // В проде заглушка недопустима: пользователь платит кредиты за осмысленный ответ.
    if (isProd) throw new AiUnavailableError();
    const last = params.messages.at(-1)?.content ?? '';
    const reply = `[Jobio AI · ${params.model}] Ответ-заглушка на: "${last}". Укажите ANTHROPIC_API_KEY для реальных ответов.`;
    for (const ch of reply) params.onText(ch);
    return { text: reply, inputTokens: 0, outputTokens: reply.length, truncated: false };
  }

  const stream = getClient().messages.stream(
    {
      model: params.model,
      max_tokens: params.maxTokens ?? DEFAULT_MAX_TOKENS,
      // Без cache_control: системный промпт (правила + профиль + вакансии) короче
      // минимального кэшируемого префикса модели, а его хвост меняется на каждом запросе.
      system: params.system,
      messages: params.messages.map((m) => ({ role: m.role, content: m.content })),
    },
    { signal: params.signal },
  );

  let text = '';
  stream.on('text', (delta) => {
    text += delta;
    params.onText(delta);
  });

  const final = await stream.finalMessage();
  return {
    text,
    inputTokens: final.usage.input_tokens,
    outputTokens: final.usage.output_tokens,
    truncated: final.stop_reason === 'max_tokens',
  };
}
