// Пошаговая настройка профиля прямо здесь: тап по шагу раскрывает поля этого
// блока + совет куратора, «Сохранить» пишет в профиль и галочка обновляется.
import { useState } from 'react';
import { Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Field } from '../ui';
import { updateProfile, type Profile } from '../../api/profile';
import { profileSteps } from '../../lib/guidance';
import { colors, font, radius, spacing } from '../../theme';

const GOALS: [Profile['goal'], string][] = [
  ['WORK', 'Работа'],
  ['STUDY', 'Учёба'],
  ['BUSINESS', 'Бизнес'],
  ['FAMILY_REUNION', 'Семья'],
  ['PERSONAL', 'Личное'],
];
const PASSPORT: [Profile['passportStatus'], string][] = [
  ['VALID', 'Есть, действует'],
  ['EXPIRED', 'Просрочен'],
  ['NONE', 'Нет'],
];

export function ProfileSetup({ profile, token }: { profile: Profile | undefined; token: string }) {
  const steps = profileSteps(profile);
  const doneCount = steps.filter((s) => s.done).length;
  const [open, setOpen] = useState<number | null>(null);

  return (
    <View style={s.wrap}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={s.title}>Настройка профиля</Text>
        <Text style={s.progress}>{doneCount}/{steps.length}</Text>
      </View>
      <Text style={s.subtitle}>Заполняй по шагам — нажми на пункт, чтобы внести данные.</Text>

      {steps.map((st, i) => {
        const isOpen = open === i;
        return (
          <View key={i} style={s.step}>
            <TouchableOpacity activeOpacity={0.85} onPress={() => setOpen(isOpen ? null : i)} style={s.head}>
              <Text style={[s.mark, st.done && { color: colors.accent }]}>{st.done ? '●' : '○'}</Text>
              <View style={{ flex: 1 }}>
                <Text style={[s.stepTitle, st.done && { color: colors.textMuted }]}>{st.title}</Text>
                <Text style={s.need}>{st.need}</Text>
              </View>
              <Text style={s.chevron}>{isOpen ? '⌄' : '›'}</Text>
            </TouchableOpacity>

            {isOpen && (
              <View style={s.editor}>
                <Text style={s.tip}>💡 {st.tip}</Text>
                <StepEditor index={i} profile={profile} token={token} onSaved={() => setOpen(null)} />
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

// Локальный сейвер: пишет частичный патч и обновляет кэш профиля.
function useSaver(token: string, onSaved: () => void) {
  const qc = useQueryClient();
  const [saving, setSaving] = useState(false);
  async function save(patch: Partial<Profile>) {
    setSaving(true);
    try {
      await updateProfile(token, patch);
      await qc.invalidateQueries({ queryKey: ['profile'] });
      onSaved();
    } finally {
      setSaving(false);
    }
  }
  return { save, saving };
}

function StepEditor({ index, profile, token, onSaved }: { index: number; profile: Profile | undefined; token: string; onSaved: () => void }) {
  switch (index) {
    case 0: return <PersonalForm p={profile} token={token} onSaved={onSaved} />;
    case 1: return <ProfessionForm p={profile} token={token} onSaved={onSaved} />;
    case 2: return <GoalForm p={profile} token={token} onSaved={onSaved} />;
    case 3: return <FinanceForm p={profile} token={token} onSaved={onSaved} />;
    default: return <PassportForm p={profile} token={token} onSaved={onSaved} />;
  }
}

type FormProps = { p: Profile | undefined; token: string; onSaved: () => void };

function PersonalForm({ p, token, onSaved }: FormProps) {
  const { save, saving } = useSaver(token, onSaved);
  const [firstName, setFirstName] = useState(p?.firstName ?? '');
  const [lastName, setLastName] = useState(p?.lastName ?? '');
  const [citizenship, setCitizenship] = useState(p?.citizenship ?? '');
  return (
    <>
      <Label>Имя (латиницей)</Label>
      <Field placeholder="Sergey" value={firstName} onChangeText={setFirstName} autoCapitalize="words" />
      <Label>Фамилия (латиницей)</Label>
      <Field placeholder="Shermatov" value={lastName} onChangeText={setLastName} autoCapitalize="words" />
      <Label>Гражданство</Label>
      <Field placeholder="Россия" value={citizenship} onChangeText={setCitizenship} autoCapitalize="words" />
      <SaveBtn saving={saving} onPress={() => save({ firstName: firstName || null, lastName: lastName || null, citizenship: citizenship || null })} />
    </>
  );
}

function ProfessionForm({ p, token, onSaved }: FormProps) {
  const { save, saving } = useSaver(token, onSaved);
  const [occupation, setOccupation] = useState(p?.occupation ?? '');
  const [years, setYears] = useState(p?.experienceYears != null ? String(p.experienceYears) : '');
  const [skills, setSkills] = useState((p?.skills ?? []).join(', '));
  return (
    <>
      <Label>Специальность</Label>
      <Field placeholder="Официант, бармен" value={occupation} onChangeText={setOccupation} />
      <Label>Лет опыта</Label>
      <Field placeholder="5" value={years} onChangeText={setYears} keyboardType="numeric" />
      <Label>Навыки (через запятую)</Label>
      <Field placeholder="обслуживание, бар, английский" value={skills} onChangeText={setSkills} />
      <SaveBtn saving={saving} onPress={() => save({
        occupation: occupation || null,
        experienceYears: years ? Number(years) : null,
        skills: skills ? skills.split(',').map((x) => x.trim()).filter(Boolean) : [],
      })} />
    </>
  );
}

function GoalForm({ p, token, onSaved }: FormProps) {
  const { save, saving } = useSaver(token, onSaved);
  const [goal, setGoal] = useState<Profile['goal']>(p?.goal ?? null);
  const [targetCountry, setTargetCountry] = useState(p?.targetCountry ?? '');
  return (
    <>
      <Label>Цель переезда</Label>
      <View style={s.chips}>
        {GOALS.map(([val, lbl]) => (
          <Chip key={val} label={lbl} active={goal === val} onPress={() => setGoal(val)} />
        ))}
      </View>
      <Label>Приоритетная страна</Label>
      <Field placeholder="Например, ОАЭ" value={targetCountry} onChangeText={setTargetCountry} autoCapitalize="words" />
      <SaveBtn saving={saving} onPress={() => save({ goal: goal ?? null, targetCountry: targetCountry || null })} />
    </>
  );
}

function FinanceForm({ p, token, onSaved }: FormProps) {
  const { save, saving } = useSaver(token, onSaved);
  const [budget, setBudget] = useState(p?.relocationBudget != null ? String(p.relocationBudget) : '');
  const [salary, setSalary] = useState(p?.salaryMin != null ? String(p.salaryMin) : '');
  return (
    <>
      <Label>Бюджет на переезд ($)</Label>
      <Field placeholder="5000" value={budget} onChangeText={setBudget} keyboardType="numeric" />
      <Label>Желаемая зарплата от ($/мес)</Label>
      <Field placeholder="2500" value={salary} onChangeText={setSalary} keyboardType="numeric" />
      <SaveBtn saving={saving} onPress={() => save({
        relocationBudget: budget ? Number(budget) : null,
        salaryMin: salary ? Number(salary) : null,
      })} />
    </>
  );
}

function PassportForm({ p, token, onSaved }: FormProps) {
  const { save, saving } = useSaver(token, onSaved);
  const [status, setStatus] = useState<Profile['passportStatus']>(p?.passportStatus ?? 'NONE');
  return (
    <>
      <Label>Загранпаспорт</Label>
      <View style={s.chips}>
        {PASSPORT.map(([val, lbl]) => (
          <Chip key={val} label={lbl} active={status === val} onPress={() => setStatus(val)} />
        ))}
      </View>
      <SaveBtn saving={saving} onPress={() => save({ passportStatus: status })} />
    </>
  );
}

function SaveBtn({ saving, onPress }: { saving: boolean; onPress: () => void }) {
  return <Button label={saving ? 'Сохраняю…' : 'Сохранить'} onPress={onPress} disabled={saving} />;
}

function Label({ children }: { children: string }) {
  return <Text style={s.label}>{children}</Text>;
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.85} style={[s.chip, active && s.chipActive]}>
      <Text style={[s.chipText, active && s.chipTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  wrap: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  title: { color: colors.text, fontSize: font.h3, fontWeight: '700' },
  progress: { color: colors.accent, fontSize: font.small, fontWeight: '700' },
  subtitle: { color: colors.textMuted, fontSize: font.small, lineHeight: 19 },
  step: { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  mark: { color: colors.textMuted, fontSize: 16 },
  stepTitle: { color: colors.text, fontSize: font.body, fontWeight: '600' },
  need: { color: colors.textMuted, fontSize: font.small, marginTop: 1 },
  chevron: { color: colors.textMuted, fontSize: 18 },
  editor: { gap: spacing.sm, paddingBottom: spacing.md, paddingLeft: 26 },
  tip: { color: colors.text, fontSize: font.small, lineHeight: 19, backgroundColor: colors.surfaceAlt, borderRadius: radius.sm, padding: spacing.sm },
  label: { color: colors.textMuted, fontSize: font.small, marginBottom: -4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.full, backgroundColor: colors.surfaceAlt, borderColor: colors.border, borderWidth: 1 },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.text, fontSize: font.small },
  chipTextActive: { color: '#fff', fontWeight: '600' },
});
