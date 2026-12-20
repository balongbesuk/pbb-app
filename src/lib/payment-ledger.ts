import type { PaymentStatus, Prisma } from "@prisma/client";

/**
 * Catatan pembayaran (ledger).
 *
 * Satu baris per perubahan status bayar ATAU nominal pembayaran, ditulis
 * dalam transaksi yang sama dengan perubahan TaxData-nya, supaya tidak ada
 * perubahan bayar yang lolos tanpa catatan (dan sebaliknya).
 */

export type PaymentLedgerSource =
  "MANUAL" | "BULK" | "MOBILE" | "BAPENDA_SYNC" | "IMPORT" | "CREATE_MANUAL" | "EDIT_MANUAL";

export const PAYMENT_LEDGER_SOURCE_LABELS: Record<string, string> = {
  MANUAL: "Manual (web)",
  BULK: "Massal (web)",
  MOBILE: "Petugas (Android)",
  BAPENDA_SYNC: "Sinkron Bapenda",
  IMPORT: "Impor Excel/DHKP",
  CREATE_MANUAL: "Tambah manual",
  EDIT_MANUAL: "Edit manual",
};

export interface PaymentSnapshot {
  id?: number | null;
  nop: string;
  tahun: number;
  namaWp?: string | null;
  paymentStatus: PaymentStatus;
  pembayaran: number;
  sisaTagihan: number;
  tanggalBayar?: Date | null;
  tempatBayar?: string | null;
}

export interface PaymentLedgerMeta {
  source: PaymentLedgerSource;
  actorId?: string | null;
  actorName?: string | null;
  note?: string | null;
}

export type PaymentLedgerEntry = Prisma.PaymentLedgerCreateManyInput;

/**
 * Bangun baris ledger dari keadaan sebelum -> sesudah.
 * Mengembalikan null bila status dan nominal pembayaran tidak berubah
 * (mis. simpan ulang status yang sama) agar riwayat tidak penuh noise.
 * `before = null` berarti data baru (impor/tambah manual): selalu dicatat.
 */
export function buildPaymentLedgerEntry(
  before: PaymentSnapshot | null,
  after: PaymentSnapshot,
  meta: PaymentLedgerMeta
): PaymentLedgerEntry | null {
  if (
    before &&
    before.paymentStatus === after.paymentStatus &&
    before.pembayaran === after.pembayaran &&
    before.sisaTagihan === after.sisaTagihan
  ) {
    return null;
  }

  return {
    taxDataId: after.id ?? before?.id ?? null,
    nop: after.nop,
    tahun: after.tahun,
    namaWp: after.namaWp ?? before?.namaWp ?? null,
    fromStatus: before?.paymentStatus ?? null,
    toStatus: after.paymentStatus,
    amountBefore: before?.pembayaran ?? 0,
    amountAfter: after.pembayaran,
    sisaBefore: before?.sisaTagihan ?? 0,
    sisaAfter: after.sisaTagihan,
    tanggalBayar: after.tanggalBayar ?? null,
    tempatBayar: after.tempatBayar ?? null,
    source: meta.source,
    actorId: meta.actorId ?? null,
    actorName: meta.actorName ?? null,
    note: meta.note ?? null,
  };
}

/** Tulis baris ledger (yang tidak null) lewat client/transaksi yang diberikan. */
export async function recordPaymentLedger(
  client: Pick<Prisma.TransactionClient, "paymentLedger">,
  entries: Array<PaymentLedgerEntry | null>
): Promise<number> {
  const data = entries.filter((entry): entry is PaymentLedgerEntry => entry !== null);
  if (data.length === 0) return 0;
  const result = await client.paymentLedger.createMany({ data });
  return result.count;
}
