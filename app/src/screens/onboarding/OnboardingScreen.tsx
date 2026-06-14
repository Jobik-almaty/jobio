import { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Button, Screen, Subtitle, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { completeOnboarding as completeOnboardingApi } from '../../api/profile';
import { colors, radius, spacing } from '../../theme';

const STEPS = [
  { key: 'goal', title: 'Цель переезда', hint: 'Работа, учёба, бизнес, личные причины или воссоединение с семьёй' },
  { key: 'country', title: 'Страна назначения', hint: 'Выберите страну — или «ещё не определился», и ИИ поможет' },
  { key: 'profession', title: 'Профессиональный профиль', hint: 'Специальность, опыт, ключевые навыки, текущая зарплата' },
  { key: 'documents', title: 'Документы', hint: 'Загранпаспорт, гражданство, семейное положение' },
  { key: 'budget', title: 'Бюджет и сроки', hint: 'Планируемая дата переезда и бюджет на первые месяцы' },
] as const;

export function OnboardingScreen() {
  const [step, setStep] = useState(0);
  const complete = useAuth((s) => s.completeOnboarding);
  const token = useAuth((s) => s.accessToken);
  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  async function finish() {
    if (token) await completeOnboardingApi(token).catch(() => {}); // создаёт профиль на backend
    complete();
  }

  return (
    <Screen>
      <ProgressBar step={step + 1} total={STEPS.length} />
      <Text style={s.counter}>Шаг {step + 1} из {STEPS.length}</Text>
      <View style={{ flex: 1, justifyContent: 'center', gap: 12 }}>
        <Title>{current.title}</Title>
        <Subtitle>{current.hint}</Subtitle>
      </View>
      <View style={{ gap: spacing.sm }}>
        <Button
          label={isLast ? 'Завершить' : 'Далее'}
          onPress={() => (isLast ? finish() : setStep((v) => v + 1))}
        />
        {step > 0 && <Button label="Назад" variant="ghost" onPress={() => setStep((v) => v - 1)} />}
      </View>
    </Screen>
  );
}

function ProgressBar({ step, total }: { step: number; total: number }) {
  return (
    <View style={s.track}>
      <View style={[s.fill, { width: `${(step / total) * 100}%` }]} />
    </View>
  );
}

const s = StyleSheet.create({
  track: { height: 6, backgroundColor: colors.surfaceAlt, borderRadius: radius.full, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: colors.accent, borderRadius: radius.full },
  counter: { color: colors.textMuted, fontSize: 13 },
});
