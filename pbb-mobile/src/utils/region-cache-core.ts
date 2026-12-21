// Inti cache data wilayah offline — murni, tanpa AsyncStorage/jaringan,
// agar bisa diuji vitest dari root repo (pola offline-queue-core).

export interface CachedTaxpayer {
  id: number;
  nop?: string;
  namaWp?: string;
  alamatObjek?: string;
  ketetapan?: number;
  pembayaran?: number;
  sisaTagihan?: number;
  tanggalBayar?: string | null;
  tahun?: number;
  paymentStatus?: string;
  updatedAt?: string;
  rt?: string | null;
  rw?: string | null;
  dusun?: string | null;
  [key: string]: unknown;
}

export interface RegionCache {
  serverUrl: string;
  userId: string;
  tahun: number;
  downloadedAt: string;
  taxpayers: CachedTaxpayer[];
}

export const normalizeUrl = (url: string) => (url || '').replace(/\/+$/, '');

export function isCacheFor(
  cache: RegionCache | null,
  serverUrl: string,
  userId: string,
  tahun: number
): cache is RegionCache {
  return Boolean(
    cache &&
      normalizeUrl(cache.serverUrl) === normalizeUrl(serverUrl) &&
      String(cache.userId) === String(userId || '') &&
      Number(cache.tahun) === Number(tahun) &&
      Array.isArray(cache.taxpayers)
  );
}

/** Cari/filter lokal: nama, NOP, alamat, dusun. Belum lunas di atas. */
export function filterTaxpayers(
  taxpayers: CachedTaxpayer[],
  search: string,
  unpaidOnly: boolean
): CachedTaxpayer[] {
  const q = search.trim().toLowerCase();
  const digits = q.replace(/\D/g, '');
  return taxpayers
    .filter((wp) => {
      if (unpaidOnly && wp.paymentStatus === 'LUNAS') return false;
      if (!q) return true;
      const hay = `${wp.namaWp || ''} ${wp.alamatObjek || ''} ${wp.dusun || ''}`.toLowerCase();
      const nopDigits = String(wp.nop || '').replace(/\D/g, '');
      return hay.includes(q) || (digits.length >= 3 && nopDigits.includes(digits));
    })
    .slice()
    .sort((a, b) => {
      const aLunas = a.paymentStatus === 'LUNAS' ? 1 : 0;
      const bLunas = b.paymentStatus === 'LUNAS' ? 1 : 0;
      if (aLunas !== bLunas) return aLunas - bLunas;
      return String(a.namaWp || '').localeCompare(String(b.namaWp || ''));
    });
}

/** Terapkan perubahan satu WP ke cache (optimistis/sinkron) tanpa unduh ulang. */
export function patchCachedTaxpayer(
  cache: RegionCache,
  updated: CachedTaxpayer
): RegionCache {
  return {
    ...cache,
    taxpayers: cache.taxpayers.map((wp) =>
      wp.id === updated.id ? { ...wp, ...updated } : wp
    ),
  };
}

export function cacheAgeLabel(downloadedAt: string, now = new Date()): string {
  const at = new Date(downloadedAt);
  if (Number.isNaN(at.getTime())) return 'Data wilayah tersimpan di HP';
  const time = at.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  const sameDay = at.toDateString() === now.toDateString();
  if (sameDay) return `Data wilayah per ${time} hari ini`;
  const date = at.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  return `Data wilayah per ${date} ${time} — unduh ulang bila ada sinyal`;
}

export function isCacheStale(downloadedAt: string, now = new Date()): boolean {
  const at = new Date(downloadedAt).getTime();
  return Number.isNaN(at) || now.getTime() - at > 24 * 60 * 60 * 1000;
}
