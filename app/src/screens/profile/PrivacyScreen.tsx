import { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, ErrorText, Row, Screen, Subtitle, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { getConsents, revokeConsent, deleteAccount, type ConsentKind } from '../../api/legal';
import { humanError } from '../../lib/errors';
import type { ProfileStackParamList } from '../../navigation/types';
import { colors, font, radius, spacing } from '../../theme';

type Props = NativeStackScreenProps<ProfileStackParamList, 'Privacy'>;

const KIND_LABEL: Record<ConsentKind, string> = {
  PERSONAL_DATA: 'Обработка персональных данных',
  CROSS_BORDER: 'Передача данных за границу (ИИ-ассистент)',
};

export function PrivacyScreen({ navigation }: Props) {
  const token = useAuth((s) => s.accessToken)!;
  const signOut = useAuth((s) => s.signOut);
  const qc = useQueryClient();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  // Удаление аккаунта необратимо, поэтому спрашиваем подтверждение состоянием, а не
  // Alert.alert: на react-native-web он молча не показывается, и кнопка выглядела бы
  // сломанной — а нажатие при этом удаляло бы аккаунт без вопроса.
  const [confirmDelete, setConfirmDelete] = useState(false);

  const consents = useQuery({ queryKey: ['consents'], queryFn: () => getConsents(token) });
  // Действующее согласие — то, что не отозвано. История отозванных остаётся на сервере.
  const active = (consents.data?.consents ?? []).filter((c) => c.revokedAt === null);

  async function revoke(kind: ConsentKind) {
    setBusy(true);
    setError('');
    setWarning('');
    try {
      const res = await revokeConsent(token, kind);
      setWarning(res.warning);
      await qc.invalidateQueries({ queryKey: ['consents'] });
    } catch (e) {
      setError(humanError(e));
    } finally {
      setBusy(false);
    }
  }

  async function removeAccount() {
    setBusy(true);
    setError('');
    try {
      await deleteAccount(token);
      // Токен после удаления мёртв: без выхода приложение осталось бы в сессии
      // несуществующего пользователя и сыпало ошибками на каждом экране.
      await signOut();
    } catch (e) {
      setError(humanError(e));
      setBusy(false);
    }
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xl }}>
        <Title>Данные и конфиденциальность</Title>
        <Subtitle>Что вы разрешили, документы и удаление аккаунта.</Subtitle>

        <ErrorText>{error}</ErrorText>
        {warning ? <Text style={s.warning}>{warning}</Text> : null}

        <Card>
          <Text style={s.cardTitle}>Ваши согласия</Text>
          {consents.isLoading ? (
            <ActivityIndicator color={colors.primary} />
          ) : consents.isError ? (
            <ErrorText>{humanError(consents.error)}</ErrorText>
          ) : active.length === 0 ? (
            <Text style={s.muted}>Действующих согласий нет.</Text>
          ) : (
            active.map((c) => (
              <View key={`${c.kind}-${c.acceptedAt}`} style={s.consent}>
                <Text style={s.consentName}>{KIND_LABEL[c.kind]}</Text>
                <Text style={s.muted}>
                  Редакция {c.documentVersion} · принято {new Date(c.acceptedAt).toLocaleDateString('ru-RU')}
                </Text>
                <TouchableOpacity
                  style={s.revokeBtn}
                  disabled={busy}
                  activeOpacity={0.85}
                  onPress={() => revoke(c.kind)}
                >
                  <Text style={s.revokeText}>{busy ? '…' : 'Отозвать согласие'}</Text>
                </TouchableOpacity>
              </View>
            ))
          )}
        </Card>

        <View style={{ gap: spacing.sm }}>
          <Row label="Политика конфиденциальности" onPress={() => navigation.navigate('Legal', { doc: 'privacy' })} />
          <Row label="Согласие на обработку данных" onPress={() => navigation.navigate('Legal', { doc: 'personalData' })} />
          <Row label="Согласие на передачу за границу" onPress={() => navigation.navigate('Legal', { doc: 'crossBorder' })} />
        </View>

        <Card>
          <Text style={s.cardTitle}>Удаление аккаунта</Text>
          <Text style={s.muted}>
            Удаляются профиль, документы, переписка с Джобиком, сохранённые вакансии и сообщения.
            Восстановить их будет нельзя.
          </Text>
          {confirmDelete ? (
            <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
              <Text style={s.confirmText}>Удалить аккаунт и все данные навсегда?</Text>
              <TouchableOpacity style={[s.btn, s.btnDanger]} disabled={busy} activeOpacity={0.85} onPress={removeAccount}>
                <Text style={s.btnDangerText}>{busy ? 'Удаляю…' : 'Да, удалить навсегда'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.btn} disabled={busy} activeOpacity={0.85} onPress={() => setConfirmDelete(false)}>
                <Text style={s.btnText}>Отмена</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              style={[s.btn, s.btnDanger, { marginTop: spacing.sm }]}
              activeOpacity={0.85}
              onPress={() => setConfirmDelete(true)}
            >
              <Text style={s.btnDangerText}>Удалить аккаунт</Text>
            </TouchableOpacity>
          )}
        </Card>
      </ScrollView>
    </Screen>
  );
}

const s = StyleSheet.create({
  cardTitle: { color: colors.text, fontSize: font.body, fontWeight: '600', marginBottom: spacing.xs },
  muted: { color: colors.textMuted, fontSize: font.small, lineHeight: 19 },
  warning: { color: colors.warning, fontSize: font.small, lineHeight: 19 },
  consent: { gap: 2, paddingVertical: spacing.xs },
  consentName: { color: colors.text, fontSize: font.small, fontWeight: '600' },
  revokeBtn: { alignSelf: 'flex-start', marginTop: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border },
  revokeText: { color: colors.textMuted, fontSize: font.small },
  confirmText: { color: colors.text, fontSize: font.small, fontWeight: '600' },
  btn: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, alignItems: 'center' },
  btnText: { color: colors.text, fontSize: font.small },
  btnDanger: { borderColor: colors.danger },
  btnDangerText: { color: colors.danger, fontSize: font.small, fontWeight: '600' },
});
