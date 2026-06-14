import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, Screen, Subtitle, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { getVisa, getVisaTasks, createVisaTasks, updateVisaTask, type VisaTask } from '../../api/guide';
import { colors, font, spacing } from '../../theme';

const NEXT: Record<VisaTask['status'], VisaTask['status']> = { TODO: 'IN_PROGRESS', IN_PROGRESS: 'DONE', DONE: 'TODO' };
const MARK: Record<VisaTask['status'], string> = { TODO: '○', IN_PROGRESS: '◐', DONE: '●' };

export function VisaScreen() {
  const token = useAuth((s) => s.accessToken)!;
  const qc = useQueryClient();
  const visa = useQuery({ queryKey: ['visa'], queryFn: () => getVisa(token) });
  const tasks = useQuery({ queryKey: ['visaTasks'], queryFn: () => getVisaTasks(token) });

  if (visa.isLoading || !visa.data) return <Screen><ActivityIndicator color={colors.primary} /></Screen>;
  const v = visa.data;

  async function startChecklist() {
    await createVisaTasks(token, v.recommendations[0]?.type ?? 'Виза', v.checklist);
    qc.invalidateQueries({ queryKey: ['visaTasks'] });
  }
  async function cycle(t: VisaTask) {
    await updateVisaTask(token, t.id, NEXT[t.status]);
    qc.invalidateQueries({ queryKey: ['visaTasks'] });
  }

  const hasTasks = (tasks.data?.tasks ?? []).length > 0;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: 24 }}>
        <Title>Визовый помощник</Title>
        {v.firstStep && (
          <Card><Text style={{ color: colors.warning, fontSize: font.body }}>⚠ {v.firstStep}</Text></Card>
        )}
        <Subtitle>Подходящие типы виз{v.country ? ` · ${v.country}` : ''}:</Subtitle>
        {v.recommendations.map((r) => (
          <Card key={r.type}>
            <Text style={{ color: colors.text, fontSize: font.h3, fontWeight: '600' }}>{r.type}</Text>
            <Text style={{ color: colors.textMuted, fontSize: font.small }}>{r.note}</Text>
          </Card>
        ))}

        <Subtitle>Трекер документов</Subtitle>
        {!hasTasks ? (
          <Button label="Создать чеклист документов" onPress={startChecklist} />
        ) : (
          tasks.data!.tasks.map((t) => (
            <TouchableOpacity key={t.id} onPress={() => cycle(t)} activeOpacity={0.8}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: spacing.md }}>
                <Text style={{ fontSize: 18, color: t.status === 'DONE' ? colors.accent : colors.textMuted }}>{MARK[t.status]}</Text>
                <Text style={{ color: colors.text, fontSize: font.body, flex: 1, textDecorationLine: t.status === 'DONE' ? 'line-through' : 'none' }}>{t.label}</Text>
              </View>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>
    </Screen>
  );
}
