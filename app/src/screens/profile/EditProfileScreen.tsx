import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, ErrorText, Field, Screen, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { getProfile, updateProfile } from '../../api/profile';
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
