import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import { Card, Screen, Subtitle, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { getJourneys } from '../../api/guide';
import type { GuideStackParamList } from '../../navigation/types';
import { colors, font } from '../../theme';

type Props = NativeStackScreenProps<GuideStackParamList, 'Journey'>;

export function JourneyScreen({ navigation }: Props) {
  const token = useAuth((s) => s.accessToken)!;
  const q = useQuery({ queryKey: ['journeys'], queryFn: () => getJourneys(token) });

  if (q.isLoading) return <Screen><ActivityIndicator color={colors.primary} /></Screen>;

  return (
    <Screen>
      <Title>Путь трудоустройства</Title>
      <Subtitle>Пошаговый процесс: что делаешь ты, а что — мы и работодатель.</Subtitle>
      <FlatList
        data={q.data?.countries ?? []}
        keyExtractor={(c) => c.code}
        contentContainerStyle={{ gap: 8, paddingTop: 8, paddingBottom: 24 }}
        renderItem={({ item }) => (
          // Страны без готового пути открывать некуда — карточка не нажимается.
          <Card onPress={item.available ? () => navigation.navigate('JourneyDetail', { code: item.code }) : undefined}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: colors.text, fontSize: font.h3, fontWeight: '600' }}>{item.flag} {item.name}</Text>
              {item.available && (
                <Text style={{ color: item.stagesDone === item.stagesTotal ? colors.accent : colors.textMuted, fontSize: font.small }}>
                  {item.stagesDone}/{item.stagesTotal}
                </Text>
              )}
            </View>
            <Text style={{ color: colors.textMuted, fontSize: font.small }}>
              {item.available ? item.title : 'Путь готовится — скоро добавим'}
            </Text>
          </Card>
        )}
      />
    </Screen>
  );
}
