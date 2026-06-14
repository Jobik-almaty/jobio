import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import { Card, Screen, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { getCountry } from '../../api/guide';
import type { GuideStackParamList } from '../../navigation/types';
import { colors, font, spacing } from '../../theme';

type Props = NativeStackScreenProps<GuideStackParamList, 'CountryDetail'>;

function Block({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Text style={{ color: colors.textMuted, fontSize: font.small }}>{label}</Text>
      <Text style={{ color: colors.text, fontSize: font.body }}>{value}</Text>
    </View>
  );
}

export function CountryDetailScreen({ route }: Props) {
  const token = useAuth((s) => s.accessToken)!;
  const q = useQuery({ queryKey: ['country', route.params.code], queryFn: () => getCountry(token, route.params.code) });

  if (q.isLoading || !q.data) return <Screen><ActivityIndicator color={colors.primary} /></Screen>;
  const c = q.data.country;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: spacing.md }}>
        <Title>{c.flag} {c.name}</Title>
        <Card>
          <Block label="Средняя зарплата (квалиф.)" value={`$${c.avgSalaryUsd}/мес`} />
          <Block label="Топ работодателей" value={c.topEmployers.join(', ')} />
          <Block label="Язык" value={c.language} />
          <Block label="Лёгкость для иностранцев" value={'★'.repeat(c.easeForForeigners) + '☆'.repeat(5 - c.easeForForeigners)} />
          <Block label="Виза" value={c.visaNote} />
        </Card>
      </ScrollView>
    </Screen>
  );
}
