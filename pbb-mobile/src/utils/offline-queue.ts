import AsyncStorage from '@react-native-async-storage/async-storage';
import { authenticatedFetch } from './server';
import {
  createClientOpId,
  enqueueOp,
  isSyncable,
  nextSyncDelayMs,
  rebaseAfterSync,
  type QueuedPaymentOp,
  type QueuedPaymentStatus,
} from './offline-queue-core';

export type { QueuedPaymentOp, QueuedPaymentStatus } from './offline-queue-core';

const STORAGE_KEY = '@offline_payment_queue_v1';
const SYNC_TIMEOUT_MS = 15_000;

type Listener = (queue: QueuedPaymentOp[]) => void;
const listeners = new Set<Listener>();

export function subscribeOfflineQueue(listener: Listener): () => void {
  listeners.add(listener);
  loadQueue().then(listener).catch(() => {});
  return () => listeners.delete(listener);
}

async function loadQueue(): Promise<QueuedPaymentOp[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveQueue(queue: QueuedPaymentOp[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
  listeners.forEach((listener) => listener(queue));
}

export async function getOfflineQueue(): Promise<QueuedPaymentOp[]> {
  return loadQueue();
}

/** Simpan perubahan status ke antrean HP. Selalu berhasil offline. */
export async function enqueuePaymentChange(input: {
  serverUrl: string;
  userId: string;
  taxpayer: { id: number; namaWp?: string; nop?: string; paymentStatus?: string; updatedAt?: string };
  status: QueuedPaymentStatus;
}): Promise<QueuedPaymentOp> {
  const op: QueuedPaymentOp = {
    clientOpId: createClientOpId(),
    serverUrl: input.serverUrl.replace(/\/+$/, ''),
    userId: input.userId || '',
    taxId: input.taxpayer.id,
    namaWp: input.taxpayer.namaWp || '',
    nop: input.taxpayer.nop || '',
    status: input.status,
    baseStatus: input.taxpayer.paymentStatus || null,
    baseUpdatedAt: input.taxpayer.updatedAt || null,
    queuedAt: new Date().toISOString(),
    attempts: 0,
    state: 'pending',
  };
  const queue = enqueueOp(await loadQueue(), op);
  await saveQueue(queue);
  // Kembalikan operasi yang benar-benar tersimpan (bisa hasil gabungan).
  return queue.filter((q) => q.taxId === op.taxId).slice(-1)[0] || op;
}

export interface SyncOutcome {
  clientOpId: string;
  taxId: number;
  outcome: 'synced' | 'queued' | 'conflict' | 'error';
  data?: any;
  message?: string;
}

export interface SyncSummary {
  synced: number;
  conflicts: number;
  remaining: number;
  outcomes: SyncOutcome[];
}

let syncInFlight: Promise<SyncSummary> | null = null;

/**
 * Kirim antrean berurutan (FIFO). Berhenti pada kegagalan jaringan/server
 * agar urutan terjaga; operasi berikutnya dicoba lagi pada pemicu sinkron
 * berikutnya (aplikasi dibuka/kembali ke depan, tombol sinkron, perubahan
 * baru). Konflik ditandai dan dilewati, tidak dikirim ulang otomatis.
 */
export function syncOfflineQueue(serverUrl: string): Promise<SyncSummary> {
  if (syncInFlight) return syncInFlight;
  syncInFlight = doSync(serverUrl).finally(() => {
    syncInFlight = null;
  });
  return syncInFlight;
}

async function currentUserId(): Promise<string | null> {
  try {
    const raw = await AsyncStorage.getItem('@auth_user');
    return raw ? String(JSON.parse(raw)?.id || '') || null : null;
  } catch {
    return null;
  }
}

async function doSync(serverUrl: string): Promise<SyncSummary> {
  const outcomes: SyncOutcome[] = [];
  let synced = 0;
  let conflicts = 0;
  const userId = await currentUserId();
  let queue = await loadQueue();

  for (const snapshot of [...queue]) {
    const op = queue.find((q) => q.clientOpId === snapshot.clientOpId);
    if (!op || !isSyncable(op, serverUrl, userId)) continue;

    let response: Response;
    try {
      response = await Promise.race([
        authenticatedFetch(serverUrl, '/api/mobile/officer/taxpayers/status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            taxId: op.taxId,
            status: op.status,
            clientOpId: op.clientOpId,
            baseStatus: op.baseStatus,
            baseUpdatedAt: op.baseUpdatedAt,
            queuedAt: op.queuedAt,
          }),
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('timeout')), SYNC_TIMEOUT_MS)
        ),
      ]);
    } catch {
      // Offline/timeout: hasil kiriman tidak pasti, tapi clientOpId membuat
      // kirim ulang aman. Tandai sudah dicoba lalu berhenti menjaga urutan.
      queue = queue.map((q) =>
        q.clientOpId === op.clientOpId ? { ...q, attempts: q.attempts + 1 } : q
      );
      await saveQueue(queue);
      outcomes.push({ clientOpId: op.clientOpId, taxId: op.taxId, outcome: 'queued' });
      break;
    }

    const body = await response.json().catch(() => ({}));

    if (response.ok && body.success) {
      synced += 1;
      queue = queue.filter((q) => q.clientOpId !== op.clientOpId);
      queue = rebaseAfterSync(
        queue,
        op.taxId,
        body.data?.paymentStatus || op.status,
        body.data?.updatedAt || null
      );
      await saveQueue(queue);
      outcomes.push({
        clientOpId: op.clientOpId,
        taxId: op.taxId,
        outcome: 'synced',
        data: body.data,
        message: body.message,
      });
      continue;
    }

    if (response.status === 409 && body.code === 'SYNC_CONFLICT') {
      conflicts += 1;
      queue = queue.map((q) =>
        q.clientOpId === op.clientOpId
          ? {
              ...q,
              attempts: q.attempts + 1,
              state: 'conflict' as const,
              serverStatus: body.data?.paymentStatus,
              serverUpdatedAt: body.data?.updatedAt,
              lastError: body.error || 'Data di server sudah berubah.',
            }
          : q
      );
      await saveQueue(queue);
      outcomes.push({
        clientOpId: op.clientOpId,
        taxId: op.taxId,
        outcome: 'conflict',
        data: body.data,
        message: body.error,
      });
      continue;
    }

    if (response.status === 401 || response.status === 403) {
      // Sesi habis/bukan petugas: jangan buang antrean, berhenti total.
      outcomes.push({
        clientOpId: op.clientOpId,
        taxId: op.taxId,
        outcome: 'queued',
        message: 'Sesi login berakhir. Masuk lagi untuk menyinkronkan antrean.',
      });
      break;
    }

    if (response.status >= 500) {
      queue = queue.map((q) =>
        q.clientOpId === op.clientOpId ? { ...q, attempts: q.attempts + 1 } : q
      );
      await saveQueue(queue);
      outcomes.push({ clientOpId: op.clientOpId, taxId: op.taxId, outcome: 'queued' });
      break;
    }

    // 4xx lain (data tidak ditemukan, status tidak valid, dsb): permanen.
    // Tetap disimpan sebagai error agar petugas bisa melihat & membuangnya.
    queue = queue.map((q) =>
      q.clientOpId === op.clientOpId
        ? {
            ...q,
            attempts: q.attempts + 1,
            state: 'error' as const,
            lastError: body.error || `Server menolak (HTTP ${response.status}).`,
          }
        : q
    );
    await saveQueue(queue);
    outcomes.push({
      clientOpId: op.clientOpId,
      taxId: op.taxId,
      outcome: 'error',
      message: body.error,
    });
  }

  return { synced, conflicts, remaining: queue.length, outcomes };
}

/**
 * Selesaikan operasi konflik/error secara manual oleh petugas:
 * - 'force': kirim ulang sebagai operasi baru dengan basis keadaan server
 *   terbaru (keputusan sadar petugas, bukan timpa diam-diam).
 * - 'discard': buang antrean, data server yang berlaku.
 */
export async function resolveQueuedOp(
  serverUrl: string,
  clientOpId: string,
  action: 'force' | 'discard'
): Promise<SyncSummary | null> {
  const queue = await loadQueue();
  const op = queue.find((q) => q.clientOpId === clientOpId);
  if (!op) return null;

  if (action === 'discard') {
    await saveQueue(queue.filter((q) => q.clientOpId !== clientOpId));
    return null;
  }

  const forced: QueuedPaymentOp = {
    ...op,
    clientOpId: createClientOpId(),
    baseStatus: op.serverStatus || op.baseStatus,
    baseUpdatedAt: op.serverUpdatedAt || op.baseUpdatedAt,
    queuedAt: new Date().toISOString(),
    attempts: 0,
    state: 'pending',
    serverStatus: undefined,
    serverUpdatedAt: undefined,
    lastError: undefined,
  };
  await saveQueue(queue.map((q) => (q.clientOpId === clientOpId ? forced : q)));
  return syncOfflineQueue(serverUrl);
}

/**
 * Sinkron otomatis tanpa modul native (agar tetap bisa OTA): selama ada
 * antrean pending dan aplikasi di depan, coba kirim berkala dengan jeda
 * naik (15 dtk -> 2 menit). Sinyal kembali = kiriman berikutnya berhasil
 * sendiri, petugas tidak perlu menekan tombol / membuka ulang aplikasi.
 * NetInfo asli butuh library native + build APK; ini pengganti JS-nya.
 * Mengembalikan fungsi berhenti.
 */
export function startAutoSync(getServerUrl: () => Promise<string | null>): () => void {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let attempt = 0;
  let pending = 0;

  const schedule = () => {
    if (stopped || timer || pending === 0) return;
    timer = setTimeout(run, nextSyncDelayMs(attempt));
  };
  const run = async () => {
    timer = null;
    if (stopped || pending === 0) return;
    const serverUrl = await getServerUrl().catch(() => null);
    if (!serverUrl) { attempt += 1; schedule(); return; }
    const summary = await syncOfflineQueue(serverUrl).catch(() => null);
    // Berhasil sebagian/semua: jeda reset. Masih ada pending: coba lagi.
    attempt = summary && summary.synced > 0 ? 0 : attempt + 1;
    schedule();
  };
  const unsubscribe = subscribeOfflineQueue((queue) => {
    const next = queue.filter((q) => q.state === 'pending').length;
    if (next > pending) attempt = 0; // perubahan baru: coba cepat
    pending = next;
    if (pending === 0 && timer) { clearTimeout(timer); timer = null; }
    schedule();
  });
  return () => { stopped = true; if (timer) clearTimeout(timer); unsubscribe(); };
}
