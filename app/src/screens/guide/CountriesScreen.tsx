import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import { Card, Screen, Subtitle, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { getCountries, clickCountry } from '../../api/guide';
import type { GuideStackParamList } from '../../navigation/types';
import { colors, font } from '../../theme';

type Props = NativeStackScreenProps<GuideStackParamList, 'Countries'>;

export function CountriesScreen({ navigation }: Props) {
  const token = useAuth((s) => s.accessToken)!;
  const q = useQuery({ queryKey: ['countries'], queryFn: () => getCountries(token) });

  function open(code: string) {
    clickCountry(token, code).catch(() => {}); // засчитываем интерес, не блокируя переход
    navigation.navigate('CountryDetail', { code });
  }

  if (q.isLoading) return <Screen><ActivityIndicator color={colors.primary} /></Screen>;

  return (
    <Screen>
      <Title>Страны</Title>
      <Subtitle>Направления, по которым мы ведём клиентов. 👀 — сколько людей интересовались.</Subtitle>
      <FlatList
        data={q.data?.countries ?? []}
        keyExtractor={(c) => c.code}
        contentContainerStyle={{ gap: 8, paddingTop: 8, paddingBottom: 24 }}
        renderItem={({ item }) => (
          <Card onPress={() => open(item.code)}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: colors.text, fontSize: font.h3, fontWeight: '600' }}>{item.flag} {item.name}</Text>
              {item.clicks > 0 && (
                <Text style={{ color: colors.accent, fontSize: font.small }}>👀 {item.clicks}</Text>
              )}
            </View>
            <Text style={{ color: colors.textMuted, fontSize: font.small }}>
              ~${item.avgSalaryUsd}/мес · лёгкость для иностранцев {'★'.repeat(item.easeForForeigners)}
            </Text>
          </Card>
        )}
      />
    </Screen>
  );
}
