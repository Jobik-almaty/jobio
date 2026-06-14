import { View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Screen, Subtitle, Title } from '../ui';
import type { AuthStackParamList } from '../../navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'Welcome'>;

export function WelcomeScreen({ navigation }: Props) {
  return (
    <Screen>
      <View style={{ flex: 1, justifyContent: 'center', gap: 12 }}>
        <Title>Jobio</Title>
        <Subtitle>
          Весь путь релокации в одном месте — от первой мысли «хочу уехать» до обустройства
          на новом месте. С персональным ИИ-помощником.
        </Subtitle>
      </View>
      <View style={{ gap: 8 }}>
        <Button label="Создать аккаунт" onPress={() => navigation.navigate('SignUp')} />
        <Button label="Войти" variant="ghost" onPress={() => navigation.navigate('SignIn')} />
      </View>
    </Screen>
  );
}
