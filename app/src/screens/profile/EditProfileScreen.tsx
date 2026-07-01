import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, ErrorText, Field, Screen, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { getProfile, updateProfile, aiFillProfile } from '../../api/profile';
import { humanError } from '../../lib/errors';
import type { ProfileStackParamList } from '../../navigation/types';
import { colors, font } from '../../theme';

type Props = NativeStackScreenProps<ProfileStackParamList, 'EditProfile'>;

export function EditProfileScreen({ navigation }: Props) {
  const token = useAuth((s) => s.accessToken)!;
  const qc = useQueryClient();
  const profile = useQuery({ queryKey: ['profile'], queryFn: () => getProfile(token) });

  const [firstName, setFirstName] = useState('');
  const [occupation, setOccupation] = useState('');
  const [skills, setSkills] = useState('');
  const [targetCountry, setTargetCountry] = useState('');
  const [salaryMin, setSalaryMin] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [aiText, setAiText] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiNote, setAiNote] = useState('');

  useEffect(() => {
    const p = profile.data?.profile;
    if (p) {
      setFirstName(p.firstName ?? '');
      setOccupation(p.occupation ?? '');
      setSkills((p.skills ?? []).join(', '));
      setTargetCountry(p.targetCountry ?? '');
      setSalaryMin(p.salaryMin != null ? String(p.salaryMin) : '');
    }
  }, [profile.data]);

  if (profile.isLoading) return <Screen><ActivityIndicator color={colors.primary} /></Screen>;

  // «Заполнить с Джобиком»: свободный рассказ → ИИ раскладывает по полям анкеты.
  async function aiFill() {
    setError(''); setAiNote(''); setAiBusy(true);
    try {
      const res = await aiFillProfile(token, aiText.trim());
      qc.invalidateQueries({ queryKey: ['profile'] });
      setAiText('');
      setAiNote(`Готово! Джобик заполнил полей: ${res.filledFields.length}. Проверьте ниже и поправьте, если что-то не так.`);
    } catch (e) {
      setError(humanError(e));
    } finally {
      setAiBusy(false);
    }
  }

  async function save() {
    setError(''); setSaving(true);
    try {
      await updateProfile(token, {
        firstName: firstName || null,
        occupation: occupation || null,
        skills: skills ? skills.split(',').map((x) => x.trim()).filter(Boolean) : [],
        targetCountry: targetCountry || null,
        salaryMin: salaryMin ? Number(salaryMin) : null,
      });
      qc.invalidateQueries({ queryKey: ['profile'] });
      navigation.goBack();
    } catch (e) {
      setError(humanError(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 24 }}>
        <Title>Редактирование</Title>

        <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 12, gap: 8 }}>
          <Text style={{ color: colors.text, fontSize: font.body, fontWeight: '600' }}>🪄 Заполнить с Джобиком</Text>
          <Text style={{ color: colors.textMuted, fontSize: font.small }}>
            Не хочется заполнять поля? Расскажите о себе своими словами — кто вы, какой опыт, куда хотите. Джобик сам разложит всё по анкете.
          </Text>
          <TextInput
            style={{ backgroundColor: colors.bg, borderColor: colors.border, borderWidth: 1, borderRadius: 8, padding: 10, color: colors.text, fontSize: font.body, minHeight: 72 }}
            placeholder="Например: я повар из Алматы, 8 лет опыта, хочу с женой в Дубай, зарплата от $2500…"
            placeholderTextColor={colors.textMuted}
            value={aiText}
            onChangeText={setAiText}
            multiline
            editable={!aiBusy}
          />
          <Button label={aiBusy ? 'Джобик заполняет…' : 'Заполнить анкету'} onPress={aiFill} disabled={aiBusy || aiText.trim().length < 10} />
          {aiNote ? <Text style={{ color: colors.accent, fontSize: font.small }}>{aiNote}</Text> : null}
        </View>

        <Label>Имя</Label>
        <Field placeholder="Имя" value={firstName} onChangeText={setFirstName} autoCapitalize="words" />
        <Label>Специальность</Label>
        <Field placeholder="Например, Backend Developer" value={occupation} onChangeText={setOccupation} />
        <Label>Навыки (через запятую)</Label>
        <Field placeholder="Node.js, PostgreSQL, AWS" value={skills} onChangeText={setSkills} />
        <Label>Страна назначения</Label>
        <Field placeholder="Германия" value={targetCountry} onChangeText={setTargetCountry} />
        <Label>Желаемая зарплата от ($/мес)</Label>
        <Field placeholder="4000" value={salaryMin} onChangeText={setSalaryMin} keyboardType="numeric" />
        <ErrorText>{error}</ErrorText>
        <Button label={saving ? 'Сохраняю…' : 'Сохранить'} onPress={save} disabled={saving} />
      </ScrollView>
    </Screen>
  );
}

function Label({ children }: { children: string }) {
  return <Text style={{ color: colors.textMuted, fontSize: font.small, marginBottom: -6 }}>{children}</Text>;
}
