import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import { Card, Screen, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { getCountries } from '../../api/guide';
import type { GuideStackParamList } from '../../navigation/types';
import { colors, font } from '../../theme';

type Props = NativeStackScreenProps<GuideStackParamList, 'Countries'>;

export function CountriesScreen({ navigation }: Props) {
  const token = useAuth((s) => s.accessToken)!;
  const q = useQuery({ queryKey: ['countries'], queryFn: () => getCountries(token) });

  if (q.isLoading) return <Screen><ActivityIndicator color={colors.primary} /></Screen>;

  return (
    <Screen>
      <Title>Страны</Title>
      <FlatList
        data={q.data?.countries ?? []}
        keyExtractor={(c) => c.code}
        contentContainerStyle={{ gap: 8, paddingTop: 8, paddingBottom: 24 }}
        renderItem={({ item }) => (
          <Card onPress={() => navigation.navigate('CountryDetail', { code: item.code })}>
            <Text style={{ color: colors.text, fontSize: font.h3, fontWeight: '600' }}>{item.flag} {item.name}</Text>
            <Text style={{ color: colors.textMuted, fontSize: font.small }}>
              ~${item.avgSalaryUsd}/мес · лёгкость для иностранцев {'★'.repeat(item.easeForForeigners)}
            </Text>
          </Card>
        )}
      />
    </Screen>
  );
}
