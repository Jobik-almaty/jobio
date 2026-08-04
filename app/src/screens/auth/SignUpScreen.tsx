import { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Checkbox, ErrorText, Field, Screen, Subtitle, Title } from '../ui';
import { GoogleButton, OrDivider } from './GoogleButton';
import { googleSignInAvailable } from '../../lib/googleSignIn';
import { useAuth } from '../../store/auth';
import { humanError } from '../../lib/errors';
import type { AuthStackParamList } from '../../navigation/types';
import { colors, font } from '../../theme';

type Props = NativeStackScreenProps<AuthStackParamList, 'SignUp'>;

export function SignUpScreen({ navigation }: Props) {
  const signUp = useAuth((s) => s.signUp);
  const signInWithProvider = useAuth((s) => s.signInWithProvider);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Оба согласия по закону РК должны быть отдельными и даваться осознанно, поэтому
  // изначально выключены: предустановленная галочка согласием не считается.
  // Передача данных за границу (профиль и переписка уходят в Anthropic, США) —
  // самостоятельное основание, общим согласием на обработку она не покрывается.
  const [acceptPersonalData, setAcceptPersonalData] = useState(false);
  const [acceptCrossBorder, setAcceptCrossBorder] = useState(false);

  const canSubmit =
    email.includes('@') && password.length >= 8 && acceptPersonalData && acceptCrossBorder && !loading;

  async function submit() {
    setError('');
    setLoading(true);
    try {
      await signUp(email.trim(), password, { acceptPersonalData, acceptCrossBorder });
      // успех → RootNavigator сам переключит на онбординг
    } catch (e) {
      setError(humanError(e));
    } finally {
      setLoading(false);
    }
  }

  // Аккаунт через Google создаётся тем же способом, что и по паролю, поэтому и
  // согласия нужны те же: без галочек сервер откажет (428), и человек не поймёт,
  // почему — честнее не пускать его в окно Google впустую.
  async function submitGoogle(idToken: string) {
    setError('');
    if (!acceptPersonalData || !acceptCrossBorder) {
      setError('Чтобы создать аккаунт, отметьте оба согласия ниже');
      return;
    }
    setLoading(true);
    try {
      await signInWithProvider('google', idToken, { acceptPersonalData, acceptCrossBorder });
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
        {googleSignInAvailable && (
          <>
            <GoogleButton onToken={submitGoogle} />
            {!(acceptPersonalData && acceptCrossBorder) && (
              <Text style={{ color: colors.textMuted, fontSize: font.small, textAlign: 'center' }}>
                Для входа через Google тоже нужны оба согласия — они ниже.
              </Text>
            )}
            <OrDivider />
          </>
        )}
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

        <Checkbox checked={acceptPersonalData} onToggle={() => setAcceptPersonalData((v) => !v)}>
          <Text style={{ color: colors.text, fontSize: font.small, lineHeight: 19 }}>
            Я согласен на сбор и обработку моих персональных данных.{' '}
            <Text style={{ color: colors.primary }} onPress={() => navigation.navigate('Legal', { doc: 'personalData' })}>
              Условия
            </Text>
          </Text>
        </Checkbox>

        <Checkbox checked={acceptCrossBorder} onToggle={() => setAcceptCrossBorder((v) => !v)}>
          <Text style={{ color: colors.text, fontSize: font.small, lineHeight: 19 }}>
            Я согласен на передачу данных за границу для работы ИИ-ассистента.{' '}
            <Text style={{ color: colors.primary }} onPress={() => navigation.navigate('Legal', { doc: 'crossBorder' })}>
              Условия
            </Text>
          </Text>
          <Text style={{ color: colors.textMuted, fontSize: font.small, lineHeight: 18, marginTop: 2 }}>
            Данные профиля и переписки обрабатываются Anthropic (США). Без этого Джобик работать не сможет.
          </Text>
        </Checkbox>

        <TouchableOpacity onPress={() => navigation.navigate('Legal', { doc: 'privacy' })}>
          <Text style={{ color: colors.textMuted, fontSize: font.small, textDecorationLine: 'underline' }}>
            Политика конфиденциальности
          </Text>
        </TouchableOpacity>

        <ErrorText>{error}</ErrorText>
        <Button label={loading ? 'Создаю…' : 'Создать аккаунт'} onPress={submit} disabled={!canSubmit} />
        <Button label="Уже есть аккаунт? Войти" variant="ghost" onPress={() => navigation.replace('SignIn')} />
      </View>
    </Screen>
  );
}
