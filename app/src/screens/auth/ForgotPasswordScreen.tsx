// Восстановление пароля: шаг 1 — email (код на почту), шаг 2 — код + новый пароль.
// Успешный сброс сразу логинит (backend возвращает токены).
import { useState } from 'react';
import { View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, ErrorText, Field, Screen, Subtitle, Title } from '../ui';
import { forgotPassword } from '../../api/auth';
import { useAuth } from '../../store/auth';
import { humanError } from '../../lib/errors';
import type { AuthStackParamList } from '../../navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'ForgotPassword'>;

export function ForgotPasswordScreen({ route }: Props) {
  const resetPassword = useAuth((s) => s.resetPassword);
  const [email, setEmail] = useState(route.params?.email ?? '');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function requestCode() {
    setError('');
    setLoading(true);
    try {
      await forgotPassword(email.trim());
      setSent(true);
    } catch (e) {
      setError(humanError(e));
    } finally {
      setLoading(false);
    }
  }

  async function submitReset() {
    setError('');
    setLoading(true);
    try {
      await resetPassword(email.trim(), code.trim(), password);
    } catch (e) {
      setError(humanError(e));
      setLoading(false);
    }
  }

  if (!sent) {
    return (
      <Screen>
        <Title>Забыли пароль?</Title>
        <Subtitle>Пришлём 6-значный код на вашу почту</Subtitle>
        <View style={{ gap: 12, paddingTop: 8 }}>
          <Field
            placeholder="you@example.com"
            keyboardType="email-address"
            autoComplete="email"
            value={email}
            onChangeText={setEmail}
          />
          <ErrorText>{error}</ErrorText>
          <Button
            label={loading ? 'Отправляю…' : 'Отправить код'}
            onPress={requestCode}
            disabled={!email.includes('@') || loading}
          />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <Title>Код отправлен</Title>
      <Subtitle>Проверьте почту {email} — код действует 15 минут</Subtitle>
      <View style={{ gap: 12, paddingTop: 8 }}>
        <Field
          placeholder="Код из письма (6 цифр)"
          keyboardType="number-pad"
          maxLength={6}
          value={code}
          onChangeText={setCode}
        />
        <Field placeholder="Новый пароль (мин. 8 символов)" secureTextEntry value={password} onChangeText={setPassword} />
        <ErrorText>{error}</ErrorText>
        <Button
          label={loading ? 'Сохраняю…' : 'Сменить пароль и войти'}
          onPress={submitReset}
          disabled={code.length !== 6 || password.length < 8 || loading}
        />
        <Button label="Отправить код ещё раз" variant="ghost" onPress={requestCode} disabled={loading} />
      </View>
    </Screen>
  );
}
