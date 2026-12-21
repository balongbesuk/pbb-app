import AsyncStorage from '@react-native-async-storage/async-storage';
import { authenticatedFetch } from './server';
import {
  isCacheFor,
  patchCachedTaxpayer,
  type CachedTaxpayer,
  type RegionCache,
} from './region-cache-core';

export type { CachedTaxpayer, RegionCache } from './region-cache-core';
export { cacheAgeLabel, filterTaxpayers, isCacheStale } from './region-cache-core';

const STORAGE_KEY = '@region_cache_v1';
const PAGE_LIMIT = 100;
const MAX_PAGES = 200; // pengaman: 20.000 WP, jauh di atas wilayah petugas

export async function loadRegionCache(
  serverUrl: string,
  userId: string,
  tahun: number
): Promise<RegionCache | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    const cache = raw ? (JSON.parse(raw) as RegionCache) : null;
    return isCacheFor(cache, serverUrl, userId, tahun) ? cache : null;
  } catch {
    return null;
  }
}

async function saveRegionCache(cache: RegionCache): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
}

/**
 * Unduh seluruh daftar WP wilayah petugas (server membatasi PENARIK ke
 * wilayahnya sendiri) memakai endpoint lama yang sama dengan APK lama.
 */
export async function downloadRegionCache(
  serverUrl: string,
  userId: string,
  tahun: number
): Promise<RegionCache> {
  const taxpayers: CachedTaxpayer[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const params = new URLSearchParams({
      tahun: String(tahun),
      page: String(page),
      limit: String(PAGE_LIMIT),
    });
    const res = await authenticatedFetch(
      serverUrl,
      `/api/mobile/officer/taxpayers?${params.toString()}`
    );
    if (!res.ok) throw new Error(`Server menolak unduhan data wilayah (HTTP ${res.status}).`);
    const data = await res.json();
    if (!data.success || !Array.isArray(data.data)) {
      throw new Error('Data wilayah dari server tidak terbaca.');
    }
    taxpayers.push(...data.data);
    if (!data.hasMore) break;
    if (page === MAX_PAGES) throw new Error('Data wilayah terlalu besar untuk diunduh.');
  }
  const cache: RegionCache = {
    serverUrl: serverUrl.replace(/\/+$/, ''),
    userId: String(userId || ''),
    tahun,
    downloadedAt: new Date().toISOString(),
    taxpayers,
  };
  await saveRegionCache(cache);
  return cache;
}

/** Perbarui satu WP di cache (setelah tandai lunas/sinkron) bila cache cocok. */
export async function patchRegionCacheTaxpayer(
  serverUrl: string,
  userId: string,
  tahun: number,
  updated: CachedTaxpayer
): Promise<void> {
  const cache = await loadRegionCache(serverUrl, userId, tahun);
  if (!cache) return;
  await saveRegionCache(patchCachedTaxpayer(cache, updated));
}

/** Hapus cache wilayah — wajib saat logout/ganti petugas. */
export async function clearRegionCache(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
}
