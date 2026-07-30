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
      <Subtitle>Пройди путь трудоустройства по шагам и сравни направления.</Subtitle>
      <Card onPress={() => navigation.navigate('Journey')}>
        <Text style={{ color: colors.text, fontSize: font.h3, fontWeight: '600' }}>🧭 Путь трудоустройства</Text>
        <Text style={{ color: colors.textMuted, fontSize: font.small }}>Этап за этапом: от подготовки к интервью до первого рабочего дня</Text>
      </Card>
      <Card onPress={() => navigation.navigate('Countries')}>
        <Text style={{ color: colors.text, fontSize: font.h3, fontWeight: '600' }}>🌍 Страны</Text>
        <Text style={{ color: colors.textMuted, fontSize: font.small }}>Рынок труда, зарплаты и условия по пяти направлениям</Text>
      </Card>
    </Screen>
  );
}
