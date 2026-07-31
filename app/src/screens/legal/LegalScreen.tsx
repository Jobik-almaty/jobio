import { ScrollView, Text, StyleSheet } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen, Title } from '../ui';
import { LEGAL_DOCS, type LegalDocKey } from '../../lib/legalText';
import type { LegalStackParamList } from '../../navigation/types';
import { colors, font, spacing } from '../../theme';

type Props = NativeStackScreenProps<LegalStackParamList, 'Legal'>;

// Документы лежат строками в legalText.ts, а не грузятся с сервера: текст согласия
// обязан быть виден до регистрации, когда токена ещё нет и сеть может отсутствовать.
export function LegalScreen({ route }: Props) {
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: spacing.sm, paddingBottom: spacing.xl }}>
        <LegalScreenBody doc={route.params.doc} />
      </ScrollView>
    </Screen>
  );
}

// Тело без своего Screen/ScrollView: тот же текст показывает экран-заслон согласий,
// куда пользователь попадает до сборки стека навигации и уйти на отдельный экран не может.
export function LegalScreenBody({ doc: key }: { doc: LegalDocKey }) {
  const doc = LEGAL_DOCS[key];
  return (
    <>
      <Title>{doc.title}</Title>
      {doc.text.split('\n').map((line, i) => (
        <Paragraph key={i} line={line} />
      ))}
    </>
  );
}

// Markdown не рендерим полноценно (лишняя зависимость ради трёх документов),
// но заголовки и списки различаем, иначе текст закона читается сплошной стеной.
function Paragraph({ line }: { line: string }) {
  const t = line.trim();
  if (!t) return <Text style={s.spacer} />;
  const plain = t.replace(/\*\*/g, '').replace(/^#+\s*/, '').replace(/^[->]\s*/, '');
  if (t.startsWith('###')) return <Text style={s.h3}>{plain}</Text>;
  if (t.startsWith('##')) return <Text style={s.h2}>{plain}</Text>;
  if (t.startsWith('#')) return <Text style={s.h2}>{plain}</Text>;
  if (t.startsWith('>')) return <Text style={s.quote}>{plain}</Text>;
  if (/^[-*]\s/.test(t)) return <Text style={s.li}>• {plain}</Text>;
  return <Text style={s.p}>{plain}</Text>;
}

const s = StyleSheet.create({
  h2: { color: colors.text, fontSize: font.h3, fontWeight: '700', marginTop: spacing.md },
  h3: { color: colors.text, fontSize: font.body, fontWeight: '600', marginTop: spacing.sm },
  p: { color: colors.textMuted, fontSize: font.small, lineHeight: 21 },
  li: { color: colors.textMuted, fontSize: font.small, lineHeight: 21, paddingLeft: spacing.sm },
  quote: { color: colors.warning, fontSize: font.small, lineHeight: 21 },
  spacer: { height: spacing.xs },
});
