// Лёгкий рендер ответов ИИ: абзацы, списки, **жирный** и кликабельные ссылки.
// Без сторонних зависимостей — парсим построчно, ссылки открываем через Linking.
import { Fragment, type ReactNode } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { colors, font, spacing } from '../theme';

// [текст](url) | **жирный** | голая ссылка https://…
const INLINE = /(\[[^\]]+\]\(https?:\/\/[^\s)]+\))|(\*\*[^*]+\*\*)|(https?:\/\/[^\s)<>]+)/g;

function openLink(url: string) {
  Linking.openURL(url).catch(() => {});
}

// Разбирает одну строку на текст и кликабельные ссылки.
function renderInline(line: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  INLINE.lastIndex = 0;
  let i = 0;
  while ((m = INLINE.exec(line)) !== null) {
    if (m.index > last) out.push(<Fragment key={`${keyBase}-t${i}`}>{line.slice(last, m.index)}</Fragment>);
    const token = m[0];
    if (token.startsWith('[')) {
      const label = token.slice(1, token.indexOf(']'));
      const url = token.slice(token.indexOf('(') + 1, -1);
      out.push(<Text key={`${keyBase}-l${i}`} style={s.link} onPress={() => openLink(url)}>{label}</Text>);
    } else if (token.startsWith('**')) {
      out.push(<Text key={`${keyBase}-b${i}`} style={s.bold}>{token.slice(2, -2)}</Text>);
    } else {
      out.push(<Text key={`${keyBase}-u${i}`} style={s.link} onPress={() => openLink(token)}>{token}</Text>);
    }
    last = m.index + token.length;
    i++;
  }
  if (last < line.length) out.push(<Fragment key={`${keyBase}-t${i}`}>{line.slice(last)}</Fragment>);
  return out;
}

export function RichText({ content }: { content: string }) {
  const lines = content.split('\n');
  return (
    <View style={{ gap: 6 }}>
      {lines.map((raw, idx) => {
        const line = raw.trimEnd();
        if (!line.trim()) return null;
        const key = `ln${idx}`;

        // Заголовки markdown (#, ##, ###) — показываем как акцентный подзаголовок.
        const heading = line.match(/^#{1,6}\s+(.*)$/);
        if (heading) {
          return <Text key={key} style={s.heading}>{renderInline(heading[1], key)}</Text>;
        }

        // Маркированный список: «- », «* », «• ».
        const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
        if (bullet) {
          return (
            <View key={key} style={s.bulletRow}>
              <Text style={s.bulletDot}>•</Text>
              <Text style={s.body}>{renderInline(bullet[1], key)}</Text>
            </View>
          );
        }

        // Нумерованный список: «1. ».
        const numbered = line.match(/^\s*(\d+)\.\s+(.*)$/);
        if (numbered) {
          return (
            <View key={key} style={s.bulletRow}>
              <Text style={s.bulletNum}>{numbered[1]}.</Text>
              <Text style={s.body}>{renderInline(numbered[2], key)}</Text>
            </View>
          );
        }

        return <Text key={key} style={s.body}>{renderInline(line, key)}</Text>;
      })}
    </View>
  );
}

const s = StyleSheet.create({
  body: { color: colors.text, fontSize: font.body, lineHeight: 21, flex: 1 },
  heading: { color: colors.text, fontSize: font.h3, fontWeight: '700', marginTop: spacing.xs },
  bold: { fontWeight: '700', color: colors.text },
  link: { color: colors.primary, textDecorationLine: 'underline' },
  bulletRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  bulletDot: { color: colors.accent, fontSize: font.body, lineHeight: 21 },
  bulletNum: { color: colors.accent, fontSize: font.body, lineHeight: 21, fontWeight: '600' },
});
