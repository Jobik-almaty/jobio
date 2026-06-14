import { useState } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, ErrorText, Field, Screen, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { getFeed, createPost } from '../../api/account';
import { humanError } from '../../lib/errors';
import { colors, font, spacing } from '../../theme';

export function CommunityScreen() {
  const token = useAuth((s) => s.accessToken)!;
  const qc = useQueryClient();
  const feed = useQuery({ queryKey: ['feed'], queryFn: () => getFeed(token) });

  const [composing, setComposing] = useState(false);
  const [country, setCountry] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState('');

  async function submit() {
    setError('');
    try {
      await createPost(token, { country, title, body });
      setCountry(''); setTitle(''); setBody(''); setComposing(false);
      qc.invalidateQueries({ queryKey: ['feed'] });
    } catch (e) {
      setError(humanError(e));
    }
  }

  return (
    <Screen>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Title>Сообщество</Title>
        <Button label={composing ? 'Отмена' : '+ История'} variant="ghost" onPress={() => setComposing((v) => !v)} />
      </View>

      {composing && (
        <View style={{ gap: 8 }}>
          <Field placeholder="Страна (например, Германия)" value={country} onChangeText={setCountry} />
          <Field placeholder="Заголовок" value={title} onChangeText={setTitle} />
          <Field placeholder="Твоя история переезда…" value={body} onChangeText={setBody} multiline />
          <ErrorText>{error}</ErrorText>
          <Button label="Опубликовать" onPress={submit} disabled={!country || !title || !body} />
        </View>
      )}

      {feed.isLoading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
      ) : (
        <FlatList
          data={feed.data?.posts ?? []}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{ gap: spacing.sm, paddingTop: spacing.sm, paddingBottom: 24 }}
          renderItem={({ item }) => (
            <Card>
              <Text style={{ color: colors.text, fontSize: font.h3, fontWeight: '600' }}>{item.title}</Text>
              <Text style={{ color: colors.accent, fontSize: font.small }}>
                {item.country}{item.city ? `, ${item.city}` : ''} · {item.user?.profile?.firstName ?? 'Аноним'}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: font.body, lineHeight: 21 }}>{item.body}</Text>
            </Card>
          )}
          ListEmptyComponent={<Text style={{ color: colors.textMuted, textAlign: 'center', marginTop: 24 }}>Пока историй нет. Будь первым!</Text>}
        />
      )}
    </Screen>
  );
}
