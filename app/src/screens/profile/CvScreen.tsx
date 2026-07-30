import { useState } from 'react';
import { Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

// WebView — только нативные платформы; в браузере предпросмотр через <iframe>.
// Импортируем лениво, чтобы модуль с нативным компонентом не грузился на вебе.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const WebView = Platform.OS === 'web' ? null : (require('react-native-webview').WebView as typeof import('react-native-webview').WebView);

function CvPreview({ html }: { html: string }) {
  if (Platform.OS === 'web') {
    // HTML резюме приходит от модели. sandbox без allow-scripts запрещает ему
    // выполнять код и лезть к localStorage, где лежат токены сессии.
    return (
      <iframe
        srcDoc={html}
        sandbox=""
        style={{ border: 'none', width: '100%', height: '100%', backgroundColor: '#fff' }}
        title="CV preview"
      />
    );
  }
  const Native = WebView!;
  return <Native originWhitelist={['*']} source={{ html }} style={{ backgroundColor: '#fff' }} />;
}
import { Button, ErrorText, Screen, Subtitle, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { generateCv, getPackages } from '../../api/account';
import { buildCvDocument, type CvDesign } from '../../lib/cvHtml';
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
  const [country, setCountry] = useState<string | null>(null);
  const [cvHtml, setCvHtml] = useState('');
  const [design, setDesign] = useState<CvDesign | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState('');

  const pkgs = useQuery({ queryKey: ['packages'], queryFn: () => getPackages(token) });
  const active = pkgs.data?.active ?? [];

  async function generate() {
    setError(''); setLoading(true); setCvHtml('');
    try {
      const res = await generateCv(token, standard, language, country ?? undefined);
      setCvHtml(res.cv);
      setDesign(res.design);
    } catch (e) {
      setError(humanError(e));
    } finally {
      setLoading(false);
    }
  }

  async function sharePdf() {
    setError(''); setSharing(true);
    try {
      // Веб: печать в новой вкладке — браузер сам предложит «Сохранить как PDF».
      if (Platform.OS === 'web') {
        const w = window.open('', '_blank');
        if (!w) {
          // Блокировщик всплывающих окон вернёт null — раньше функция молча
          // завершалась, и пользователь не понимал, почему ничего не произошло.
          setError('Браузер заблокировал всплывающее окно. Разрешите всплывающие окна для этого сайта и нажмите «Поделиться PDF» ещё раз.');
          return;
        }
        w.document.write(buildCvDocument(cvHtml, design));
        w.document.close();
        w.focus();
        setTimeout(() => w.print(), 300);
        return;
      }
      const { uri } = await Print.printToFileAsync({ html: buildCvDocument(cvHtml, design) });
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

        {/* Адаптация под страну купленного пакета */}
        {active.length > 0 ? (
          <View style={{ gap: 6 }}>
            <Text style={{ color: colors.textMuted, fontSize: font.small }}>Заточить под страну (по твоему пакету):</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <TouchableOpacity onPress={() => setCountry(null)} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: country === null ? colors.primary : colors.border }}>
                <Text style={{ color: country === null ? colors.primary : colors.textMuted, fontSize: font.small }}>Универсальное</Text>
              </TouchableOpacity>
              {active.map((a) => {
                const c = pkgs.data?.countries.find((x) => x.code === a.country);
                return (
                  <TouchableOpacity key={a.id} onPress={() => setCountry(a.country)} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: country === a.country ? colors.primary : colors.border }}>
                    <Text style={{ color: country === a.country ? colors.primary : colors.textMuted, fontSize: font.small }}>{c?.flag} {c?.name ?? a.country}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ) : (
          <Text style={{ color: colors.textMuted, fontSize: font.small }}>
            Купи пакет по стране — и CV будет заточено под её рынок труда.
          </Text>
        )}

        <ErrorText>{error}</ErrorText>
        <Button label={loading ? 'Генерирую…' : cvHtml ? 'Сгенерировать заново' : 'Сгенерировать CV'} onPress={generate} disabled={loading} />
        {cvHtml ? (
          <>
            <View style={{ height: 520, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff' }}>
              <CvPreview html={buildCvDocument(cvHtml, design)} />
            </View>
            <Button label={sharing ? 'Готовлю PDF…' : 'Поделиться PDF'} onPress={sharePdf} disabled={sharing} />
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
