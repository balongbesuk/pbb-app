import { useEffect, useRef } from 'react';
import { Alert, AppState } from 'react-native';
import * as Updates from 'expo-updates';

/**
 * Pembaruan OTA (EAS Update): perubahan JS/tampilan dikirim lewat internet
 * tanpa build APK ulang. Dicek saat aplikasi dibuka dan setiap kembali ke
 * depan; bila ada versi baru, diunduh lalu petugas ditawari restart.
 * Gagal cek/unduh (offline dsb.) diam saja — aplikasi tetap jalan versi lama.
 *
 * Syarat agar update sampai: APK terpasang harus dibangun dengan
 * expo-updates + channel yang sama (production) dan runtimeVersion sama
 * (policy appVersion = versi di app.json). Lihat README "Pembaruan OTA".
 */
export function useOtaUpdates() {
  const checkingRef = useRef(false);
  const promptedRef = useRef(false);

  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;

    const check = async () => {
      if (checkingRef.current || promptedRef.current) return;
      checkingRef.current = true;
      try {
        const result = await Updates.checkForUpdateAsync();
        if (!result.isAvailable) return;
        await Updates.fetchUpdateAsync();
        promptedRef.current = true;
        Alert.alert(
          'Pembaruan tersedia',
          'Versi baru aplikasi petugas sudah diunduh. Restart sekarang untuk memakainya? Antrean offline tetap tersimpan.',
          [
            { text: 'Nanti', style: 'cancel' },
            {
              text: 'Restart sekarang',
              onPress: () => {
                Updates.reloadAsync().catch(() => {});
              },
            },
          ],
        );
      } catch {
        // Offline / server update tak terjangkau: abaikan, coba lagi nanti.
      } finally {
        checkingRef.current = false;
      }
    };

    check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => subscription.remove();
  }, []);
}
