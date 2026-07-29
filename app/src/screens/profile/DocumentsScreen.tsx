import { useState } from 'react';
import { ActivityIndicator, FlatList, Text, TouchableOpacity, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, ErrorText, Screen, Subtitle, Title } from '../ui';
import { GuideChecklist } from './GuideChecklist';
import { useAuth } from '../../store/auth';
import { getDocuments, getDocument, addDocument, deleteDocument } from '../../api/account';
import { pickDocument, openDocument } from '../../lib/documentFile';
import { documentSteps } from '../../lib/guidance';
import { humanError } from '../../lib/errors';
import { colors, font, spacing } from '../../theme';

const CATEGORIES: { key: string; label: string }[] = [
  { key: 'PASSPORT', label: 'Паспорт' },
  { key: 'DIPLOMA', label: 'Диплом' },
  { key: 'EMPLOYMENT_RECORD', label: 'Трудовая' },
  { key: 'REFERENCE_LETTER', label: 'Рекомендация' },
  { key: 'CERTIFICATE', label: 'Сертификат' },
  { key: 'OTHER', label: 'Другое' },
];

export function DocumentsScreen() {
  const token = useAuth((s) => s.accessToken)!;
  const qc = useQueryClient();
  const docs = useQuery({ queryKey: ['documents'], queryFn: () => getDocuments(token) });

  const [category, setCategory] = useState('PASSPORT');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);

  async function pickAndUpload() {
    setError(''); setUploading(true);
    try {
      const picked = await pickDocument();
      if (!picked) return; // отменили выбор
      await addDocument(token, {
        category,
        fileName: picked.fileName,
        fileUrl: picked.dataUri,
        mimeType: picked.mimeType,
        sizeBytes: picked.sizeBytes,
      });
      qc.invalidateQueries({ queryKey: ['documents'] });
    } catch (e) {
      setError(humanError(e));
    } finally {
      setUploading(false);
    }
  }

  // Содержимого файла нет в списке — подгружаем его в момент открытия.
  async function open(item: { id: string; fileName: string; mimeType?: string }) {
    setError('');
    try {
      const { document } = await getDocument(token, item.id);
      await openDocument(document);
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
      <Subtitle>Загрузи файлы с устройства — паспорт, диплом, сертификаты.</Subtitle>

      <View style={{ gap: 8, paddingTop: 8 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {CATEGORIES.map((c) => (
            <TouchableOpacity
              key={c.key}
              onPress={() => setCategory(c.key)}
              style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: category === c.key ? colors.primary : colors.border }}
            >
              <Text style={{ color: category === c.key ? colors.primary : colors.textMuted, fontSize: font.small }}>{c.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <ErrorText>{error}</ErrorText>
        <Button label={uploading ? 'Загружаю…' : 'Выбрать и загрузить файл'} onPress={pickAndUpload} disabled={uploading} />
      </View>

      {docs.isLoading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 16 }} />
      ) : (
        <FlatList
          data={docs.data?.documents ?? []}
          keyExtractor={(d) => d.id}
          contentContainerStyle={{ gap: spacing.sm, paddingTop: spacing.sm, paddingBottom: 24 }}
          ListHeaderComponent={
            <View style={{ paddingBottom: spacing.sm }}>
              <GuideChecklist
                title="Какие документы собрать"
                subtitle="Рекомендованный пакет. Нажми на пункт — увидишь совет куратора."
                items={documentSteps}
              />
            </View>
          }
          renderItem={({ item }) => (
            <Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: colors.text, fontSize: font.body, flex: 1 }} numberOfLines={1}>{item.fileName}</Text>
                <View style={{ flexDirection: 'row', gap: 14 }}>
                  <TouchableOpacity onPress={() => open(item)}><Text style={{ color: colors.primary }}>Открыть</Text></TouchableOpacity>
                  <TouchableOpacity onPress={() => remove(item.id)}><Text style={{ color: colors.danger }}>Удалить</Text></TouchableOpacity>
                </View>
              </View>
              <Text style={{ color: colors.textMuted, fontSize: font.small }}>
                {CATEGORIES.find((c) => c.key === item.category)?.label ?? item.category}
              </Text>
            </Card>
          )}
          ListEmptyComponent={<Text style={{ color: colors.textMuted, textAlign: 'center', marginTop: 16 }}>Документов пока нет</Text>}
        />
      )}
    </Screen>
  );
}
