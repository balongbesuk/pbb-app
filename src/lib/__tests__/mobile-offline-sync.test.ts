import { describe, expect, it } from "vitest";
import {
  decideStatusSync,
  isValidClientOpId,
  parseIsoDate,
  resolveTanggalBayar,
} from "../mobile-sync";
// Inti antrean HP diuji dari sini karena pbb-mobile tidak punya test runner.
import {
  enqueueOp,
  isSyncable,
  rebaseAfterSync,
  type QueuedPaymentOp,
} from "../../../pbb-mobile/src/utils/offline-queue-core";

const base = new Date("2026-12-20T08:00:00.000Z");
const later = new Date("2026-12-20T09:00:00.000Z");

describe("decideStatusSync", () => {
  it("menerapkan bila server belum berubah sejak petugas melihat data", () => {
    expect(
      decideStatusSync({
        currentStatus: "BELUM_LUNAS",
        currentUpdatedAt: base,
        desiredStatus: "LUNAS",
        baseStatus: "BELUM_LUNAS",
        baseUpdatedAt: base,
      })
    ).toBe("apply");
  });

  it("sudah tercapai = sukses idempoten, walau diubah pihak lain", () => {
    expect(
      decideStatusSync({
        currentStatus: "LUNAS",
        currentUpdatedAt: later,
        desiredStatus: "LUNAS",
        baseStatus: "BELUM_LUNAS",
        baseUpdatedAt: base,
      })
    ).toBe("already");
  });

  it("antrean basi tidak menurunkan LUNAS dari sinkron Bapenda", () => {
    // Petugas melihat BELUM_LUNAS, antre BELUM_LUNAS->SUSPEND offline;
    // sementara Bapenda menyatakan LUNAS. Antrean harus konflik.
    expect(
      decideStatusSync({
        currentStatus: "LUNAS",
        currentUpdatedAt: later,
        desiredStatus: "SUSPEND",
        baseStatus: "BELUM_LUNAS",
        baseUpdatedAt: base,
      })
    ).toBe("conflict");
  });

  it("perubahan server lain (updatedAt beda) = konflik", () => {
    expect(
      decideStatusSync({
        currentStatus: "BELUM_LUNAS",
        currentUpdatedAt: later,
        desiredStatus: "LUNAS",
        baseStatus: "BELUM_LUNAS",
        baseUpdatedAt: base,
      })
    ).toBe("conflict");
  });

  it("tanpa basis (APK lama / online langsung) tetap menerapkan", () => {
    expect(
      decideStatusSync({
        currentStatus: "BELUM_LUNAS",
        currentUpdatedAt: later,
        desiredStatus: "LUNAS",
      })
    ).toBe("apply");
  });

  it("pembatalan LUNAS yang disengaja dengan basis segar diterapkan", () => {
    expect(
      decideStatusSync({
        currentStatus: "LUNAS",
        currentUpdatedAt: base,
        desiredStatus: "BELUM_LUNAS",
        baseStatus: "LUNAS",
        baseUpdatedAt: base,
      })
    ).toBe("apply");
  });
});

describe("validasi sinkron", () => {
  it("clientOpId hanya alfanumerik/-/_ 8-128", () => {
    expect(isValidClientOpId("op-m123-abc-def")).toBe(true);
    expect(isValidClientOpId("pendek")).toBe(false);
    expect(isValidClientOpId("ada spasi di sini")).toBe(false);
    expect(isValidClientOpId(123)).toBe(false);
  });

  it("tanggal antrean masuk akal dipakai, jam HP ngaco diganti waktu server", () => {
    const now = new Date("2026-12-20T10:00:00.000Z");
    expect(resolveTanggalBayar(new Date("2026-12-19T10:00:00.000Z"), now).toISOString()).toBe(
      "2026-12-19T10:00:00.000Z"
    );
    expect(resolveTanggalBayar(new Date("2027-01-01T00:00:00.000Z"), now)).toBe(now);
    expect(resolveTanggalBayar(new Date("2026-01-01T00:00:00.000Z"), now)).toBe(now);
    expect(resolveTanggalBayar(null, now)).toBe(now);
    expect(parseIsoDate("bukan-tanggal")).toBeNull();
  });
});

function op(partial: Partial<QueuedPaymentOp>): QueuedPaymentOp {
  return {
    clientOpId: "op-1",
    serverUrl: "https://pbb.contoh.id",
    userId: "user-1",
    taxId: 7,
    namaWp: "WP",
    nop: "123",
    status: "LUNAS",
    baseStatus: "BELUM_LUNAS",
    baseUpdatedAt: base.toISOString(),
    queuedAt: base.toISOString(),
    attempts: 0,
    state: "pending",
    ...partial,
  };
}

describe("antrean offline HP", () => {
  it("perubahan beruntun sebelum terkirim digabung, basis & kunci tetap", () => {
    const q1 = enqueueOp([], op({}));
    const q2 = enqueueOp(q1, op({ clientOpId: "op-2", status: "SUSPEND" }));
    expect(q2).toHaveLength(1);
    expect(q2[0].clientOpId).toBe("op-1");
    expect(q2[0].status).toBe("SUSPEND");
    expect(q2[0].baseStatus).toBe("BELUM_LUNAS");
  });

  it("sudah pernah dicoba kirim tidak digabung (hasil kiriman tidak pasti)", () => {
    const q1 = enqueueOp([], op({ attempts: 1 }));
    const q2 = enqueueOp(q1, op({ clientOpId: "op-2", status: "BELUM_LUNAS" }));
    expect(q2).toHaveLength(2);
  });

  it("rebase operasi berikutnya setelah sinkron diakui server", () => {
    const queue = [op({ clientOpId: "op-2", status: "BELUM_LUNAS" }), op({ clientOpId: "op-3", taxId: 9 })];
    const rebased = rebaseAfterSync(queue, 7, "LUNAS", later.toISOString());
    expect(rebased[0].baseStatus).toBe("LUNAS");
    expect(rebased[0].baseUpdatedAt).toBe(later.toISOString());
    expect(rebased[1].baseUpdatedAt).toBe(base.toISOString());
  });

  it("hanya antrean pending milik server & petugas yang sama yang terkirim", () => {
    expect(isSyncable(op({}), "https://pbb.contoh.id/", "user-1")).toBe(true);
    expect(isSyncable(op({}), "https://desa-lain.id", "user-1")).toBe(false);
    expect(isSyncable(op({}), "https://pbb.contoh.id", "user-2")).toBe(false);
    expect(isSyncable(op({ state: "conflict" }), "https://pbb.contoh.id", "user-1")).toBe(false);
  });
});
