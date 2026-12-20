import { describe, it, expect, vi } from "vitest";

const { update, ledgerCreateMany } = vi.hoisted(() => ({
  update: vi.fn(async (_arg: unknown) => ({})),
  ledgerCreateMany: vi.fn(async (_arg: unknown) => ({ count: 0 })),
}));
vi.mock("../prisma", () => ({
  prisma: {
    dusunReference: { findMany: async () => [] },
    taxMapping: { findMany: async () => [] },
    villageRegion: { findMany: async () => [] },
    regionOtomation: { findMany: async () => [] },
    taxData: {
      findMany: async () => [{ id: 7, nop: "351704001900602240", namaWp: "BUDI", paymentStatus: "LUNAS", pembayaran: 50000, sisaTagihan: 0, tanggalBayar: new Date(2026, 4, 4), tempatBayar: "BANK" }],
      createMany: vi.fn(async (_arg: unknown) => ({})),
      create: vi.fn(async (_arg: unknown) => ({})),
      update,
    },
    paymentLedger: { createMany: ledgerCreateMany },
    $transaction: async (ops: Promise<unknown>[] | ((tx: never) => Promise<unknown>)) =>
      typeof ops === "function" ? ops(undefined as never) : Promise.all(ops),
  },
}));

import { processTaxData } from "../excel-processor";

describe("processTaxData LUNAS guard", () => {
  it("re-import with unpaid row does not downgrade LUNAS", async () => {
    await processTaxData([{
      nop: "351704001900602240", namaWp: "BUDI", alamatObjek: "RT 01 RW 02",
      luasTanah: 120, luasBangunan: 60, ketetapan: 50000, tagihanDenda: 0,
      pembayaran: 0, pokok: 0, denda: 0, lebihBayar: 0, tanggalBayar: null,
      sisaTagihan: 50000, tempatBayar: "",
    }], 2026);
    expect(update).toHaveBeenCalledTimes(1);
    const arg = update.mock.calls[0][0] as unknown as { data: { paymentStatus: string; sisaTagihan: number } };
    expect(arg.data.paymentStatus).toBe("LUNAS");
    expect(arg.data.sisaTagihan).toBe(0);
    // Status & nominal tidak berubah -> tidak ada baris ledger baru.
    expect(ledgerCreateMany).not.toHaveBeenCalled();
  });
});
