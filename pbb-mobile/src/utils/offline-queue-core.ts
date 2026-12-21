// Inti antrean offline petugas — murni, tanpa AsyncStorage/jaringan,
// supaya bisa diuji dari vitest di root repo.
//
// Satu operasi = satu perubahan status pembayaran yang dibuat di HP.
// Operasi hanya dihapus setelah server mengakui (sukses/duplikat/sudah
// tercapai). Konflik dan error permanen tetap tersimpan dan ditandai,
// tidak pernah dibuang diam-diam dan tidak dikirim ulang otomatis.

export type QueuedPaymentStatus = 'LUNAS' | 'BELUM_LUNAS' | 'TIDAK_TERBIT' | 'SUSPEND';

export interface QueuedPaymentOp {
  clientOpId: string;
  serverUrl: string;
  userId: string;
  taxId: number;
  namaWp: string;
  nop: string;
  status: QueuedPaymentStatus;
  /** Keadaan data saat petugas melihatnya; dasar deteksi konflik di server. */
  baseStatus: string | null;
  baseUpdatedAt: string | null;
  queuedAt: string;
  attempts: number;
  state: 'pending' | 'conflict' | 'error';
  serverStatus?: string;
  serverUpdatedAt?: string;
  lastError?: string;
}

export function createClientOpId(now = Date.now(), random = Math.random()): string {
  return `op-${now.toString(36)}-${Math.floor(random * 0xffffffff).toString(36)}-${Math.floor(
    Math.random() * 0xffffffff
  ).toString(36)}`;
}

/**
 * Tambahkan operasi ke antrean.
 * Bila operasi terakhir untuk WP yang sama belum pernah dicoba kirim
 * (attempts === 0, server pasti belum melihatnya), cukup ganti status
 * tujuannya — kunci idempotensi dan basis konflik tetap yang pertama.
 * Bila sudah pernah dicoba, hasil kiriman sebelumnya tidak pasti, jadi
 * operasi baru ditambahkan terpisah dan dikirim berurutan.
 */
export function enqueueOp(queue: QueuedPaymentOp[], op: QueuedPaymentOp): QueuedPaymentOp[] {
  const lastIndex = queue.map((q) => q.taxId).lastIndexOf(op.taxId);
  const last = lastIndex >= 0 ? queue[lastIndex] : undefined;
  if (
    last &&
    last.state === 'pending' &&
    last.attempts === 0 &&
    last.serverUrl === op.serverUrl &&
    last.userId === op.userId
  ) {
    const next = [...queue];
    next[lastIndex] = { ...last, status: op.status, queuedAt: op.queuedAt };
    return next;
  }
  return [...queue, op];
}

/**
 * Setelah satu operasi diakui server, operasi berikutnya untuk WP yang sama
 * di-rebase ke keadaan server terbaru, supaya perubahan berurutan dari HP
 * yang sama tidak dianggap konflik oleh server.
 */
export function rebaseAfterSync(
  queue: QueuedPaymentOp[],
  taxId: number,
  serverStatus: string | null,
  serverUpdatedAt: string | null
): QueuedPaymentOp[] {
  if (!serverUpdatedAt) return queue;
  return queue.map((op) =>
    op.taxId === taxId && op.state === 'pending'
      ? { ...op, baseStatus: serverStatus ?? op.baseStatus, baseUpdatedAt: serverUpdatedAt }
      : op
  );
}

/** Operasi yang boleh dikirim sekarang: pending, server & petugas yang sama. */
export function isSyncable(op: QueuedPaymentOp, serverUrl: string, userId: string | null): boolean {
  if (op.state !== 'pending') return false;
  if (op.serverUrl.replace(/\/+$/, '') !== serverUrl.replace(/\/+$/, '')) return false;
  // Antrean milik petugas lain di HP yang sama tidak ikut terkirim.
  if (op.userId && userId && op.userId !== userId) return false;
  return true;
}

/** Jeda coba sinkron berikutnya: 15 dtk, naik 2x, mentok 2 menit. */
export function nextSyncDelayMs(attempt: number): number {
  return Math.min(15_000 * 2 ** Math.max(attempt, 0), 120_000);
}

const STATUS_LABEL: Record<string, string> = {
  LUNAS: 'lunas', BELUM_LUNAS: 'belum lunas', TIDAK_TERBIT: 'tidak terbit', SUSPEND: 'sengketa',
};

/** Penjelasan konflik bahasa petugas, bukan istilah server. */
export function conflictExplanation(op: QueuedPaymentOp): string {
  const server = STATUS_LABEL[op.serverStatus || ''] || 'berubah';
  const mine = STATUS_LABEL[op.status] || op.status;
  const sebab = op.serverStatus === 'LUNAS'
    ? 'Kemungkinan sudah dibayar lewat Bapenda, admin, atau petugas lain.'
    : 'Data di server sudah diubah orang lain sejak Anda melihatnya.';
  return `Di server data ini sekarang ${server}, sedangkan perubahan Anda di HP: ${mine}. ${sebab} Pilih terima data server, atau tetap pakai perubahan Anda.`;
}
