import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Linking, ScrollView, Switch, Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Field, Screen, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { searchJobs, getSavedJobs, saveJob, unsaveJob, getJobCategories, type Job } from '../../api/jobs';
import { colors, font, radius, spacing } from '../../theme';

export function JobsScreen() {
  const token = useAuth((s) => s.accessToken)!;
  const qc = useQueryClient();
  const [query, setQuery] = useState('');
  const [relocation, setRelocation] = useState(false);
  const [category, setCategory] = useState('it');

  // Ввод дебаунсим: без задержки каждое нажатие клавиши уходило в поиск
  // и дёргало внешние источники вакансий.
  const [debouncedQuery, setDebouncedQuery] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 400);
    return () => clearTimeout(t);
  }, [query]);

  const cats = useQuery({ queryKey: ['jobCategories'], queryFn: () => getJobCategories() });
  const jobs = useQuery({
    queryKey: ['jobs', debouncedQuery, relocation, category],
    queryFn: () => searchJobs(token, { query: debouncedQuery, relocation, category }),
  });
  const saved = useQuery({ queryKey: ['saved'], queryFn: () => getSavedJobs(token) });
  const savedIds = new Set((saved.data?.saved ?? []).map((j) => j.externalId));

  async function toggleSave(job: Job) {
    const existing = saved.data?.saved.find((j) => j.externalId === job.externalId);
    if (existing) await unsaveJob(token, existing.id);
    else await saveJob(token, job);
    qc.invalidateQueries({ queryKey: ['saved'] });
  }

  return (
    <Screen>
      <Title>Вакансии</Title>

      {/* Вкладки-категории */}
      <View style={s.tabsBar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.tabsContent}
        >
          {(cats.data?.categories ?? []).map((c) => {
            const active = c.id === category;
            return (
              <TouchableOpacity
                key={c.id}
                onPress={() => setCategory(c.id)}
                activeOpacity={0.85}
                style={[s.chip, active && s.chipActive]}
              >
                <Text style={[s.chipText, active && s.chipTextActive]} numberOfLines={1}>{c.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <Field placeholder="Поиск внутри категории…" value={query} onChangeText={setQuery} autoCapitalize="none" />
      <View style={s.filterRow}>
        <Text style={s.filterText}>Только со спонсорством релокации</Text>
        <Switch value={relocation} onValueChange={setRelocation} trackColor={{ true: colors.primary }} />
      </View>

      {jobs.isLoading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
      ) : (
        <>
          {/* Мок или страна вне охвата живых источников — честно предупреждаем, а не выдаём выдумку за реальные вакансии. */}
          {jobs.data?.unsupportedMarket ? (
            <Text style={s.notice}>По этой стране пока нет живого источника вакансий — показаны примеры.</Text>
          ) : jobs.data?.degraded ? (
            <Text style={s.notice}>Источник вакансий временно недоступен — показаны примеры.</Text>
          ) : null}
          <FlatList
            data={jobs.data?.jobs ?? []}
            style={{ flex: 1 }}
            keyExtractor={(j) => `${j.source}-${j.externalId}`}
            contentContainerStyle={{ gap: spacing.sm, paddingTop: spacing.sm, paddingBottom: 24 }}
            renderItem={({ item }) => (
              <View style={s.card}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={s.jobTitle}>{item.title}</Text>
                  <TouchableOpacity onPress={() => toggleSave(item)}>
                    <Text style={{ fontSize: 20 }}>{savedIds.has(item.externalId) ? '★' : '☆'}</Text>
                  </TouchableOpacity>
                </View>
                <Text style={s.company}>{item.company} · {item.location}</Text>
                <Text style={s.salary}>{item.salary} · {item.language}</Text>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  {item.relocation ? <Text style={s.reloc}>✈ Готовы к релокации</Text> : <View />}
                  <TouchableOpacity style={s.openBtn} onPress={() => Linking.openURL(item.url)}>
                    <Text style={s.openText}>Перейти →</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
            // Сбой источника вакансий выглядел как «ничего не найдено» — а это разные вещи.
            ListEmptyComponent={
              <Text style={s.empty}>
                {jobs.isError
                  ? 'Не удалось загрузить вакансии. Проверьте связь и потяните экран вниз.'
                  : 'В этой категории пока ничего не найдено'}
              </Text>
            }
          />
        </>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  tabsBar: { height: 40, flexGrow: 0, flexShrink: 0 },
  tabsContent: { gap: 8, alignItems: 'center', paddingRight: spacing.md },
  chip: { height: 34, justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: radius.full, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.text, fontSize: font.small },
  chipTextActive: { color: '#fff', fontWeight: '600' },
  filterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  filterText: { color: colors.textMuted, fontSize: font.small, flex: 1 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: 4 },
  jobTitle: { color: colors.text, fontSize: font.h3, fontWeight: '600', flex: 1 },
  company: { color: colors.textMuted, fontSize: font.small },
  salary: { color: colors.accent, fontSize: font.small },
  reloc: { color: colors.accent, fontSize: font.small },
  openBtn: { backgroundColor: colors.primaryDark, borderRadius: radius.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  openText: { color: '#fff', fontSize: font.small, fontWeight: '600' },
  empty: { color: colors.textMuted, textAlign: 'center', marginTop: 24 },
  notice: { color: colors.textMuted, fontSize: font.small, textAlign: 'center', paddingVertical: spacing.xs },
});
