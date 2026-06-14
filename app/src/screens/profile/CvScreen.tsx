import { useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Button, Card, ErrorText, Screen, Subtitle, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { generateCv } from '../../api/account';
import { humanError } from '../../lib/errors';
import { colors, font } from '../../theme';

const STANDARDS: { key: 'europass' | 'us' | 'uk'; label: string }[] = [
  { key: 'europass', label: 'Europass (ЕС)' },
  { key: 'us', label: 'US resume' },
  { key: 'uk', label: 'British CV' },
];

export function CvScreen() {
  const token = useAuth((s) => s.accessToken)!;
  const [standard, setStandard] = useState<'europass' | 'us' | 'uk'>('europass');
  const [cv, setCv] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function generate() {
    setError(''); setLoading(true); setCv('');
    try {
      const res = await generateCv(token, standard);
      setCv(res.cv);
    } catch (e) {
      setError(humanError(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 24 }}>
        <Title>CV-генератор</Title>
        <Subtitle>Сгенерирую резюме из твоего профиля под стандарт страны (стоит 8 кредитов).</Subtitle>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {STANDARDS.map((s) => (
            <TouchableOpacity key={s.key} onPress={() => setStandard(s.key)} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: standard === s.key ? colors.primary : colors.border }}>
              <Text style={{ color: standard === s.key ? colors.primary : colors.textMuted, fontSize: font.small }}>{s.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <ErrorText>{error}</ErrorText>
        <Button label={loading ? 'Генерирую…' : 'Сгенерировать CV'} onPress={generate} disabled={loading} />
        {cv ? (
          <Card>
            <Text style={{ color: colors.text, fontSize: font.body, lineHeight: 21 }}>{cv}</Text>
          </Card>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
