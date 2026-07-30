import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, KeyboardAvoidingView, Platform, Text, TextInput, TouchableOpacity, View, StyleSheet } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../store/auth';
import { getChannelMessages, getChannelMessageImage, postChannelMessage, joinChannel, reportMessage, type ChannelMessage } from '../../api/account';
import { ApiError } from '../../api/client';
import { humanError } from '../../lib/errors';
import type { CommunityStackParamList } from '../../navigation/types';
import { colors, font, radius, spacing } from '../../theme';

type Props = NativeStackScreenProps<CommunityStackParamList, 'Channel'>;

export function ChannelScreen({ route, navigation }: Props) {
  const token = useAuth((s) => s.accessToken)!;
  const qc = useQueryClient();
  const { id, name, joined } = route.params;
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [member, setMember] = useState(joined ?? false);
  const [joining, setJoining] = useState(false);
  const [sendError, setSendError] = useState('');
  const listRef = useRef<FlatList>(null);

  useLayoutEffect(() => { navigation.setOptions({ headerTitle: `# ${name}` }); }, [navigation, name]);

  // Лёгкий «реалтайм» — опрос сообщений раз в 5 секунд.
  const messages = useQuery({
    queryKey: ['channelMessages', id],
    queryFn: () => getChannelMessages(token, id),
    refetchInterval: 5000,
  });

  useEffect(() => {
    if (messages.data?.messages.length) requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
  }, [messages.data?.messages.length]);

  async function join() {
    if (joining) return;
    setJoining(true);
    setSendError('');
    try {
      await joinChannel(token, id);
      setMember(true);
      qc.invalidateQueries({ queryKey: ['channels'] });
      qc.invalidateQueries({ queryKey: ['channelMessages', id] });
    } catch (e) {
      setSendError(humanError(e));
    } finally {
      setJoining(false);
    }
  }

  async function send() {
    const body = input.trim();
    if (!body || sending) return;
    setInput('');
    setSending(true);
    setSendError('');
    try {
      await postChannelMessage(token, id, body);
      qc.invalidateQueries({ queryKey: ['channelMessages', id] });
    } catch (e) {
      setInput(body); // вернуть текст, если не отправилось
      // «Не в канале» — это ровно 403 NotMember. Раньше членство сбрасывалось на любой
      // ошибке, и обрыв связи или слишком длинное сообщение подменяли поле ввода
      // кнопкой «Вступить», хотя пользователь из канала никуда не выходил.
      if (e instanceof ApiError && e.status === 403) {
        setMember(false);
        setSendError('Вы больше не участник канала. Вступите заново, чтобы писать.');
      } else {
        setSendError(humanError(e));
      }
    } finally {
      setSending(false);
    }
  }

  // Фото: выбор из галереи, сжатие и отправка как data-URI.
  async function sendPhoto() {
    if (sending) return;
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.4,
      base64: true,
    });
    const asset = res.assets?.[0];
    if (res.canceled || !asset?.base64) return;
    setSending(true);
    try {
      await postChannelMessage(token, id, input.trim(), `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}`);
      setInput('');
      qc.invalidateQueries({ queryKey: ['channelMessages', id] });
    } catch {
      Alert.alert('Не отправилось', 'Фото слишком большое или нет связи. Попробуйте ещё раз.');
    } finally {
      setSending(false);
    }
  }

  // Долгое нажатие на чужое сообщение — жалоба на запрещённый контент.
  function onLongPress(m: ChannelMessage) {
    if (m.mine) return;
    Alert.alert('Пожаловаться?', `Сообщение от ${m.author} будет отправлено на модерацию.`, [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Пожаловаться',
        style: 'destructive',
        onPress: async () => {
          try {
            const r = await reportMessage(token, m.id, 'Запрещённый контент');
            Alert.alert('Спасибо', r.hidden ? 'Сообщение скрыто.' : 'Жалоба принята. Мы разберёмся.');
            qc.invalidateQueries({ queryKey: ['channelMessages', id] });
          } catch {
            Alert.alert('Не получилось', 'Попробуйте позже.');
          }
        },
      },
    ]);
  }

  return (
    <View style={s.screen}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {messages.isLoading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
        ) : (
          <FlatList
            ref={listRef}
            data={messages.data?.messages ?? []}
            keyExtractor={(m) => m.id}
            contentContainerStyle={{ padding: spacing.md, gap: spacing.sm }}
            renderItem={({ item }) => (
              <TouchableOpacity activeOpacity={0.85} onLongPress={() => onLongPress(item)} style={[s.bubble, item.mine ? s.mine : s.theirs]}>
                {!item.mine && <Text style={s.author}>{item.author}</Text>}
                {item.hasImage ? <MessageImage token={token} messageId={item.id} /> : null}
                {item.body ? <Text style={s.body}>{item.body}</Text> : null}
              </TouchableOpacity>
            )}
            ListEmptyComponent={<Text style={s.empty}>Сообщений пока нет. Начни разговор!</Text>}
          />
        )}
        {sendError ? <Text style={s.error}>{sendError}</Text> : null}
        {member ? (
          <View style={s.inputBar}>
            <TouchableOpacity style={s.photoBtn} onPress={sendPhoto} disabled={sending}>
              <Text style={{ fontSize: 20 }}>📷</Text>
            </TouchableOpacity>
            <TextInput
              style={s.input}
              placeholder="Сообщение…"
              placeholderTextColor={colors.textMuted}
              value={input}
              onChangeText={setInput}
              editable={!sending}
              onSubmitEditing={send}
              returnKeyType="send"
            />
            <TouchableOpacity style={[s.sendBtn, (sending || !input.trim()) && { opacity: 0.4 }]} onPress={send} disabled={sending || !input.trim()}>
              <Text style={s.sendText}>↑</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={s.joinBar}>
            <Text style={s.joinHint}>Вступите в канал, чтобы писать сообщения</Text>
            <TouchableOpacity style={[s.joinBtn, joining && { opacity: 0.5 }]} onPress={join} disabled={joining}>
              <Text style={s.joinText}>{joining ? 'Вступаем…' : 'Вступить в канал'}</Text>
            </TouchableOpacity>
          </View>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

// Список сообщений приходит без картинок (это были мегабайты base64 на каждый опрос
// раз в 5 секунд) — содержимое тянем по одному и держим в кэше, не обновляя.
function MessageImage({ token, messageId }: { token: string; messageId: string }) {
  const image = useQuery({
    queryKey: ['channelMessageImage', messageId],
    queryFn: () => getChannelMessageImage(token, messageId),
    staleTime: Infinity,
  });
  if (!image.data) {
    return (
      <View style={[s.photo, s.photoLoading]}>
        {image.isError ? <Text style={s.photoFailed}>Картинка не загрузилась</Text> : <ActivityIndicator color={colors.primary} />}
      </View>
    );
  }
  return <Image source={{ uri: image.data.imageData }} style={s.photo} resizeMode="cover" />;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  bubble: { maxWidth: '85%', borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.primary },
  theirs: { alignSelf: 'flex-start', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
  author: { color: colors.accent, fontSize: font.small, fontWeight: '600', marginBottom: 2 },
  body: { color: colors.text, fontSize: font.body, lineHeight: 21 },
  photo: { width: 220, height: 220, borderRadius: radius.md, marginVertical: 4 },
  photoLoading: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
  photoFailed: { color: colors.textMuted, fontSize: font.small },
  photoBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  empty: { color: colors.textMuted, textAlign: 'center', marginTop: 24 },
  error: { color: colors.danger, fontSize: font.small, textAlign: 'center', paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  inputBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderTopColor: colors.border, borderTopWidth: 1, backgroundColor: colors.bg },
  input: { flex: 1, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.full, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, color: colors.text, fontSize: font.body },
  sendBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  sendText: { color: '#fff', fontSize: 20, fontWeight: '700' },
  joinBar: { gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.md, borderTopColor: colors.border, borderTopWidth: 1, backgroundColor: colors.bg },
  joinHint: { color: colors.textMuted, fontSize: font.small, textAlign: 'center' },
  joinBtn: { backgroundColor: colors.primary, borderRadius: radius.md, paddingVertical: spacing.md, alignItems: 'center' },
  joinText: { color: '#fff', fontSize: font.body, fontWeight: '600' },
});
