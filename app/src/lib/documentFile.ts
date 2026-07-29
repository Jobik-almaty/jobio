// Выбор файла на устройстве и открытие сохранённого документа.
// Файл кодируется в base64 data-URI и хранится в поле fileUrl документа.
// Когда подключим S3/R2 — здесь же делаем upload и кладём в fileUrl настоящую ссылку.
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

export type PickedDocument = {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUri: string;
};

// base64 раздувает файл примерно в 1.34 раза, поэтому 12 МБ превращались в ~16 МБ
// тела и упирались в лимит бэкенда (15 МБ). 8 МБ проходят с запасом.
const MAX_BYTES = 8 * 1024 * 1024;

// Открывает системный выбор файла, читает в base64. null — если отменили.
export async function pickDocument(): Promise<PickedDocument | null> {
  const res = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  if (a.size && a.size > MAX_BYTES) {
    throw new Error('Файл слишком большой (до 8 МБ)');
  }
  const base64 = await FileSystem.readAsStringAsync(a.uri, { encoding: 'base64' });
  const mimeType = a.mimeType ?? 'application/octet-stream';
  return {
    fileName: a.name,
    mimeType,
    sizeBytes: a.size ?? 0,
    dataUri: `data:${mimeType};base64,${base64}`,
  };
}

// Открывает сохранённый документ через системный лист (просмотр/сохранение/печать).
export async function openDocument(doc: { fileName: string; fileUrl: string; mimeType?: string }): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Просмотр недоступен на этом устройстве');
  let uri = doc.fileUrl;
  if (uri.startsWith('data:')) {
    const base64 = uri.slice(uri.indexOf(',') + 1);
    const safeName = doc.fileName.replace(/[^\w.\-]+/g, '_') || 'document';
    uri = FileSystem.cacheDirectory + safeName;
    await FileSystem.writeAsStringAsync(uri, base64, { encoding: 'base64' });
  }
  await Sharing.shareAsync(uri, doc.mimeType ? { mimeType: doc.mimeType } : {});
}
