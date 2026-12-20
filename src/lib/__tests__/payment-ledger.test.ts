import { describe, it, expect, vi } from "vitest";
import {
  buildPaymentLedgerEntry,
  recordPaymentLedger,
  type PaymentSnapshot,
} from "../payment-ledger";

const base: PaymentSnapshot = {
  id: 7,
  nop: "35.17.040.019.006-0224.0",
  tahun: 2026,
  namaWp: "BUDI",
  paymentStatus: "BELUM_LUNAS",
  pembayaran: 0,
  sisaTagihan: 50000,
  tanggalBayar: null,
  tempatBayar: null,
};

describe("buildPaymentLedgerEntry", () => {
  it("records a status change with before/after amounts and actor", () => {
    const entry = buildPaymentLedgerEntry(
      base,
      {
        ...base,
        paymentStatus: "LUNAS",
        pembayaran: 50000,
        sisaTagihan: 0,
        tanggalBayar: new Date(2026, 4, 4),
      },
      { source: "MANUAL", actorId: "u1", actorName: "Petugas A" }
    );
    expect(entry).toMatchObject({
      taxDataId: 7,
      nop: base.nop,
      tahun: 2026,
      fromStatus: "BELUM_LUNAS",
      toStatus: "LUNAS",
      amountBefore: 0,
      amountAfter: 50000,
      sisaBefore: 50000,
      sisaAfter: 0,
      source: "MANUAL",
      actorId: "u1",
      actorName: "Petugas A",
    });
  });

  it("returns null when status and amounts are unchanged", () => {
    expect(buildPaymentLedgerEntry(base, { ...base }, { source: "IMPORT" })).toBeNull();
  });

  it("records amount-only changes (partial payment via import)", () => {
    const entry = buildPaymentLedgerEntry(
      base,
      { ...base, pembayaran: 20000, sisaTagihan: 30000 },
      { source: "IMPORT" }
    );
    expect(entry?.fromStatus).toBe("BELUM_LUNAS");
    expect(entry?.toStatus).toBe("BELUM_LUNAS");
    expect(entry?.amountAfter).toBe(20000);
  });

  it("records new data with fromStatus null", () => {
    const entry = buildPaymentLedgerEntry(
      null,
      { ...base, paymentStatus: "LUNAS", pembayaran: 50000, sisaTagihan: 0 },
      { source: "BAPENDA_SYNC" }
    );
    expect(entry?.fromStatus).toBeNull();
    expect(entry?.amountBefore).toBe(0);
  });
});

describe("recordPaymentLedger", () => {
  it("skips null entries and does not call createMany when empty", async () => {
    const createMany = vi.fn(async () => ({ count: 1 }));
    const client = { paymentLedger: { createMany } } as never;
    await expect(recordPaymentLedger(client, [null, null])).resolves.toBe(0);
    expect(createMany).not.toHaveBeenCalled();

    const entry = buildPaymentLedgerEntry(null, base, { source: "IMPORT" });
    await expect(recordPaymentLedger(client, [null, entry])).resolves.toBe(1);
    expect(createMany).toHaveBeenCalledWith({ data: [entry] });
  });
});
