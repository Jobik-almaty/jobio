import { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, Screen, Subtitle, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { getPackages, buyPackage } from '../../api/account';
import { humanError } from '../../lib/errors';
import { colors, font, radius, spacing } from '../../theme';

export function PaywallScreen() {
  const token = useAuth((s) => s.accessToken)!;
  const qc = useQueryClient();
  const pkgs = useQuery({ queryKey: ['packages'], queryFn: () => getPackages(token) });
  const [country, setCountry] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  if (pkgs.isLoading || !pkgs.data) return <Screen><ActivityIndicator color={colors.primary} /></Screen>;
  const { plans, countries, active } = pkgs.data;
  const activeCodes = new Set(active.map((a) => a.country));

  async function buy(months: number) {
    if (!country) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await buyPackage(token, country, months);
      qc.invalidateQueries({ queryKey: ['packages'] });
      qc.invalidateQueries({ queryKey: ['credits'] });
      setNotice(`Пакет активирован, начислено ${res.creditsAdded} кредитов.`);
    } catch (e) {
      // Раньше ошибка проглатывалась: кнопка просто переставала мигать,
      // и пользователь не понимал, купил он доступ или нет.
      setError(humanError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: 24 }}>
        <Title>Доступ по стране</Title>
        <Subtitle>Выбери страну и срок. Доступ открывает вакансии, визовое сопровождение, CV под страну и помощь кураторов.</Subtitle>

        {active.length > 0 && (
          <Card>
            <Text style={{ color: colors.accent, fontSize: font.small, fontWeight: '600' }}>Активные пакеты</Text>
            {active.map((a) => {
              const c = countries.find((x) => x.code === a.country);
              return (
                <Text key={a.id} style={{ color: colors.text, fontSize: font.small }}>
                  {c?.flag} {c?.name ?? a.country} · до {new Date(a.expiresAt).toLocaleDateString('ru-RU')}
                </Text>
              );
            })}
          </Card>
        )}

        {/* Выбор страны */}
        <Subtitle>1. Страна</Subtitle>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
          {countries.map((c) => {
            const sel = c.code === country;
            return (
              <TouchableOpacity
                key={c.code}
                onPress={() => setCountry(c.code)}
                activeOpacity={0.85}
                style={[chip, sel && chipActive, activeCodes.has(c.code) && { borderColor: colors.accent }]}
              >
                <Text style={{ color: sel ? '#fff' : colors.text, fontSize: font.small, fontWeight: sel ? '600' : '400' }}>
                  {c.flag} {c.name}{activeCodes.has(c.code) ? ' ✓' : ''}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Тарифы-сроки со спец-ценой */}
        <Subtitle>2. Срок доступа</Subtitle>
        {!!error && (
          <Text style={{ color: colors.danger, fontSize: font.small }}>{error}</Text>
        )}
        {!!notice && (
          <Text style={{ color: colors.accent, fontSize: font.small }}>{notice}</Text>
        )}
        {plans.map((p) => (
          <Card key={p.months}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: colors.text, fontSize: font.h3, fontWeight: '700' }}>{p.label}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                {p.oldPriceUsd != null && (
                  <Text style={{ color: colors.textMuted, fontSize: font.small, textDecorationLine: 'line-through' }}>${p.oldPriceUsd}</Text>
                )}
                <Text style={{ color: colors.accent, fontSize: font.h3, fontWeight: '700' }}>${p.priceUsd}</Text>
              </View>
            </View>
            <Text style={{ color: colors.textMuted, fontSize: font.small }}>+{p.credits} кредитов ИИ в подарок</Text>
            <Button
              label={busy ? 'Покупка…' : country ? 'Купить' : 'Сначала выбери страну'}
              onPress={() => buy(p.months)}
              disabled={!country || busy}
              variant={country ? 'primary' : 'ghost'}
            />
          </Card>
        ))}

        {/* Блок про защиту от перепродажи доступа */}
        <View style={{ backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: spacing.md, gap: 6 }}>
          <Text style={{ color: colors.text, fontSize: font.small, fontWeight: '600' }}>🔒 Доступ персональный</Text>
          <Text style={{ color: colors.textMuted, fontSize: font.small, lineHeight: 19 }}>
            Пакет привязан к твоему аккаунту. Сопровождение, документы и помощь кураторов работают только для владельца —
            нельзя купить один доступ и трудоустроить через него несколько человек.
          </Text>
        </View>

        <Subtitle>Оплата в проде — через App Store / Google Play. Здесь покупка для демо.</Subtitle>
      </ScrollView>
    </Screen>
  );
}

const chip = { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.full, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 } as const;
const chipActive = { backgroundColor: colors.primary, borderColor: colors.primary } as const;
