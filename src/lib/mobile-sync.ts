// Logika sinkron antrean offline petugas (Android).
//
// Setiap perubahan status dari HP membawa:
// - clientOpId: kunci idempotensi. Kirim ulang (mis. respons hilang di jalan)
//   tidak menerapkan perubahan dua kali dan tidak mengirim notifikasi ulang.
// - baseUpdatedAt/baseStatus: keadaan data saat petugas melihatnya di HP.
//   Bila server sudah berubah sejak itu (petugas lain, admin web, atau
//   sinkron Bapenda) dan status tujuan belum tercapai, server menolak
//   dengan konflik — antrean lama tidak boleh menimpa data yang lebih baru,
//   terutama tidak boleh menurunkan LUNAS menjadi BELUM_LUNAS.

export type SyncDecision = "apply" | "already" | "conflict";

export function decideStatusSync(input: {
  currentStatus: string;
  currentUpdatedAt: Date;
  desiredStatus: string;
  baseStatus?: string | null;
  baseUpdatedAt?: Date | null;
}): SyncDecision {
  // Tujuan sudah tercapai (oleh siapa pun): sukses idempoten, jangan ubah apa-apa.
  if (input.currentStatus === input.desiredStatus) return "already";

  if (input.baseStatus && input.currentStatus !== input.baseStatus) {
    return "conflict";
  }
  if (
    input.baseUpdatedAt &&
    Math.abs(input.currentUpdatedAt.getTime() - input.baseUpdatedAt.getTime()) > 1000
  ) {
    return "conflict";
  }
  return "apply";
}

export function isValidClientOpId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{8,128}$/.test(value);
}

export function parseIsoDate(value: unknown): Date | null {
  if (typeof value !== "string" || !value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Tanggal bayar dari antrean offline: pakai waktu petugas menandai di
 * lapangan bila masuk akal (tidak di masa depan, tidak lebih dari 30 hari
 * lalu — jam HP bisa salah), selain itu waktu server menerima sinkron.
 */
export function resolveTanggalBayar(queuedAt: Date | null, now: Date): Date {
  if (!queuedAt) return now;
  const ageMs = now.getTime() - queuedAt.getTime();
  if (ageMs < -5 * 60_000 || ageMs > 30 * 24 * 60 * 60_000) return now;
  return queuedAt;
}
