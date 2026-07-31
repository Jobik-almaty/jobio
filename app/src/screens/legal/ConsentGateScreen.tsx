// Экран-заслон: аккаунт есть, но согласий под текущей редакцией документов нет.
// Так выглядит вход для тех, кто зарегистрировался до появления согласий (57 таких
// аккаунтов на 31.07.2026), и для всех, когда текст документа обновится.
//
// Почему заслон, а не баннер: по закону РК обработка без согласия незаконна, а войдя
// в приложение, человек сразу отдаёт данные в профиль, чат и подбор вакансий. Значит
// решение принимается ДО того, как что-то заработало, и «потом напомним» тут нельзя.
import { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Checkbox, ErrorText, Screen, Subtitle, Title } from '../ui';
import { LegalScreenBody } from './LegalScreen';
import { useAuth } from '../../store/auth';
import { getConsents, acceptConsent, type ConsentKind } from '../../api/legal';
import { humanError } from '../../lib/errors';
import type { LegalDocKey } from '../../lib/legalText';
import { colors, font, spacing } from '../../theme';

const DOC_OF: Record<ConsentKind, LegalDocKey> = {
  PERSONAL_DATA: 'personalData',
  CROSS_BORDER: 'crossBorder',
};

export function ConsentGateScreen() {
  const token = useAuth((s) => s.accessToken)!;
  const signOut = useAuth((s) => s.signOut);
  const qc = useQueryClient();

  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [openDoc, setOpenDoc] = useState<LegalDocKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const q = useQuery({ queryKey: ['consents'], queryFn: () => getConsents(token) });

  if (q.isLoading || !q.data) return <Screen><ActivityIndicator color={colors.primary} /></Screen>;
  const pending = q.data.pending;

  // Читать документ можно прямо здесь: уводить на другой экран из заслона некуда,
  // стек навигации на этом шаге ещё не собран.
  if (openDoc) {
    return (
      <Screen>
        <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: 24 }}>
          <LegalScreenBody doc={openDoc} />
          <Button label="Назад к согласиям" variant="ghost" onPress={() => setOpenDoc(null)} />
        </ScrollView>
      </Screen>
    );
  }

  async function accept() {
    setBusy(true);
    setError('');
    try {
      // Каждый вид — отдельным запросом: согласия по закону самостоятельные, и в базе
      // должны лежать двумя записями со своими версиями документов.
      for (const kind of pending) await acceptConsent(token, kind);
      // Заслон снимается, когда сервер перестанет возвращать pending — перечитываем его,
      // а не переключаем экран локальным флагом.
      await qc.invalidateQueries({ queryKey: ['consents'] });
    } catch (e) {
      setError(humanError(e));
    } finally {
      setBusy(false);
    }
  }

  const canSubmit = pending.every((k) => checked[k]) && !busy;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: 24 }}>
        <Title>Обновились условия</Title>
        <Subtitle>
          Чтобы продолжить, подтвердите согласия. Мы обязаны получить их прямо и отдельно —
          этого требует закон Республики Казахстан о персональных данных.
        </Subtitle>

        {pending.includes('PERSONAL_DATA') && (
          <Checkbox
            checked={!!checked.PERSONAL_DATA}
            onToggle={() => setChecked((c) => ({ ...c, PERSONAL_DATA: !c.PERSONAL_DATA }))}
          >
            <Text style={{ color: colors.text, fontSize: font.small, lineHeight: 19 }}>
              Я согласен на сбор и обработку моих персональных данных.{' '}
              <Text style={{ color: colors.primary }} onPress={() => setOpenDoc('personalData')}>
                Условия
              </Text>
            </Text>
          </Checkbox>
        )}

        {pending.includes('CROSS_BORDER') && (
          <Checkbox
            checked={!!checked.CROSS_BORDER}
            onToggle={() => setChecked((c) => ({ ...c, CROSS_BORDER: !c.CROSS_BORDER }))}
          >
            <Text style={{ color: colors.text, fontSize: font.small, lineHeight: 19 }}>
              Я согласен на передачу данных за границу для работы ИИ-ассистента.{' '}
              <Text style={{ color: colors.primary }} onPress={() => setOpenDoc('crossBorder')}>
                Условия
              </Text>
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: font.small, lineHeight: 18, marginTop: 2 }}>
              Данные профиля и переписки обрабатываются Anthropic (США). Без этого Джобик работать не сможет.
            </Text>
          </Checkbox>
        )}

        <Text
          style={{ color: colors.textMuted, fontSize: font.small, textDecorationLine: 'underline' }}
          onPress={() => setOpenDoc('privacy')}
        >
          Политика конфиденциальности
        </Text>

        <ErrorText>{error}</ErrorText>
        <Button label={busy ? 'Сохраняю…' : 'Принять и продолжить'} onPress={accept} disabled={!canSubmit} />

        <View style={{ gap: 4 }}>
          <Button label="Выйти" variant="ghost" onPress={() => signOut()} />
          <Text style={{ color: colors.textMuted, fontSize: font.small, lineHeight: 18, textAlign: 'center' }}>
            Аккаунт и данные остаются на месте — вернуться и принять условия можно в любой момент.
            Удалить аккаунт полностью можно в профиле после входа.
          </Text>
        </View>
      </ScrollView>
    </Screen>
  );
}
