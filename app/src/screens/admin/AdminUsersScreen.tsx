import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import { ErrorText, Field, Screen, Subtitle, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { getAdminUsers, type AdminUserRow } from '../../api/admin';
import { humanError } from '../../lib/errors';
import type { AdminStackParamList } from '../../navigation/types';
import { colors, font, radius, spacing } from '../../theme';

type Props = NativeStackScreenProps<AdminStackParamList, 'AdminUsers'>;

const PAGE_SIZE = 20;

export function AdminUsersScreen({ navigation }: Props) {
  const token = useAuth((s) => s.accessToken)!;
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  // Накопленные страницы: подгрузка «Показать ещё» дописывает сюда.
  const [rows, setRows] = useState<AdminUserRow[]>([]);

  // Ввод дебаунсим, чтобы не дёргать базу на каждое нажатие клавиши.
  const [debouncedQuery, setDebouncedQuery] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 400);
    return () => clearTimeout(t);
  }, [query]);

  // Новый поисковый запрос — начинаем с первой страницы и чистим накопленное,
  // иначе в списке смешались бы результаты старого и нового поиска.
  useEffect(() => {
    setPage(1);
    setRows([]);
  }, [debouncedQuery]);

  const users = useQuery({
    queryKey: ['adminUsers', debouncedQuery, page],
    queryFn: () => getAdminUsers(token, { query: debouncedQuery || undefined, page, pageSize: PAGE_SIZE }),
  });

  // Приклеиваем пришедшую страницу к списку. Ключ запроса включает page,
  // поэтому эффект срабатывает ровно один раз на каждую новую страницу.
  useEffect(() => {
    if (!users.data) return;
    setRows((prev) => (users.data.page === 1 ? users.data.users : [...prev, ...users.data.users]));
  }, [users.data]);

  const total = users.data?.total ?? 0;
  const hasMore = rows.length < total;

  return (
    <Screen>
      <Title>Пользователи</Title>
      <Subtitle>{total > 0 ? `Всего ${total}` : 'Поиск по email'}</Subtitle>
      <Field placeholder="Поиск по email…" value={query} onChangeText={setQuery} autoCapitalize="none" />

      {users.isError ? <ErrorText>{humanError(users.error)}</ErrorText> : null}

      {users.isLoading && rows.length === 0 ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.lg }} />
      ) : (
        <FlatList
          data={rows}
          style={{ flex: 1 }}
          keyExtractor={(u) => u.id}
          contentContainerStyle={{ gap: spacing.sm, paddingTop: spacing.sm, paddingBottom: spacing.lg }}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={s.card}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('AdminUserDetail', { id: item.id })}
            >
              <View style={s.headRow}>
                <Text style={s.email} numberOfLines={1}>{item.email ?? 'без email'}</Text>
                <Text style={s.tier}>{item.tier}</Text>
              </View>
              <Text style={s.meta}>
                Кредиты: {item.credits} по тарифу · {item.purchasedCredits} куплено
              </Text>
              <Text style={s.meta}>
                Регистрация {new Date(item.createdAt).toLocaleDateString('ru-RU')}
                {item.activePackagesCount > 0 ? ` · пакетов активно: ${item.activePackagesCount}` : ''}
                {item.role !== 'USER' ? ` · роль ${item.role}` : ''}
              </Text>
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            users.isError ? null : (
              <Text style={s.empty}>
                {debouncedQuery ? 'По этому email никого не найдено' : 'Пользователей пока нет'}
              </Text>
            )
          }
          ListFooterComponent={
            hasMore ? (
              <TouchableOpacity
                style={s.moreBtn}
                activeOpacity={0.85}
                disabled={users.isFetching}
                onPress={() => setPage((p) => p + 1)}
              >
                <Text style={s.moreText}>{users.isFetching ? 'Загружаю…' : 'Показать ещё'}</Text>
              </TouchableOpacity>
            ) : null
          }
        />
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: 4 },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  email: { color: colors.text, fontSize: font.body, fontWeight: '600', flex: 1 },
  tier: { color: colors.accent, fontSize: font.small, fontWeight: '600' },
  meta: { color: colors.textMuted, fontSize: font.small },
  empty: { color: colors.textMuted, textAlign: 'center', marginTop: spacing.lg },
  moreBtn: { marginTop: spacing.sm, paddingVertical: spacing.md, alignItems: 'center', borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  moreText: { color: colors.text, fontSize: font.body },
});
