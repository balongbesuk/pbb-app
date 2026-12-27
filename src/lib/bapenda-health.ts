/**
 * Pengaman kesehatan sinkron Bapenda.
 *
 * Setiap run sinkron dicatat sebagai AuditLog action BAPENDA_SYNC_RUN
 * dengan details JSON { outcome, nop, tahun, reason? }. Dari catatan itu
 * circuit breaker diturunkan tanpa tabel/skema baru: bila kegagalan
 * beruntun mencapai ambang, sinkron berhenti sementara (cooldown) agar
 * tidak menghajar server Bapenda yang sedang down / layoutnya berubah.
 * Run yang diblokir breaker tidak memperpanjang cooldown.
 */

export type BapendaRunOutcome =
  | "lunas"
  | "belum_lunas"
  | "sebagian"
  | "tidak_ditemukan"
  | "gagal_koneksi"
  | "gagal_http"
  | "layout_berubah"
  | "diblokir_breaker";

export const BAPENDA_FAILURE_OUTCOMES: ReadonlySet<BapendaRunOutcome> = new Set([
  "gagal_koneksi",
  "gagal_http",
  "layout_berubah",
]);

/** Kegagalan beruntun sebelum breaker membuka. */
export const BAPENDA_BREAKER_THRESHOLD = 5;
/** Lama berhenti sementara setelah kegagalan terakhir (ms). */
export const BAPENDA_BREAKER_COOLDOWN_MS = 10 * 60 * 1000;

export interface BapendaRunRecord {
  outcome: BapendaRunOutcome;
  at: Date;
}

/** Hitung kegagalan beruntun dari run terbaru (urutan terbaru dulu). */
export function consecutiveFailures(runs: BapendaRunRecord[]): number {
  let count = 0;
  for (const run of runs) {
    if (run.outcome === "diblokir_breaker") continue;
    if (!BAPENDA_FAILURE_OUTCOMES.has(run.outcome)) break;
    count += 1;
  }
  return count;
}

export interface CircuitState {
  open: boolean;
  consecutiveFailures: number;
  /** Detik sampai boleh mencoba lagi; 0 bila tertutup. */
  retryAfterSeconds: number;
}

/**
 * Breaker terbuka bila kegagalan beruntun >= ambang DAN kegagalan
 * terakhir masih dalam cooldown. Lewat cooldown, satu percobaan
 * berikutnya dibiarkan lewat (half-open): berhasil menutup breaker,
 * gagal lagi membuka cooldown baru.
 */
export function evaluateCircuit(runs: BapendaRunRecord[], now: Date = new Date()): CircuitState {
  const failures = consecutiveFailures(runs);
  if (failures < BAPENDA_BREAKER_THRESHOLD) {
    return { open: false, consecutiveFailures: failures, retryAfterSeconds: 0 };
  }
  const lastFailure = runs.find((run) => BAPENDA_FAILURE_OUTCOMES.has(run.outcome));
  if (!lastFailure) {
    return { open: false, consecutiveFailures: failures, retryAfterSeconds: 0 };
  }
  const elapsed = now.getTime() - lastFailure.at.getTime();
  if (elapsed >= BAPENDA_BREAKER_COOLDOWN_MS) {
    return { open: false, consecutiveFailures: failures, retryAfterSeconds: 0 };
  }
  return {
    open: true,
    consecutiveFailures: failures,
    retryAfterSeconds: Math.ceil((BAPENDA_BREAKER_COOLDOWN_MS - elapsed) / 1000),
  };
}

/**
 * Peringatan admin hanya saat kegagalan beruntun tepat mencapai ambang
 * (sekali per rentetan), bukan pada setiap kegagalan berikutnya.
 */
export function shouldAlertAdmin(runsAfterFailure: BapendaRunRecord[]): boolean {
  return consecutiveFailures(runsAfterFailure) === BAPENDA_BREAKER_THRESHOLD;
}
