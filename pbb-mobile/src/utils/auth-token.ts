import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

// Token petugas disimpan di SecureStore (Keychain/Keystore, terenkripsi),
// bukan AsyncStorage biasa. Token lama dari APK sebelumnya dipindah sekali
// lalu salinan lamanya dihapus.
const SECURE_KEY = 'admin_magic_token';
const LEGACY_KEY = '@admin_magic_token';

export async function getAuthToken(): Promise<string | null> {
  try {
    const token = await SecureStore.getItemAsync(SECURE_KEY);
    if (token) return token;
  } catch {
    // SecureStore tidak tersedia: jangan jatuh ke penyimpanan biasa.
    return null;
  }
  try {
    const legacy = await AsyncStorage.getItem(LEGACY_KEY);
    if (legacy) {
      await SecureStore.setItemAsync(SECURE_KEY, legacy);
      await AsyncStorage.removeItem(LEGACY_KEY);
      return legacy;
    }
  } catch {}
  return null;
}

export async function setAuthToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(SECURE_KEY, token);
  await AsyncStorage.removeItem(LEGACY_KEY).catch(() => {});
}

export async function deleteAuthToken(): Promise<void> {
  await SecureStore.deleteItemAsync(SECURE_KEY).catch(() => {});
  await AsyncStorage.removeItem(LEGACY_KEY).catch(() => {});
}
