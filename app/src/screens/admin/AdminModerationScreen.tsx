import { useState } from 'react';
import { ActivityIndicator, FlatList, Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ErrorText, Screen, Subtitle, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { getAdminReports, hideMessage, restoreMessage, deleteMessage, type AdminReport } from '../../api/admin';
import { humanError } from '../../lib/errors';
import { colors, font, radius, spacing } from '../../theme';

export function AdminModerationScreen() {
  const token = useAuth((s) => s.accessToken)!;
  const qc = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  // Подтверждение удаления: id сообщения, для которого показываем «Точно удалить?».
  // Инлайн-подтверждение вместо Alert.alert — тот на react-native-web молча ничего
  // не показывает, а панелью пользуются именно из браузера.
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const reports = useQuery({ queryKey: ['adminReports'], queryFn: () => getAdminReports(token) });

  async function act(id: string, fn: () => Promise<unknown>) {
    setBusyId(id);
    setError('');
    try {
      await fn();
      setConfirmId(null);
      // Без инвалидации список остался бы прежним, и было бы непонятно, сработала ли кнопка.
      await qc.invalidateQueries({ queryKey: ['adminReports'] });
      qc.invalidateQueries({ queryKey: ['adminStats'] });
    } catch (e) {
      setError(humanError(e));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Screen>
      <Title>Модерация</Title>
      <Subtitle>Сообщения, на которые пожаловались участники каналов.</Subtitle>
      <ErrorText>{error}</ErrorText>
      {reports.isError ? <ErrorText>{humanError(reports.error)}</ErrorText> : null}

      {reports.isLoading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.lg }} />
      ) : (
        <FlatList
          data={reports.data?.messages ?? []}
          style={{ flex: 1 }}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ gap: spacing.sm, paddingTop: spacing.sm, paddingBottom: spacing.lg }}
          renderItem={({ item }) => (
            <ReportCard
              item={item}
              busy={busyId === item.id}
              confirming={confirmId === item.id}
              onHide={() => act(item.id, () => hideMessage(token, item.id))}
              onRestore={() => act(item.id, () => restoreMessage(token, item.id))}
              onAskDelete={() => setConfirmId(item.id)}
              onCancelDelete={() => setConfirmId(null)}
              onConfirmDelete={() => act(item.id, () => deleteMessage(token, item.id))}
            />
          )}
          ListEmptyComponent={
            reports.isError ? null : <Text style={s.empty}>Жалоб нет — разбирать нечего.</Text>
          }
        />
      )}
    </Screen>
  );
}

function ReportCard({
  item,
  busy,
  confirming,
  onHide,
  onRestore,
  onAskDelete,
  onCancelDelete,
  onConfirmDelete,
}: {
  item: AdminReport;
  busy: boolean;
  confirming: boolean;
  onHide: () => void;
  onRestore: () => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}) {
  return (
    <View style={s.card}>
      <View style={s.headRow}>
        <Text style={s.channel} numberOfLines={1}># {item.channelName}</Text>
        <Text style={s.count}>жалоб: {item.reportsCount}</Text>
      </View>
      <Text style={s.author}>{item.authorEmail ?? 'автор без email'}</Text>
      {item.body ? <Text style={s.body}>{item.body}</Text> : null}
      <Text style={s.meta}>
        {item.hasImage ? 'с фото · ' : ''}
        {new Date(item.createdAt).toLocaleString('ru-RU')}
        {item.hidden ? ' · скрыто' : ''}
      </Text>
      {item.reasons.length > 0 ? <Text style={s.reasons}>Причины: {item.reasons.join(', ')}</Text> : null}

      {confirming ? (
        <View style={s.actions}>
          <Text style={s.confirmText}>Удалить навсегда?</Text>
          <TouchableOpacity style={[s.btn, s.btnDanger]} disabled={busy} onPress={onConfirmDelete} activeOpacity={0.85}>
            <Text style={s.btnDangerText}>{busy ? 'Удаляю…' : 'Да, удалить'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.btn} disabled={busy} onPress={onCancelDelete} activeOpacity={0.85}>
            <Text style={s.btnText}>Отмена</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={s.actions}>
          {item.hidden ? (
            <TouchableOpacity style={s.btn} disabled={busy} onPress={onRestore} activeOpacity={0.85}>
              <Text style={s.btnText}>{busy ? '…' : 'Восстановить'}</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={s.btn} disabled={busy} onPress={onHide} activeOpacity={0.85}>
              <Text style={s.btnText}>{busy ? '…' : 'Скрыть'}</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={[s.btn, s.btnDanger]} disabled={busy} onPress={onAskDelete} activeOpacity={0.85}>
            <Text style={s.btnDangerText}>Удалить</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: 4 },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  channel: { color: colors.text, fontSize: font.body, fontWeight: '600', flex: 1 },
  count: { color: colors.warning, fontSize: font.small, fontWeight: '600' },
  author: { color: colors.textMuted, fontSize: font.small },
  body: { color: colors.text, fontSize: font.small, lineHeight: 20, marginTop: 2 },
  meta: { color: colors.textMuted, fontSize: font.small },
  reasons: { color: colors.textMuted, fontSize: font.small, fontStyle: 'italic' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm, flexWrap: 'wrap' },
  confirmText: { color: colors.text, fontSize: font.small, flex: 1 },
  btn: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border },
  btnText: { color: colors.text, fontSize: font.small },
  btnDanger: { borderColor: colors.danger },
  btnDangerText: { color: colors.danger, fontSize: font.small, fontWeight: '600' },
  empty: { color: colors.textMuted, textAlign: 'center', marginTop: spacing.lg },
});
