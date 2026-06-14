import { useState } from 'react';
import { View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, ErrorText, Field, Screen, Subtitle, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { humanError } from '../../lib/errors';
import type { AuthStackParamList } from '../../navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'SignUp'>;

export function SignUpScreen({ navigation }: Props) {
  const signUp = useAuth((s) => s.signUp);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const canSubmit = email.includes('@') && password.length >= 8 && !loading;

  async function submit() {
    setError('');
    setLoading(true);
    try {
      await signUp(email.trim(), password);
      // успех → RootNavigator сам переключит на онбординг
    } catch (e) {
      setError(humanError(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <Title>Создать аккаунт</Title>
      <Subtitle>Email и пароль (минимум 8 символов).</Subtitle>
      <View style={{ gap: 12, paddingTop: 8 }}>
        <Field
          placeholder="you@example.com"
          keyboardType="email-address"
          autoComplete="email"
          value={email}
          onChangeText={setEmail}
        />
        <Field
          placeholder="Пароль"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />
        <ErrorText>{error}</ErrorText>
        <Button label={loading ? 'Создаю…' : 'Создать аккаунт'} onPress={submit} disabled={!canSubmit} />
        <Button label="Уже есть аккаунт? Войти" variant="ghost" onPress={() => navigation.replace('SignIn')} />
      </View>
    </Screen>
  );
}
