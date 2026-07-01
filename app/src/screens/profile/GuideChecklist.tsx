// Чеклист поэтапной настройки: статус, «что нужно» и раскрываемый совет куратора.
import { useState } from 'react';
import { Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import type { GuideStep } from '../../lib/guidance';
import { colors, font, radius, spacing } from '../../theme';

type Item = Pick<GuideStep, 'title' | 'need' | 'tip'> & { done?: boolean };

export function GuideChecklist({ title, subtitle, items }: { title: string; subtitle?: string; items: Item[] }) {
  const doneCount = items.filter((i) => i.done).length;
  const showProgress = items.some((i) => i.done !== undefined);

  return (
    <View style={s.wrap}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={s.title}>{title}</Text>
        {showProgress && <Text style={s.progress}>{doneCount}/{items.length}</Text>}
      </View>
      {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
      {items.map((it, i) => <Step key={i} item={it} />)}
    </View>
  );
}

function Step({ item }: { item: Item }) {
  const [open, setOpen] = useState(false);
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={() => setOpen((v) => !v)} style={s.step}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text style={[s.mark, item.done && { color: colors.accent }]}>{item.done ? '●' : '○'}</Text>
        <Text style={[s.stepTitle, item.done && { color: colors.textMuted, textDecorationLine: 'line-through' }]}>{item.title}</Text>
        <Text style={s.chevron}>{open ? '⌄' : '›'}</Text>
      </View>
      <Text style={s.need}>{item.need}</Text>
      {open && <Text style={s.tip}>💡 {item.tip}</Text>}
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  wrap: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  title: { color: colors.text, fontSize: font.h3, fontWeight: '700' },
  progress: { color: colors.accent, fontSize: font.small, fontWeight: '700' },
  subtitle: { color: colors.textMuted, fontSize: font.small, lineHeight: 19 },
  step: { gap: 2, paddingVertical: 6, borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
  mark: { color: colors.textMuted, fontSize: 16 },
  stepTitle: { color: colors.text, fontSize: font.body, fontWeight: '600', flex: 1 },
  chevron: { color: colors.textMuted, fontSize: 18 },
  need: { color: colors.textMuted, fontSize: font.small, marginLeft: 26 },
  tip: { color: colors.text, fontSize: font.small, lineHeight: 19, marginLeft: 26, marginTop: 4, backgroundColor: colors.surfaceAlt, borderRadius: radius.sm, padding: spacing.sm },
});
