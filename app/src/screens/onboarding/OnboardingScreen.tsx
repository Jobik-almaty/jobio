import { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Button, ErrorText, Field, Screen, Subtitle, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { completeOnboarding as completeOnboardingApi, patchOnboarding } from '../../api/profile';
import { humanError } from '../../lib/errors';
import { colors, font, radius, spacing } from '../../theme';

// Те же два формата, что принимает сервер (backend/src/routes/onboarding.ts).
// Свободный текст вроде «09.2026» он не разбирает и поле не сохраняет.
const MOVE_DATE_RE = /^\d{4}-\d{2}(?:-\d{2})?$/;

const STEPS = [
  { key: 'goal', title: 'Цель переезда', hint: 'Зачем переезжаешь — от этого зависят виза и план' },
  { key: 'country', title: 'Страна назначения', hint: 'Укажи страну — или оставь пустым, и ИИ поможет выбрать' },
  { key: 'profession', title: 'Профессиональный профиль', hint: 'Специальность, опыт, навыки и желаемая зарплата' },
  { key: 'documents', title: 'Документы', hint: 'Загранпаспорт, гражданство, семейное положение' },
  { key: 'budget', title: 'Бюджет и сроки', hint: 'Бюджет на первые месяцы и планируемая дата' },
] as const;

const GOALS = [
  { key: 'WORK', label: 'Работа' },
  { key: 'STUDY', label: 'Учёба' },
  { key: 'BUSINESS', label: 'Бизнес' },
  { key: 'PERSONAL', label: 'Личные причины' },
  { key: 'FAMILY_REUNION', label: 'Воссоединение с семьёй' },
] as const;

const PASSPORT = [
  { key: 'VALID', label: 'Действует' },
  { key: 'EXPIRED', label: 'Истёк' },
  { key: 'NONE', label: 'Нет' },
] as const;

const FAMILY = [
  { key: 'SINGLE', label: 'Один / одна' },
  { key: 'COUPLE', label: 'Пара' },
  { key: 'FAMILY_WITH_KIDS', label: 'Семья с детьми' },
] as const;

export function OnboardingScreen() {
  const [step, setStep] = useState(0);
  const complete = useAuth((s) => s.completeOnboarding);
  const token = useAuth((s) => s.accessToken);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  // Ответы онбординга.
  const [goal, setGoal] = useState<string | null>(null);
  const [targetCountry, setTargetCountry] = useState('');
  const [occupation, setOccupation] = useState('');
  const [experienceYears, setExperienceYears] = useState('');
  const [skills, setSkills] = useState('');
  const [salaryMin, setSalaryMin] = useState('');
  const [passportStatus, setPassportStatus] = useState<string | null>(null);
  const [citizenship, setCitizenship] = useState('');
  const [familyStatus, setFamilyStatus] = useState<string | null>(null);
  const [relocationBudget, setRelocationBudget] = useState('');
  const [targetMoveDate, setTargetMoveDate] = useState('');

  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  async function finish() {
    setSaving(true);
    try {
      if (token) {
        const answers: Record<string, unknown> = {};
        if (goal) answers.goal = goal;
        if (targetCountry.trim()) answers.targetCountry = targetCountry.trim();
        if (occupation.trim()) answers.occupation = occupation.trim();
        if (experienceYears) answers.experienceYears = Number(experienceYears);
        if (skills.trim()) answers.skills = skills.split(',').map((x) => x.trim()).filter(Boolean);
        if (salaryMin) answers.salaryMin = Number(salaryMin);
        if (passportStatus) answers.passportStatus = passportStatus;
        if (citizenship.trim()) answers.citizenship = citizenship.trim();
        if (familyStatus) answers.familyStatus = familyStatus;
        if (relocationBudget) answers.relocationBudget = Number(relocationBudget);
        if (targetMoveDate.trim()) answers.targetMoveDate = targetMoveDate.trim();

        await patchOnboarding(token, { currentStep: STEPS.length, answers });
        await completeOnboardingApi(token); // переносит ответы в профиль
      }
      complete();
    } catch (e) {
      // Раньше ошибки глушились, а онбординг всё равно помечался пройденным:
      // анкета исчезала, и при следующем входе её просили заполнить заново.
      setSaveError(humanError(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen>
      <ProgressBar step={step + 1} total={STEPS.length} />
      <Text style={s.counter}>Шаг {step + 1} из {STEPS.length}</Text>
      <ScrollView contentContainerStyle={{ gap: spacing.md, paddingVertical: spacing.lg }} keyboardShouldPersistTaps="handled">
        <Title>{current.title}</Title>
        <Subtitle>{current.hint}</Subtitle>

        {current.key === 'goal' && (
          <Pills options={GOALS} value={goal} onSelect={setGoal} />
        )}

        {current.key === 'country' && (
          <Field placeholder="Например, Германия" value={targetCountry} onChangeText={setTargetCountry} autoCapitalize="words" />
        )}

        {current.key === 'profession' && (
          <>
            <Field placeholder="Специальность (напр. Backend Developer)" value={occupation} onChangeText={setOccupation} />
            <Field placeholder="Опыт, лет" value={experienceYears} onChangeText={setExperienceYears} keyboardType="numeric" />
            <Field placeholder="Навыки через запятую" value={skills} onChangeText={setSkills} />
            <Field placeholder="Желаемая зарплата от ($/мес)" value={salaryMin} onChangeText={setSalaryMin} keyboardType="numeric" />
          </>
        )}

        {current.key === 'documents' && (
          <>
            <Label>Загранпаспорт</Label>
            <Pills options={PASSPORT} value={passportStatus} onSelect={setPassportStatus} />
            <Field placeholder="Гражданство (напр. Россия)" value={citizenship} onChangeText={setCitizenship} autoCapitalize="words" />
            <Label>Семейное положение</Label>
            <Pills options={FAMILY} value={familyStatus} onSelect={setFamilyStatus} />
          </>
        )}

        {current.key === 'budget' && (
          <>
            <Field placeholder="Бюджет на первые месяцы ($)" value={relocationBudget} onChangeText={setRelocationBudget} keyboardType="numeric" />
            <Field placeholder="Планируемая дата: 2026-09 или 2026-09-15" value={targetMoveDate} onChangeText={setTargetMoveDate} />
            {/* Сервер принимает только эти два формата — предупредить лучше сразу,
                иначе поле молча не сохранится, и человек об этом не узнает. */}
            {targetMoveDate.trim().length > 0 && !MOVE_DATE_RE.test(targetMoveDate.trim()) && (
              <ErrorText>Дату нужно указать как 2026-09 (год-месяц) или 2026-09-15. Иначе она не сохранится.</ErrorText>
            )}
          </>
        )}
      </ScrollView>

      <View style={{ gap: spacing.sm }}>
        {!!saveError && (
          <Text style={{ color: colors.danger, fontSize: font.small }}>{saveError}</Text>
        )}
        <Button
          label={isLast ? (saving ? 'Сохраняю…' : 'Завершить') : 'Далее'}
          onPress={() => (isLast ? finish() : setStep((v) => v + 1))}
          disabled={saving}
        />
        {step > 0 && <Button label="Назад" variant="ghost" onPress={() => setStep((v) => v - 1)} />}
      </View>
    </Screen>
  );
}

function Pills<T extends { key: string; label: string }>({
  options,
  value,
  onSelect,
}: {
  options: readonly T[];
  value: string | null;
  onSelect: (key: string) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => {
        const active = value === o.key;
        return (
          <TouchableOpacity
            key={o.key}
            onPress={() => onSelect(o.key)}
            style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: radius.full, borderWidth: 1, borderColor: active ? colors.primary : colors.border, backgroundColor: active ? colors.primary : 'transparent' }}
          >
            <Text style={{ color: active ? '#fff' : colors.textMuted, fontSize: font.small }}>{o.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function Label({ children }: { children: string }) {
  return <Text style={{ color: colors.textMuted, fontSize: font.small, marginBottom: -6 }}>{children}</Text>;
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
