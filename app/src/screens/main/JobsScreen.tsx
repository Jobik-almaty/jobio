import { useState } from 'react';
import { ActivityIndicator, FlatList, Linking, Switch, Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Field, Screen, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { searchJobs, getSavedJobs, saveJob, unsaveJob, type Job } from '../../api/jobs';
import { colors, font, radius, spacing } from '../../theme';

export function JobsScreen() {
  const token = useAuth((s) => s.accessToken)!;
  const qc = useQueryClient();
  const [query, setQuery] = useState('');
  const [relocation, setRelocation] = useState(false);

  const jobs = useQuery({ queryKey: ['jobs', query, relocation], queryFn: () => searchJobs(token, { query, relocation }) });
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
      <Field placeholder="Поиск: Developer, Designer…" value={query} onChangeText={setQuery} autoCapitalize="none" />
      <View style={s.filterRow}>
        <Text style={s.filterText}>Только со спонсорством релокации</Text>
        <Switch value={relocation} onValueChange={setRelocation} trackColor={{ true: colors.primary }} />
      </View>

      {jobs.isLoading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
      ) : (
        <FlatList
          data={jobs.data?.jobs ?? []}
          keyExtractor={(j) => j.externalId}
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
                <TouchableOpacity onPress={() => Linking.openURL(item.url)}>
                  <Text style={s.open}>Открыть →</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
          ListEmptyComponent={<Text style={s.empty}>Ничего не найдено</Text>}
        />
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  filterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  filterText: { color: colors.textMuted, fontSize: font.small, flex: 1 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: 4 },
  jobTitle: { color: colors.text, fontSize: font.h3, fontWeight: '600', flex: 1 },
  company: { color: colors.textMuted, fontSize: font.small },
  salary: { color: colors.accent, fontSize: font.small },
  reloc: { color: colors.accent, fontSize: font.small },
  open: { color: colors.primary, fontSize: font.small, fontWeight: '600' },
  empty: { color: colors.textMuted, textAlign: 'center', marginTop: 24 },
});
