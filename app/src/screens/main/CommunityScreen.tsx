import { useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, ErrorText, Field, Screen, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { getFeed, createPost, getChannels, getChannelCategories, createChannel, joinChannel, leaveChannel } from '../../api/account';
import { humanError } from '../../lib/errors';
import type { CommunityStackParamList } from '../../navigation/types';
import { colors, font, radius, spacing } from '../../theme';

type Props = NativeStackScreenProps<CommunityStackParamList, 'CommunityHome'>;
type Tab = 'channels' | 'stories';

export function CommunityScreen({ navigation }: Props) {
  const token = useAuth((s) => s.accessToken)!;
  const [tab, setTab] = useState<Tab>('channels');

  return (
    <Screen>
      <Title>Сообщество</Title>
      <View style={s.segment}>
        <Seg label="Каналы" active={tab === 'channels'} onPress={() => setTab('channels')} />
        <Seg label="Истории" active={tab === 'stories'} onPress={() => setTab('stories')} />
      </View>
      {tab === 'channels' ? <Channels token={token} navigation={navigation} /> : <Stories token={token} />}
    </Screen>
  );
}

// ── Каналы ──────────────────────────────────────────────────
function Channels({ token, navigation }: { token: string; navigation: Props['navigation'] }) {
  const qc = useQueryClient();
  const cats = useQuery({ queryKey: ['channelCategories'], queryFn: () => getChannelCategories() });
  const [filter, setFilter] = useState<string | null>(null); // null = все
  const channels = useQuery({ queryKey: ['channels', filter], queryFn: () => getChannels(token, filter ?? undefined) });
  const [composing, setComposing] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [country, setCountry] = useState('');
  const [topic, setTopic] = useState<string>('general');
  const [error, setError] = useState('');

  const catLabel = (id: string | null) => cats.data?.categories.find((c) => c.id === id)?.label;

  async function create() {
    setError('');
    try {
      await createChannel(token, { name, description: desc || undefined, country: country || undefined, topic });
      setName(''); setDesc(''); setCountry(''); setTopic('general'); setComposing(false);
      qc.invalidateQueries({ queryKey: ['channels'] });
    } catch (e) {
      setError(humanError(e));
    }
  }
  async function toggleJoin(id: string, joined: boolean) {
    try {
      if (joined) await leaveChannel(token, id);
      else await joinChannel(token, id);
      qc.invalidateQueries({ queryKey: ['channels'] });
    } catch (e) {
      setError(humanError(e));
    }
  }

  return (
    <View style={{ flex: 1, gap: spacing.sm }}>
      {/* Градации (категории) каналов */}
      <View style={s.tabsBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabsContent}>
          <Chip label="Все" active={filter === null} onPress={() => setFilter(null)} />
          {(cats.data?.categories ?? []).map((c) => (
            <Chip key={c.id} label={c.label} active={filter === c.id} onPress={() => setFilter(c.id)} />
          ))}
        </ScrollView>
      </View>

      <Button label={composing ? 'Отмена' : '+ Создать канал'} variant="ghost" onPress={() => setComposing((v) => !v)} />
      {composing && (
        <View style={{ gap: 8 }}>
          <Field placeholder="Название канала" value={name} onChangeText={setName} />
          <Field placeholder="О чём канал (необязательно)" value={desc} onChangeText={setDesc} />
          <Field placeholder="Страна (необязательно)" value={country} onChangeText={setCountry} />
          <Text style={s.pickLabel}>Категория</Text>
          <View style={s.chipsWrap}>
            {(cats.data?.categories ?? []).map((c) => (
              <Chip key={c.id} label={c.label} active={topic === c.id} onPress={() => setTopic(c.id)} />
            ))}
          </View>
          <ErrorText>{error}</ErrorText>
          <Button label="Создать" onPress={create} disabled={name.trim().length < 2} />
        </View>
      )}
      {channels.isLoading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
      ) : (
        <FlatList
          data={channels.data?.channels ?? []}
          style={{ flex: 1 }}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ gap: spacing.sm, paddingTop: spacing.sm, paddingBottom: 24 }}
          renderItem={({ item }) => (
            <Card onPress={() => navigation.navigate('Channel', { id: item.id, name: item.name, joined: item.joined })}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: colors.text, fontSize: font.h3, fontWeight: '600', flex: 1 }}># {item.name}</Text>
                <TouchableOpacity onPress={() => toggleJoin(item.id, item.joined)} style={[s.joinBtn, item.joined && s.joinedBtn]}>
                  <Text style={[s.joinText, item.joined && s.joinedText]}>{item.joined ? '✓ В канале' : 'Вступить'}</Text>
                </TouchableOpacity>
              </View>
              {item.description ? <Text style={{ color: colors.textMuted, fontSize: font.small }}>{item.description}</Text> : null}
              <Text style={{ color: colors.textMuted, fontSize: font.small }}>
                {catLabel(item.topic) ? `${catLabel(item.topic)} · ` : ''}{item.country ? `${item.country} · ` : ''}👥 {item.members} · 💬 {item.messages}
              </Text>
            </Card>
          )}
          ListEmptyComponent={<Text style={s.empty}>{filter ? 'В этой категории каналов нет. Создай первый!' : 'Каналов пока нет. Создай первый!'}</Text>}
        />
      )}
    </View>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.85} style={[s.chip, active && s.chipActive]}>
      <Text style={[s.chipText, active && s.chipTextActive]} numberOfLines={1}>{label}</Text>
    </TouchableOpacity>
  );
}

// ── Истории (прежняя лента) ─────────────────────────────────
function Stories({ token }: { token: string }) {
  const qc = useQueryClient();
  const feed = useQuery({ queryKey: ['feed'], queryFn: () => getFeed(token) });
  const [composing, setComposing] = useState(false);
  const [country, setCountry] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState('');

  async function submit() {
    setError('');
    try {
      await createPost(token, { country, title, body });
      setCountry(''); setTitle(''); setBody(''); setComposing(false);
      qc.invalidateQueries({ queryKey: ['feed'] });
    } catch (e) {
      setError(humanError(e));
    }
  }

  return (
    <View style={{ flex: 1, gap: spacing.sm }}>
      <Button label={composing ? 'Отмена' : '+ История'} variant="ghost" onPress={() => setComposing((v) => !v)} />
      {composing && (
        <View style={{ gap: 8 }}>
          <Field placeholder="Страна (например, Германия)" value={country} onChangeText={setCountry} />
          <Field placeholder="Заголовок" value={title} onChangeText={setTitle} />
          <Field placeholder="Твоя история переезда…" value={body} onChangeText={setBody} multiline />
          <ErrorText>{error}</ErrorText>
          <Button label="Опубликовать" onPress={submit} disabled={!country || !title || !body} />
        </View>
      )}
      {feed.isLoading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
      ) : (
        <FlatList
          data={feed.data?.posts ?? []}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{ gap: spacing.sm, paddingTop: spacing.sm, paddingBottom: 24 }}
          renderItem={({ item }) => (
            <Card>
              <Text style={{ color: colors.text, fontSize: font.h3, fontWeight: '600' }}>{item.title}</Text>
              <Text style={{ color: colors.accent, fontSize: font.small }}>
                {item.country}{item.city ? `, ${item.city}` : ''} · {item.user?.profile?.firstName ?? 'Аноним'}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: font.body, lineHeight: 21 }}>{item.body}</Text>
            </Card>
          )}
          ListEmptyComponent={<Text style={s.empty}>Пока историй нет. Будь первым!</Text>}
        />
      )}
    </View>
  );
}

function Seg({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={[s.seg, active && s.segActive]} onPress={onPress} activeOpacity={0.85}>
      <Text style={[s.segText, active && s.segTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  segment: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.md, padding: 4, gap: 4 },
  seg: { flex: 1, paddingVertical: spacing.sm, borderRadius: radius.sm, alignItems: 'center' },
  segActive: { backgroundColor: colors.primary },
  segText: { color: colors.textMuted, fontSize: font.body, fontWeight: '600' },
  segTextActive: { color: '#fff' },
  tabsBar: { height: 40, flexGrow: 0, flexShrink: 0 },
  tabsContent: { gap: 8, alignItems: 'center', paddingRight: spacing.md },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pickLabel: { color: colors.textMuted, fontSize: font.small },
  chip: { height: 34, justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: radius.full, backgroundColor: colors.surfaceAlt, borderColor: colors.border, borderWidth: 1 },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.text, fontSize: font.small },
  chipTextActive: { color: '#fff', fontWeight: '600' },
  joinBtn: { borderColor: colors.primary, borderWidth: 1, borderRadius: radius.full, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  joinedBtn: { borderColor: colors.accent },
  joinText: { color: colors.primary, fontSize: font.small, fontWeight: '600' },
  joinedText: { color: colors.accent },
  empty: { color: colors.textMuted, textAlign: 'center', marginTop: 24 },
});
