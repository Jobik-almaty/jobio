import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../store/auth';
import {
  getCredits,
  getThreadMessages,
  getThreads,
  streamMessage,
  type RequestKind,
  type Tier,
} from '../../api/chat';
import { RichText } from '../../lib/RichText';
import { colors, font, radius, spacing } from '../../theme';

type Msg = { id: string; role: 'user' | 'assistant'; content: string; streaming?: boolean };

const QUICK: { label: string; kind: RequestKind }[] = [
  { label: 'Подобрать вакансии для меня', kind: 'simple' },
  { label: 'Какие документы мне нужны?', kind: 'simple' },
  { label: 'Сравни страны для моей профессии', kind: 'compare' },
  { label: 'Составь план переезда', kind: 'plan' },
];

export function ChatScreen() {
  const token = useAuth((s) => s.accessToken);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [credits, setCredits] = useState<number | null>(null);
  const [tier, setTier] = useState<Tier | null>(null);
  const threadId = useRef<string | undefined>(undefined);
  const scroller = useRef<ScrollView>(null);
  const cancelStream = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (token) getCredits(token).then((c) => { setCredits(c.credits); setTier(c.tier); }).catch(() => {});
  }, [token]);

  // Подхватываем последний разговор: без этого каждый запуск начинал новый тред,
  // и переписка с Джобиком выглядела пропавшей.
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    (async () => {
      try {
        const { threads } = await getThreads(token);
        const last = threads[0];
        if (!last || cancelled) return;
        const { messages: stored } = await getThreadMessages(token, last.id);
        if (cancelled) return;
        threadId.current = last.id;
        setMessages(
          stored.map((m) => ({
            id: m.id,
            role: m.role === 'USER' ? 'user' : 'assistant',
            content: m.content,
          })),
        );
        scrollDown();
      } catch {
        /* нет истории или сеть — начинаем с чистого экрана */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  // Уход с экрана прерывает генерацию: сервер перестаёт тратить токены на ответ,
  // который уже некому показать.
  useEffect(() => () => cancelStream.current?.(), []);

  function scrollDown() {
    requestAnimationFrame(() => scroller.current?.scrollToEnd({ animated: true }));
  }

  function send(content: string, kind: RequestKind) {
    if (!token || sending || !content.trim()) return;
    setInput('');
    setSending(true);

    const userMsg: Msg = { id: `u${Date.now()}`, role: 'user', content };
    const botId = `a${Date.now()}`;
    setMessages((m) => [...m, userMsg, { id: botId, role: 'assistant', content: '', streaming: true }]);
    scrollDown();

    cancelStream.current = streamMessage(
      token,
      { content, kind, threadId: threadId.current },
      {
        onMeta: (e) => { threadId.current = e.threadId; },
        onDelta: (text) => {
          setMessages((m) => m.map((x) => (x.id === botId ? { ...x, content: x.content + text } : x)));
          scrollDown();
        },
        onDone: (e) => {
          setMessages((m) => m.map((x) => (x.id === botId ? { ...x, streaming: false } : x)));
          setCredits(e.creditsRemaining);
          setSending(false);
          scrollDown();
        },
        onError: (msg) => {
          setMessages((m) => m.map((x) => (x.id === botId ? { ...x, content: `⚠️ ${msg}`, streaming: false } : x)));
          setSending(false);
        },
      },
    );
  }

  const empty = messages.length === 0;

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <View style={s.header}>
        <Text style={s.title}>Джобик</Text>
        {credits !== null && (
          <View style={s.badge}>
            <Text style={s.badgeText}>{tier} · {credits} кр.</Text>
          </View>
        )}
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scroller} style={{ flex: 1 }} contentContainerStyle={s.list} keyboardShouldPersistTaps="handled">
          {empty ? (
            <View style={{ gap: spacing.sm }}>
              <Text style={s.hint}>Привет, я Джобик — твой специалист по трудоустройству и переезду. Я знаю твой профиль и помогу с работой, жильём, визами. С чего начнём?</Text>
              {QUICK.map((q) => (
                <TouchableOpacity key={q.label} style={s.quick} onPress={() => send(q.label, q.kind)} activeOpacity={0.85}>
                  <Text style={s.quickText}>{q.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : (
            messages.map((m) => (
              <View key={m.id} style={[s.bubble, m.role === 'user' ? s.bubbleUser : s.bubbleBot]}>
                {m.role === 'assistant' ? (
                  m.content ? <RichText content={m.content} /> : <Text style={s.bubbleText}>{m.streaming ? '…' : ''}</Text>
                ) : (
                  <Text style={s.bubbleText}>{m.content}</Text>
                )}
              </View>
            ))
          )}
        </ScrollView>

        <View style={s.inputBar}>
          <TextInput
            style={s.input}
            placeholder="Спросите Джобика…"
            placeholderTextColor={colors.textMuted}
            value={input}
            onChangeText={setInput}
            editable={!sending}
            onSubmitEditing={() => send(input, 'simple')}
            returnKeyType="send"
          />
          <TouchableOpacity
            style={[s.sendBtn, (sending || !input.trim()) && s.sendBtnOff]}
            onPress={() => send(input, 'simple')}
            disabled={sending || !input.trim()}
          >
            <Text style={s.sendText}>↑</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  title: { color: colors.text, fontSize: font.h2, fontWeight: '700' },
  badge: { backgroundColor: colors.surfaceAlt, borderRadius: radius.full, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  badgeText: { color: colors.accent, fontSize: font.small, fontWeight: '600' },
  list: { padding: spacing.lg, paddingBottom: spacing.xl, gap: spacing.sm, flexGrow: 1 },
  hint: { color: colors.textMuted, fontSize: font.body, lineHeight: 22, marginBottom: spacing.sm },
  quick: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: spacing.md },
  quickText: { color: colors.text, fontSize: font.body },
  bubble: { maxWidth: '85%', borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  bubbleUser: { alignSelf: 'flex-end', backgroundColor: colors.primary },
  bubbleBot: { alignSelf: 'flex-start', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
  bubbleText: { color: colors.text, fontSize: font.body, lineHeight: 21 },
  inputBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderTopColor: colors.border, borderTopWidth: 1, backgroundColor: colors.bg },
  input: { flex: 1, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.full, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, color: colors.text, fontSize: font.body },
  sendBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  sendBtnOff: { opacity: 0.4 },
  sendText: { color: '#fff', fontSize: 20, fontWeight: '700' },
});
