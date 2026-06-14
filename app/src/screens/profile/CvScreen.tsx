import { useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { WebView } from 'react-native-webview';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Button, ErrorText, Screen, Subtitle, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { generateCv } from '../../api/account';
import { buildCvDocument } from '../../lib/cvHtml';
import { humanError } from '../../lib/errors';
import { colors, font } from '../../theme';

const STANDARDS: { key: 'europass' | 'us' | 'uk'; label: string }[] = [
  { key: 'europass', label: 'Europass (ЕС)' },
  { key: 'us', label: 'US resume' },
  { key: 'uk', label: 'British CV' },
];

const LANGUAGES: { key: 'ru' | 'en'; label: string }[] = [
  { key: 'ru', label: 'Русский' },
  { key: 'en', label: 'English' },
];

export function CvScreen() {
  const token = useAuth((s) => s.accessToken)!;
  const [standard, setStandard] = useState<'europass' | 'us' | 'uk'>('europass');
  const [language, setLanguage] = useState<'ru' | 'en'>('ru');
  const [cvHtml, setCvHtml] = useState('');
  const [loading, setLoading] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState('');

  async function generate() {
    setError(''); setLoading(true); setCvHtml('');
    try {
      const res = await generateCv(token, standard, language);
      setCvHtml(res.cv);
    } catch (e) {
      setError(humanError(e));
    } finally {
      setLoading(false);
    }
  }

  async function sharePdf() {
    setError(''); setSharing(true);
    try {
      const { uri } = await Print.printToFileAsync({ html: buildCvDocument(cvHtml) });
      if (!(await Sharing.isAvailableAsync())) {
        setError('Шеринг недоступен на этом устройстве');
        return;
      }
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Резюме PDF' });
    } catch (e) {
      setError(humanError(e));
    } finally {
      setSharing(false);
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
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {LANGUAGES.map((l) => (
            <TouchableOpacity key={l.key} onPress={() => setLanguage(l.key)} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: language === l.key ? colors.primary : colors.border }}>
              <Text style={{ color: language === l.key ? colors.primary : colors.textMuted, fontSize: font.small }}>{l.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <ErrorText>{error}</ErrorText>
        <Button label={loading ? 'Генерирую…' : cvHtml ? 'Сгенерировать заново' : 'Сгенерировать CV'} onPress={generate} disabled={loading} />
        {cvHtml ? (
          <>
            <View style={{ height: 520, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff' }}>
              <WebView originWhitelist={['*']} source={{ html: buildCvDocument(cvHtml) }} style={{ backgroundColor: '#fff' }} />
            </View>
            <Button label={sharing ? 'Готовлю PDF…' : 'Поделиться PDF'} onPress={sharePdf} disabled={sharing} />
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
