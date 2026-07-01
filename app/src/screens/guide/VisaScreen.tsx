import { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, Field, Screen, Subtitle, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { getVisa, getVisaTasks, createVisaTasks, updateVisaTask, getCountries, createVisaLead, type VisaTask } from '../../api/guide';
import type { GuideStackParamList } from '../../navigation/types';
import { colors, font, radius, spacing } from '../../theme';

const NEXT: Record<VisaTask['status'], VisaTask['status']> = { TODO: 'IN_PROGRESS', IN_PROGRESS: 'DONE', DONE: 'TODO' };
const MARK: Record<VisaTask['status'], string> = { TODO: '○', IN_PROGRESS: '◐', DONE: '●' };

type Props = NativeStackScreenProps<GuideStackParamList, 'Visa'>;

export function VisaScreen({ navigation }: Props) {
  const token = useAuth((s) => s.accessToken)!;
  const user = useAuth((s) => s.user);
  const qc = useQueryClient();
  const [country, setCountry] = useState<string | null>(null); // null = по профилю

  // Заявка на полное сопровождение специалистом.
  const [leadOpen, setLeadOpen] = useState(false);
  const [contact, setContact] = useState(user?.email ?? '');
  const [note, setNote] = useState('');
  const [leadSending, setLeadSending] = useState(false);
  const [leadSent, setLeadSent] = useState(false);

  const countries = useQuery({ queryKey: ['countries'], queryFn: () => getCountries(token) });
  const visa = useQuery({ queryKey: ['visa', country], queryFn: () => getVisa(token, country ?? undefined) });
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
  function goPaywall() {
    // Переход на пейволл — он в другом табе (Профиль), идём через родительский навигатор.
    (navigation.getParent() as any)?.navigate('Профиль', { screen: 'Paywall' });
  }
  async function submitLead() {
    if (leadSending || !contact.trim()) return;
    setLeadSending(true);
    try {
      await createVisaLead(token, { contact: contact.trim(), country: v.country ?? undefined, note: note.trim() || undefined });
      setLeadSent(true);
      setLeadOpen(false);
    } catch {
      // тихо — пользователь может повторить
    } finally {
      setLeadSending(false);
    }
  }

  const hasTasks = (tasks.data?.tasks ?? []).length > 0;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: 24 }}>
        <Title>Визовый помощник</Title>

        {/* Выбор страны — по ней собираем рекомендации и доки */}
        <Subtitle>Выбери страну — соберём доки под неё:</Subtitle>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
          <Chip label="По профилю" active={country === null} onPress={() => setCountry(null)} />
          {(countries.data?.countries ?? []).map((c) => (
            <Chip key={c.code} label={`${c.flag} ${c.name}`} active={country === c.code} onPress={() => setCountry(c.code)} />
          ))}
        </ScrollView>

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

        {/* Допродажа: заявка на полное визовое сопровождение специалистом */}
        <View style={{ backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm }}>
          <Text style={{ color: colors.text, fontSize: font.h3, fontWeight: '700' }}>🛡 Полное сопровождение по визе</Text>
          <Text style={{ color: colors.textMuted, fontSize: font.small, lineHeight: 20 }}>
            Специалист подберёт тип визы, проверит каждый документ и проведёт по подаче{v.country ? ` для страны ${v.country}` : ''}. Оставь контакт — мы свяжемся с тобой.
          </Text>

          {leadSent ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ color: colors.accent, fontSize: font.body, fontWeight: '600' }}>✓ Заявка отправлена</Text>
              <Text style={{ color: colors.textMuted, fontSize: font.small, flex: 1 }}>Специалист свяжется с вами.</Text>
            </View>
          ) : leadOpen ? (
            <View style={{ gap: spacing.sm }}>
              <Field
                placeholder="Контакт: email, телефон или @telegram"
                value={contact}
                onChangeText={setContact}
                keyboardType="email-address"
              />
              <Field
                placeholder="Комментарий (необязательно)"
                value={note}
                onChangeText={setNote}
                multiline
                style={{ minHeight: 64, textAlignVertical: 'top' }}
              />
              <Button
                label={leadSending ? 'Отправляем…' : 'Отправить заявку'}
                onPress={submitLead}
                disabled={leadSending || !contact.trim()}
              />
              <Button label="Отмена" variant="ghost" onPress={() => setLeadOpen(false)} />
            </View>
          ) : (
            <>
              <Button label="Оставить заявку на сопровождение" onPress={() => setLeadOpen(true)} />
              <Button label="Посмотреть пакеты" variant="ghost" onPress={goPaywall} />
            </>
          )}
        </View>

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

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      style={{
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: radius.full,
        backgroundColor: active ? colors.primary : colors.surface,
        borderColor: active ? colors.primary : colors.border,
        borderWidth: 1,
      }}
    >
      <Text style={{ color: active ? '#fff' : colors.text, fontSize: font.small, fontWeight: active ? '600' : '400' }}>{label}</Text>
    </TouchableOpacity>
  );
}
