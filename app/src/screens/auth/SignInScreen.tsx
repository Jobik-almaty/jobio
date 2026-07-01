import { useState } from 'react';
import { View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, ErrorText, Field, Screen, Subtitle, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { humanError } from '../../lib/errors';
import type { AuthStackParamList } from '../../navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'SignIn'>;

export function SignInScreen({ navigation }: Props) {
  const signIn = useAuth((s) => s.signIn);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const canSubmit = email.includes('@') && password.length > 0 && !loading;

  async function submit() {
    setError('');
    setLoading(true);
    try {
      await signIn(email.trim(), password);
    } catch (e) {
      setError(humanError(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <Title>Вход</Title>
      <Subtitle>С возвращением!</Subtitle>
      <View style={{ gap: 12, paddingTop: 8 }}>
        <Field
          placeholder="you@example.com"
          keyboardType="email-address"
          autoComplete="email"
          value={email}
          onChangeText={setEmail}
        />
        <Field placeholder="Пароль" secureTextEntry value={password} onChangeText={setPassword} />
        <ErrorText>{error}</ErrorText>
        <Button label={loading ? 'Вхожу…' : 'Войти'} onPress={submit} disabled={!canSubmit} />
        <Button label="Забыли пароль?" variant="ghost" onPress={() => navigation.navigate('ForgotPassword', { email: email.trim() })} />
        <Button label="Нет аккаунта? Создать" variant="ghost" onPress={() => navigation.replace('SignUp')} />
      </View>
    </Screen>
  );
}
