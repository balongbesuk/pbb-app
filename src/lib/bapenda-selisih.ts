/**
 * Laporan selisih ketetapan Bapenda vs lokal (saran 4).
 *
 * Sinkron mencatat selisih sebagai audit terstruktur
 * (BAPENDA_KETETAPAN_SELISIH, details JSON). Admin menindaklanjuti dari
 * halaman /selisih-ketetapan: "samakan ke Bapenda" mengubah ketetapan
 * lokal, "abaikan" menutup temuan tanpa mengubah data. Keputusan dicatat
 * sebagai audit BAPENDA_SELISIH_RESOLUSI yang menunjuk id temuan, jadi
 * tidak perlu skema/tabel baru dan jejaknya utuh di audit log.
 */

export const SELISIH_ACTION = "BAPENDA_KETETAPAN_SELISIH";
export const SELISIH_RESOLUSI_ACTION = "BAPENDA_SELISIH_RESOLUSI";

export interface SelisihKetetapan {
  id: string;
  nop: string;
  tahun: number;
  namaWp: string;
  ketetapanBapenda: number;
  ketetapanLokal: number;
  selisih: number;
  recordIds: number[];
  createdAt: Date;
}

export type KeputusanSelisih = "disamakan" | "diabaikan";

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Baca details JSON satu audit selisih; null bila rusak/bukan selisih. */
export function parseSelisihDetails(
  id: string,
  details: string | null,
  createdAt: Date
): SelisihKetetapan | null {
  if (!details) return null;
  try {
    const raw = JSON.parse(details) as Record<string, unknown>;
    const nop = typeof raw.nop === "string" ? raw.nop.replace(/\D/g, "") : "";
    if (nop.length !== 18) return null;
    if (!isFiniteNumber(raw.tahun)) return null;
    if (!isFiniteNumber(raw.ketetapanBapenda) || !isFiniteNumber(raw.ketetapanLokal)) return null;
    if (raw.ketetapanBapenda === raw.ketetapanLokal) return null;
    const recordIds = Array.isArray(raw.recordIds)
      ? raw.recordIds.filter((value): value is number => isFiniteNumber(value))
      : [];
    return {
      id,
      nop,
      tahun: raw.tahun,
      namaWp: typeof raw.namaWp === "string" ? raw.namaWp : "",
      ketetapanBapenda: raw.ketetapanBapenda,
      ketetapanLokal: raw.ketetapanLokal,
      selisih: raw.ketetapanBapenda - raw.ketetapanLokal,
      recordIds,
      createdAt,
    };
  } catch {
    return null;
  }
}

/** Baca details JSON satu audit resolusi; null bila rusak. */
export function parseResolusiDetails(
  details: string | null
): { selisihId: string; keputusan: KeputusanSelisih } | null {
  if (!details) return null;
  try {
    const raw = JSON.parse(details) as Record<string, unknown>;
    if (typeof raw.selisihId !== "string" || !raw.selisihId) return null;
    if (raw.keputusan !== "disamakan" && raw.keputusan !== "diabaikan") return null;
    return { selisihId: raw.selisihId, keputusan: raw.keputusan };
  } catch {
    return null;
  }
}

/**
 * Daftar temuan yang masih menunggu keputusan: temuan terbaru per
 * NOP+tahun, yang belum punya resolusi. `entries` diasumsikan urut
 * terbaru dulu (seperti hasil query audit).
 */
export function buildPendingSelisih(
  entries: SelisihKetetapan[],
  resolvedIds: ReadonlySet<string>
): SelisihKetetapan[] {
  const seen = new Set<string>();
  const pending: SelisihKetetapan[] = [];
  for (const entry of entries) {
    const key = `${entry.nop}:${entry.tahun}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (resolvedIds.has(entry.id)) continue;
    pending.push(entry);
  }
  return pending;
}

/**
 * Selisih yang persis sama (NOP, tahun, kedua nominal) tidak dicatat
 * ulang — termasuk yang sudah diabaikan admin, agar sinkron berikutnya
 * tidak membuka lagi temuan yang sama. Nominal berubah = temuan baru.
 */
export function isDuplicateSelisih(
  existing: SelisihKetetapan[],
  candidate: Pick<SelisihKetetapan, "nop" | "tahun" | "ketetapanBapenda" | "ketetapanLokal">
): boolean {
  return existing.some(
    (entry) =>
      entry.nop === candidate.nop &&
      entry.tahun === candidate.tahun &&
      entry.ketetapanBapenda === candidate.ketetapanBapenda &&
      entry.ketetapanLokal === candidate.ketetapanLokal
  );
}

export interface CurrentRecordForSelisih {
  id: number;
  ketetapan: number;
  paymentStatus: string;
}

export type SamakanPlan =
  | { ok: true; recordId: number; ketetapanBaru: number; sisaTagihanBaru: number }
  | { ok: false; reason: string };

/**
 * Rencana "samakan ke Bapenda" yang aman:
 * - hanya untuk satu data lokal (data ganda per NOP+tahun tidak jelas
 *   pembagian nominalnya, admin periksa manual);
 * - data lokal harus masih sama seperti saat temuan dicatat (bila sudah
 *   berubah karena impor/edit, temuan basi — jangan timpa);
 * - sisa tagihan mengikuti konvensi aplikasi: LUNAS = 0, selain itu
 *   sebesar ketetapan.
 */
export function planSamakanSelisih(
  entry: SelisihKetetapan,
  currentRecords: CurrentRecordForSelisih[]
): SamakanPlan {
  if (currentRecords.length === 0) {
    return { ok: false, reason: "Data lokal temuan ini sudah tidak ada." };
  }
  if (currentRecords.length > 1) {
    return {
      ok: false,
      reason: `Ada ${currentRecords.length} data lokal untuk NOP+tahun ini; pembagian ketetapannya tidak jelas, periksa manual di Data Pajak.`,
    };
  }
  const record = currentRecords[0];
  if (record.ketetapan === entry.ketetapanBapenda) {
    return { ok: false, reason: "Ketetapan lokal sudah sama dengan Bapenda." };
  }
  if (record.ketetapan !== entry.ketetapanLokal) {
    return {
      ok: false,
      reason: `Ketetapan lokal sudah berubah sejak temuan dicatat (sekarang Rp${record.ketetapan.toLocaleString("id-ID")}); sinkron ulang untuk temuan terbaru.`,
    };
  }
  return {
    ok: true,
    recordId: record.id,
    ketetapanBaru: entry.ketetapanBapenda,
    sisaTagihanBaru: record.paymentStatus === "LUNAS" ? 0 : entry.ketetapanBapenda,
  };
}
