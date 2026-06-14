import { useState } from 'react';
import { ActivityIndicator, FlatList, Text, TouchableOpacity, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, ErrorText, Field, Screen, Subtitle, Title } from '../ui';
import { useAuth } from '../../store/auth';
import { getDocuments, addDocument, deleteDocument } from '../../api/account';
import { humanError } from '../../lib/errors';
import { colors, font, spacing } from '../../theme';

const CATEGORIES = ['PASSPORT', 'DIPLOMA', 'EMPLOYMENT_RECORD', 'REFERENCE_LETTER', 'CERTIFICATE', 'OTHER'];

export function DocumentsScreen() {
  const token = useAuth((s) => s.accessToken)!;
  const qc = useQueryClient();
  const docs = useQuery({ queryKey: ['documents'], queryFn: () => getDocuments(token) });

  const [fileName, setFileName] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [category, setCategory] = useState('PASSPORT');
  const [error, setError] = useState('');

  async function add() {
    setError('');
    try {
      await addDocument(token, { category, fileName, fileUrl });
      setFileName(''); setFileUrl('');
      qc.invalidateQueries({ queryKey: ['documents'] });
    } catch (e) {
      setError(humanError(e));
    }
  }
  async function remove(id: string) {
    await deleteDocument(token, id);
    qc.invalidateQueries({ queryKey: ['documents'] });
  }

  return (
    <Screen>
      <Title>Документы</Title>
      <Subtitle>Метаданные документов. Реальная зашифрованная загрузка файлов — следующий шаг.</Subtitle>

      <View style={{ gap: 8, paddingTop: 8 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {CATEGORIES.map((c) => (
            <TouchableOpacity key={c} onPress={() => setCategory(c)}>
              <Text style={{ color: category === c ? colors.primary : colors.textMuted, fontSize: font.small, fontWeight: category === c ? '700' : '400' }}>{c}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Field placeholder="Название файла" value={fileName} onChangeText={setFileName} />
        <Field placeholder="https://ссылка-на-файл" value={fileUrl} onChangeText={setFileUrl} autoCapitalize="none" />
        <ErrorText>{error}</ErrorText>
        <Button label="Добавить" onPress={add} disabled={!fileName || !fileUrl} />
      </View>

      {docs.isLoading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 16 }} />
      ) : (
        <FlatList
          data={docs.data?.documents ?? []}
          keyExtractor={(d) => d.id}
          contentContainerStyle={{ gap: spacing.sm, paddingTop: spacing.sm, paddingBottom: 24 }}
          renderItem={({ item }) => (
            <Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: colors.text, fontSize: font.body }}>{item.fileName}</Text>
                <TouchableOpacity onPress={() => remove(item.id)}><Text style={{ color: colors.danger }}>Удалить</Text></TouchableOpacity>
              </View>
              <Text style={{ color: colors.textMuted, fontSize: font.small }}>{item.category}</Text>
            </Card>
          )}
          ListEmptyComponent={<Text style={{ color: colors.textMuted, textAlign: 'center', marginTop: 16 }}>Документов пока нет</Text>}
        />
      )}
    </Screen>
  );
}
