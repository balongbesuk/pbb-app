/**
 * Perbandingan identitas kepala halaman Bapenda vs data lokal.
 *
 * Beda nama/alamat bisa berarti mutasi/balik nama yang belum tercatat
 * di desa. Hasilnya hanya TANDA untuk diperiksa admin — data lokal
 * tidak pernah diubah otomatis dari sini. Ambang dibuat longgar agar
 * beda ejaan/gelar/singkatan tidak jadi alarm palsu.
 */

const TITLE_TOKENS = new Set(["H", "HJ", "DRS", "DR", "IR", "ST", "SE", "SH", "SPD", "MPD", "BIN", "BINTI"]);
const ADDRESS_STOPWORDS = new Set([
  "JL", "JALAN", "DS", "DESA", "DUSUN", "RT", "RW", "NO", "NOMOR",
  "KEC", "KECAMATAN", "KAB", "KABUPATEN", "KEL", "KELURAHAN",
]);

export function normalizeTokens(text: string | null | undefined, stopwords?: Set<string>): string[] {
  if (!text) return [];
  return text
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 0 && !(stopwords?.has(token) ?? false));
}

/** Kemiripan token 0..1 (Jaccard); satu pihak memuat pihak lain = 1. */
export function tokenSimilarity(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setA = new Set(a);
  const setB = new Set(b);
  const intersection = [...setA].filter((token) => setB.has(token)).length;
  if (intersection === Math.min(setA.size, setB.size)) return 1;
  const union = new Set([...setA, ...setB]).size;
  return intersection / union;
}

export interface IdentityComparison {
  namaBeda: boolean;
  alamatBeda: boolean;
  namaSimilarity: number | null;
  alamatSimilarity: number | null;
}

export function compareBapendaIdentity({
  namaLokal,
  alamatLokal,
  namaBapenda,
  alamatBapenda,
}: {
  namaLokal: string | null | undefined;
  alamatLokal: string | null | undefined;
  namaBapenda: string | null | undefined;
  alamatBapenda: string | null | undefined;
}): IdentityComparison {
  const namaA = normalizeTokens(namaLokal, TITLE_TOKENS);
  const namaB = normalizeTokens(namaBapenda, TITLE_TOKENS);
  const alamatA = normalizeTokens(alamatLokal, ADDRESS_STOPWORDS);
  const alamatB = normalizeTokens(alamatBapenda, ADDRESS_STOPWORDS);

  const namaSimilarity = namaA.length && namaB.length ? tokenSimilarity(namaA, namaB) : null;
  const alamatSimilarity = alamatA.length && alamatB.length ? tokenSimilarity(alamatA, alamatB) : null;

  return {
    // Nama: kurang dari separuh token sama = beda jauh, layak ditandai.
    namaBeda: namaSimilarity !== null && namaSimilarity < 0.5,
    // Alamat formatnya bebas (Bapenda memuat kelurahan/kecamatan, lokal
    // sering hanya dusun/jalan), jadi ambang lebih longgar.
    alamatBeda: alamatSimilarity !== null && alamatSimilarity < 0.25,
    namaSimilarity,
    alamatSimilarity,
  };
}
