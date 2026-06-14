import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Text } from 'react-native';
import { Card, Screen, Subtitle, Title } from '../ui';
import type { GuideStackParamList } from '../../navigation/types';
import { colors, font } from '../../theme';

type Props = NativeStackScreenProps<GuideStackParamList, 'GuideHome'>;

export function GuideHomeScreen({ navigation }: Props) {
  return (
    <Screen>
      <Title>Гид по релокации</Title>
      <Subtitle>Сравни страны и разберись с визой под свой профиль.</Subtitle>
      <Card onPress={() => navigation.navigate('Countries')}>
        <Text style={{ color: colors.text, fontSize: font.h3, fontWeight: '600' }}>🌍 Страны</Text>
        <Text style={{ color: colors.textMuted, fontSize: font.small }}>Рынок труда, зарплаты, виза по 10 странам</Text>
      </Card>
      <Card onPress={() => navigation.navigate('Visa')}>
        <Text style={{ color: colors.text, fontSize: font.h3, fontWeight: '600' }}>🛂 Визовый помощник</Text>
        <Text style={{ color: colors.textMuted, fontSize: font.small }}>Рекомендации и трекер документов</Text>
      </Card>
    </Screen>
  );
}
