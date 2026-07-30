import { ActivityIndicator, ScrollView, Text, View, StyleSheet } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import { Card, ErrorText, Screen, Subtitle, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { getAdminUserDetail } from '../../api/admin';
import { humanError } from '../../lib/errors';
import type { AdminStackParamList } from '../../navigation/types';
import { colors, font, spacing } from '../../theme';

type Props = NativeStackScreenProps<AdminStackParamList, 'AdminUserDetail'>;

const GOALS: Record<string, string> = {
  WORK: 'Работа',
  STUDY: 'Учёба',
  BUSINESS: 'Бизнес',
  PERSONAL: 'Личные причины',
  FAMILY_REUNION: 'Воссоединение с семьёй',
};

const date = (iso: string) => new Date(iso).toLocaleDateString('ru-RU');

export function AdminUserDetailScreen({ route }: Props) {
  const token = useAuth((s) => s.accessToken)!;
  const { id } = route.params;
  const detail = useQuery({ queryKey: ['adminUser', id], queryFn: () => getAdminUserDetail(token, id) });

  if (detail.isLoading) {
    return (
      <Screen>
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.lg }} />
      </Screen>
    );
  }
  if (detail.isError || !detail.data) {
    return (
      <Screen>
        <Title>Пользователь</Title>
        <ErrorText>{humanError(detail.error)}</ErrorText>
      </Screen>
    );
  }

  const { user, subscription, profile, packages, documentsCount, chatThreadsCount } = detail.data;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.lg }}>
        <Title>{user.email ?? 'без email'}</Title>
        <Subtitle>Зарегистрирован {date(user.createdAt)}</Subtitle>

        <Card>
          <Text style={s.cardTitle}>Аккаунт</Text>
          <Line label="Телефон" value={user.phone ?? 'не указан'} />
          <Line label="Роль" value={user.role} />
          <Line label="Язык" value={user.locale} />
          <Line label="Документов" value={String(documentsCount)} />
          <Line label="Чатов с Джобиком" value={String(chatThreadsCount)} />
        </Card>

        <Card>
          <Text style={s.cardTitle}>Подписка</Text>
          {subscription ? (
            <>
              <Line label="Тариф" value={subscription.tier} />
              <Line label="Статус" value={subscription.status} />
              <Line label="Кредиты по тарифу" value={String(subscription.credits)} />
              <Line label="Куплено кредитов" value={String(subscription.purchasedCredits)} />
              <Line label="Обновление квоты" value={date(subscription.periodResetAt)} />
            </>
          ) : (
            <Text style={s.muted}>Подписки нет</Text>
          )}
        </Card>

        <Card>
          <Text style={s.cardTitle}>Профиль</Text>
          {profile ? (
            <>
              <Line label="Профессия" value={profile.occupation ?? 'не заполнено'} />
              <Line label="Страна назначения" value={profile.targetCountry ?? 'не заполнено'} />
              <Line label="Гражданство" value={profile.citizenship ?? 'не заполнено'} />
              <Line label="Цель переезда" value={profile.goal ? (GOALS[profile.goal] ?? profile.goal) : 'не заполнено'} />
            </>
          ) : (
            <Text style={s.muted}>Профиль не заполнен</Text>
          )}
        </Card>

        <Card>
          <Text style={s.cardTitle}>Покупки ({packages.length})</Text>
          {packages.length === 0 ? (
            <Text style={s.muted}>Покупок нет</Text>
          ) : (
            packages.map((p) => {
              const active = new Date(p.expiresAt) > new Date();
              return (
                <View key={p.id} style={s.pkgRow}>
                  <Text style={s.pkgMain}>
                    {p.country} · {p.months} мес · ${p.priceUsd}
                  </Text>
                  <Text style={[s.pkgMeta, active && { color: colors.accent }]}>
                    {active ? `активен до ${date(p.expiresAt)}` : `истёк ${date(p.expiresAt)}`}
                  </Text>
                </View>
              );
            })
          )}
        </Card>
      </ScrollView>
    </Screen>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.line}>
      <Text style={s.lineLabel}>{label}</Text>
      <Text style={s.lineValue}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  cardTitle: { color: colors.text, fontSize: font.body, fontWeight: '600', marginBottom: spacing.xs },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  lineLabel: { color: colors.textMuted, fontSize: font.small },
  lineValue: { color: colors.text, fontSize: font.small, flexShrink: 1, textAlign: 'right' },
  muted: { color: colors.textMuted, fontSize: font.small },
  pkgRow: { gap: 2, paddingVertical: 4 },
  pkgMain: { color: colors.text, fontSize: font.small },
  pkgMeta: { color: colors.textMuted, fontSize: font.small },
});
