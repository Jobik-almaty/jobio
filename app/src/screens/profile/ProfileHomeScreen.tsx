import { ScrollView, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, Row, Screen, Title } from '../ui';
import { ProfileSetup } from './ProfileSetup';
import { useAuth } from '../../store/auth';
import { getProfile } from '../../api/profile';
import { getSubscription } from '../../api/account';
import type { ProfileStackParamList } from '../../navigation/types';
import { colors, font, spacing } from '../../theme';

type Props = NativeStackScreenProps<ProfileStackParamList, 'ProfileHome'>;

export function ProfileHomeScreen({ navigation }: Props) {
  const token = useAuth((s) => s.accessToken)!;
  const signOut = useAuth((s) => s.signOut);
  const profile = useQuery({ queryKey: ['profile'], queryFn: () => getProfile(token) });
  const sub = useQuery({ queryKey: ['subscription'], queryFn: () => getSubscription(token) });

  const p = profile.data?.profile;
  const name = [p?.firstName, p?.lastName].filter(Boolean).join(' ') || 'Без имени';
  const currentTier = sub.data?.subscription.tier;
  const assistant = sub.data?.catalog.find((c) => c.tier === currentTier)?.assistant;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: 24 }}>
        <Title>Профиль</Title>

        <Card onPress={() => navigation.navigate('Paywall')}>
          <Text style={{ color: colors.accent, fontSize: font.h3, fontWeight: '700' }}>
            {currentTier ?? '…'} · {sub.data?.subscription.credits ?? 0} кредитов
          </Text>
          {assistant ? (
            <Text style={{ color: colors.text, fontSize: font.small }}>ИИ-помощник: {assistant}</Text>
          ) : null}
          <Text style={{ color: colors.textMuted, fontSize: font.small }}>Управлять тарифом →</Text>
        </Card>

        <Card>
          <Text style={{ color: colors.text, fontSize: font.h3, fontWeight: '600' }}>{name}</Text>
          <Text style={{ color: colors.textMuted, fontSize: font.small }}>
            {p?.occupation ?? 'Профессия не указана'}{p?.targetCountry ? ` · цель: ${p.targetCountry}` : ''}
          </Text>
        </Card>

        <ProfileSetup profile={p} token={token} />

        <View style={{ gap: spacing.sm }}>
          <Row label="Мои документы" onPress={() => navigation.navigate('Documents')} />
          <Row label="CV-генератор" onPress={() => navigation.navigate('Cv')} />
          <Row label="Тарифы и подписка" onPress={() => navigation.navigate('Paywall')} />
          <Row label="Данные и конфиденциальность" onPress={() => navigation.navigate('Privacy')} />
        </View>

        <Button label="Выйти" variant="ghost" onPress={signOut} />
      </ScrollView>
    </Screen>
  );
}
