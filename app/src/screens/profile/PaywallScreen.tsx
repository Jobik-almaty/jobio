import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, Screen, Subtitle, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { getSubscription, changeTier } from '../../api/account';
import type { Tier } from '../../api/chat';
import { colors, font, spacing } from '../../theme';

export function PaywallScreen() {
  const token = useAuth((s) => s.accessToken)!;
  const qc = useQueryClient();
  const sub = useQuery({ queryKey: ['subscription'], queryFn: () => getSubscription(token) });

  if (sub.isLoading || !sub.data) return <Screen><ActivityIndicator color={colors.primary} /></Screen>;
  const current = sub.data.subscription.tier;

  async function pick(tier: Tier) {
    await changeTier(token, tier);
    qc.invalidateQueries({ queryKey: ['subscription'] });
    qc.invalidateQueries({ queryKey: ['credits'] });
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: 24 }}>
        <Title>Тарифы</Title>
        <Subtitle>Оплата в проде — через In-App Purchase. Здесь переключение для демо.</Subtitle>
        {sub.data.catalog.map((item) => {
          const active = item.tier === current;
          return (
            <Card key={item.tier}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: colors.text, fontSize: font.h3, fontWeight: '700' }}>{item.tier}</Text>
                <Text style={{ color: colors.accent, fontSize: font.body }}>{item.priceUsd === 0 ? 'Free' : `$${item.priceUsd}/мес`}</Text>
              </View>
              <Text style={{ color: colors.text, fontSize: font.body }}>ИИ-помощник: {item.assistant}</Text>
              <Text style={{ color: colors.textMuted, fontSize: font.small }}>{item.credits} кредитов/мес</Text>
              {item.features.map((f) => (
                <Text key={f} style={{ color: colors.textMuted, fontSize: font.small }}>• {f}</Text>
              ))}
              <Button label={active ? 'Текущий тариф' : 'Выбрать'} onPress={() => pick(item.tier)} disabled={active} variant={active ? 'ghost' : 'primary'} />
            </Card>
          );
        })}
      </ScrollView>
    </Screen>
  );
}
