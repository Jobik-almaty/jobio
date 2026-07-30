import { ActivityIndicator, ScrollView, Text, View, StyleSheet } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, ErrorText, Screen, Subtitle, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { getAdminStats } from '../../api/admin';
import { humanError } from '../../lib/errors';
import type { AdminStackParamList } from '../../navigation/types';
import { colors, font, spacing } from '../../theme';

type Props = NativeStackScreenProps<AdminStackParamList, 'AdminHome'>;

export function AdminHomeScreen({ navigation }: Props) {
  const token = useAuth((s) => s.accessToken)!;
  const stats = useQuery({ queryKey: ['adminStats'], queryFn: () => getAdminStats(token) });

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.lg }}>
        <Title>Панель управления</Title>
        <Subtitle>Сводка по приложению: пользователи, продажи и жалобы.</Subtitle>

        {stats.isLoading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.lg }} />
        ) : stats.isError ? (
          <ErrorText>{humanError(stats.error)}</ErrorText>
        ) : stats.data ? (
          <>
            <View style={s.grid}>
              <Metric label="Пользователей" value={stats.data.totalUsers} />
              <Metric label="Продано пакетов" value={stats.data.totalPackagesSold} />
              <Metric label="Выручка" value={`$${stats.data.totalRevenueUsd}`} accent />
              <Metric label="Активных пакетов" value={stats.data.activePackages} />
              <Metric
                label="Жалобы без разбора"
                value={stats.data.pendingReports}
                warn={stats.data.pendingReports > 0}
              />
              <Metric label="Скрыто модерацией" value={stats.data.hiddenMessages} />
            </View>

            <Card>
              <Text style={s.cardTitle}>Пользователи по тарифам</Text>
              {(['FREE', 'START', 'PRO', 'PREMIUM'] as const).map((tier) => (
                <View key={tier} style={s.tierRow}>
                  <Text style={s.tierName}>{tier}</Text>
                  <Text style={s.tierValue}>{stats.data.usersByTier[tier]}</Text>
                </View>
              ))}
            </Card>
          </>
        ) : null}

        <Button label="Пользователи" onPress={() => navigation.navigate('AdminUsers')} />
        <Button label="Модерация жалоб" variant="ghost" onPress={() => navigation.navigate('AdminModeration')} />
      </ScrollView>
    </Screen>
  );
}

function Metric({ label, value, accent, warn }: { label: string; value: number | string; accent?: boolean; warn?: boolean }) {
  return (
    <View style={s.metric}>
      <Text style={[s.metricValue, accent && { color: colors.accent }, warn && { color: colors.warning }]}>{value}</Text>
      <Text style={s.metricLabel}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  metric: {
    flexGrow: 1,
    flexBasis: '30%',
    minWidth: 140,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: spacing.md,
    gap: spacing.xs,
  },
  metricValue: { color: colors.text, fontSize: font.h2, fontWeight: '700' },
  metricLabel: { color: colors.textMuted, fontSize: font.small },
  cardTitle: { color: colors.text, fontSize: font.body, fontWeight: '600', marginBottom: spacing.xs },
  tierRow: { flexDirection: 'row', justifyContent: 'space-between' },
  tierName: { color: colors.textMuted, fontSize: font.small },
  tierValue: { color: colors.text, fontSize: font.small, fontWeight: '600' },
});
