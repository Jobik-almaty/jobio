// Безопасное хранение токенов (Keychain на iOS / Keystore на Android).
// В браузере SecureStore недоступен — используем localStorage (стандарт для веба).
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const ACCESS = 'jobio.accessToken';
const REFRESH = 'jobio.refreshToken';

const isWeb = Platform.OS === 'web';

export async function saveTokens(accessToken: string, refreshToken: string): Promise<void> {
  if (isWeb) {
    localStorage.setItem(ACCESS, accessToken);
    localStorage.setItem(REFRESH, refreshToken);
    return;
  }
  await SecureStore.setItemAsync(ACCESS, accessToken);
  await SecureStore.setItemAsync(REFRESH, refreshToken);
}

export async function getAccessToken(): Promise<string | null> {
  if (isWeb) return localStorage.getItem(ACCESS);
  return SecureStore.getItemAsync(ACCESS);
}

export async function getRefreshToken(): Promise<string | null> {
  if (isWeb) return localStorage.getItem(REFRESH);
  return SecureStore.getItemAsync(REFRESH);
}

export async function clearTokens(): Promise<void> {
  if (isWeb) {
    localStorage.removeItem(ACCESS);
    localStorage.removeItem(REFRESH);
    return;
  }
  await SecureStore.deleteItemAsync(ACCESS);
  await SecureStore.deleteItemAsync(REFRESH);
}
