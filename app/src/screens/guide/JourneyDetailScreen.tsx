import { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ErrorText, Screen, Subtitle, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { getJourney, setJourneyStage, type JourneyStage, type StageStatus } from '../../api/guide';
import { humanError } from '../../lib/errors';
import type { GuideStackParamList } from '../../navigation/types';
import { colors, font, radius, spacing } from '../../theme';

// Один тап по кружку двигает этап дальше: не начат → в работе → пройден → снова не начат.
const NEXT: Record<StageStatus, StageStatus> = { TODO: 'IN_PROGRESS', IN_PROGRESS: 'DONE', DONE: 'TODO' };
const MARK: Record<StageStatus, string> = { TODO: '○', IN_PROGRESS: '◐', DONE: '●' };

type Props = NativeStackScreenProps<GuideStackParamList, 'JourneyDetail'>;

export function JourneyDetailScreen({ route }: Props) {
  const token = useAuth((s) => s.accessToken)!;
  const qc = useQueryClient();
  const code = route.params.code;
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [error, setError] = useState('');

  const q = useQuery({ queryKey: ['journey', code], queryFn: () => getJourney(token, code) });

  if (q.isLoading || !q.data) return <Screen><ActivityIndicator color={colors.primary} /></Screen>;
  const j = q.data;

  async function cycle(stage: JourneyStage) {
    setError('');
    try {
      await setJourneyStage(token, code, stage.key, NEXT[stage.status]);
      // Обновляем и список направлений: там показывается счётчик пройденных этапов.
      qc.invalidateQueries({ queryKey: ['journey', code] });
      qc.invalidateQueries({ queryKey: ['journeys'] });
    } catch (e) {
      setError(humanError(e));
    }
  }

  const done = j.stages.filter((s) => s.status === 'DONE').length;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: 24 }}>
        <Title>{j.country.flag} {j.country.name}</Title>

        {!j.available ? (
          <Subtitle>Путь по этой стране готовится — скоро добавим этапы.</Subtitle>
        ) : (
          <>
            <Subtitle>{j.intro}</Subtitle>
            <Text style={{ color: colors.textMuted, fontSize: font.small }}>
              Пройдено этапов: {done} из {j.stages.length}
            </Text>
            <ErrorText>{error}</ErrorText>

            {j.stages.map((s, i) => (
              <View
                key={s.key}
                style={{
                  backgroundColor: colors.surface,
                  borderColor: s.status === 'DONE' ? colors.accent : colors.border,
                  borderWidth: 1,
                  borderRadius: radius.md,
                  padding: spacing.md,
                  gap: spacing.sm,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <TouchableOpacity onPress={() => cycle(s)} activeOpacity={0.7} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Text style={{ fontSize: 20, color: s.status === 'DONE' ? colors.accent : colors.textMuted }}>{MARK[s.status]}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={{ flex: 1 }}
                    activeOpacity={0.8}
                    onPress={() => setOpenKey(openKey === s.key ? null : s.key)}
                  >
                    <Text style={{ color: colors.textMuted, fontSize: font.small }}>Этап {i + 1}</Text>
                    <Text style={{ color: colors.text, fontSize: font.h3, fontWeight: '600' }}>{s.title}</Text>
                  </TouchableOpacity>
                  <Text style={{ color: colors.textMuted, fontSize: font.body }}>{openKey === s.key ? '▾' : '▸'}</Text>
                </View>

                <Text style={{ color: colors.textMuted, fontSize: font.small, lineHeight: 19 }}>{s.summary}</Text>

                {openKey === s.key && (
                  <View style={{ gap: spacing.sm, paddingTop: spacing.xs }}>
                    <Block label="Что делаешь ты" items={s.youDo} color={colors.text} />
                    <Block label="Что берём на себя мы и работодатель" items={s.weDo} color={colors.text} />
                    {s.note && (
                      <Text style={{ color: colors.warning, fontSize: font.small, lineHeight: 19 }}>⚠ {s.note}</Text>
                    )}
                  </View>
                )}
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

function Block({ label, items, color }: { label: string; items: string[]; color: string }) {
  if (items.length === 0) return null;
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: colors.textMuted, fontSize: font.small, fontWeight: '600' }}>{label}</Text>
      {items.map((t) => (
        <Text key={t} style={{ color, fontSize: font.body, lineHeight: 21 }}>• {t}</Text>
      ))}
    </View>
  );
}
