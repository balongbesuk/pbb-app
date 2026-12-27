import { describe, expect, it } from "vitest";
import {
  buildPendingSelisih,
  isDuplicateSelisih,
  parseResolusiDetails,
  parseSelisihDetails,
  planSamakanSelisih,
  type SelisihKetetapan,
} from "@/lib/bapenda-selisih";

const NOP = "351704001900602240";
const at = new Date("2026-12-27T01:00:00Z");

function entry(overrides: Partial<SelisihKetetapan> = {}): SelisihKetetapan {
  return {
    id: "a1",
    nop: NOP,
    tahun: 2026,
    namaWp: "BUDI",
    ketetapanBapenda: 60000,
    ketetapanLokal: 50000,
    selisih: 10000,
    recordIds: [7],
    createdAt: at,
    ...overrides,
  };
}

describe("parseSelisihDetails", () => {
  it("membaca details JSON yang sah dan menghitung selisih", () => {
    const parsed = parseSelisihDetails(
      "x1",
      JSON.stringify({ nop: NOP, tahun: 2026, namaWp: "BUDI", ketetapanBapenda: 60000, ketetapanLokal: 50000, recordIds: [7] }),
      at
    );
    expect(parsed?.selisih).toBe(10000);
    expect(parsed?.recordIds).toEqual([7]);
  });

  it("menolak details rusak, NOP bukan 18 digit, dan nominal sama", () => {
    expect(parseSelisihDetails("x", "bukan json", at)).toBeNull();
    expect(parseSelisihDetails("x", null, at)).toBeNull();
    expect(
      parseSelisihDetails("x", JSON.stringify({ nop: "123", tahun: 2026, ketetapanBapenda: 1, ketetapanLokal: 2 }), at)
    ).toBeNull();
    expect(
      parseSelisihDetails("x", JSON.stringify({ nop: NOP, tahun: 2026, ketetapanBapenda: 50000, ketetapanLokal: 50000 }), at)
    ).toBeNull();
  });
});

describe("parseResolusiDetails", () => {
  it("membaca keputusan sah dan menolak yang lain", () => {
    expect(parseResolusiDetails(JSON.stringify({ selisihId: "a1", keputusan: "diabaikan" }))).toEqual({
      selisihId: "a1",
      keputusan: "diabaikan",
    });
    expect(parseResolusiDetails(JSON.stringify({ selisihId: "a1", keputusan: "lain" }))).toBeNull();
    expect(parseResolusiDetails(null)).toBeNull();
  });
});

describe("buildPendingSelisih", () => {
  it("mengambil temuan terbaru per NOP+tahun dan membuang yang sudah diputuskan", () => {
    const terbaru = entry({ id: "baru" });
    const lama = entry({ id: "lama", ketetapanBapenda: 55000, selisih: 5000 });
    const lain = entry({ id: "lain", nop: "351704001900602241" });
    expect(buildPendingSelisih([terbaru, lama, lain], new Set())).toEqual([terbaru, lain]);
    expect(buildPendingSelisih([terbaru, lama, lain], new Set(["baru"]))).toEqual([lain]);
  });
});

describe("isDuplicateSelisih", () => {
  it("selisih persis sama tidak dicatat ulang, nominal berubah adalah temuan baru", () => {
    const existing = [entry()];
    expect(
      isDuplicateSelisih(existing, { nop: NOP, tahun: 2026, ketetapanBapenda: 60000, ketetapanLokal: 50000 })
    ).toBe(true);
    expect(
      isDuplicateSelisih(existing, { nop: NOP, tahun: 2026, ketetapanBapenda: 65000, ketetapanLokal: 50000 })
    ).toBe(false);
    expect(
      isDuplicateSelisih(existing, { nop: NOP, tahun: 2025, ketetapanBapenda: 60000, ketetapanLokal: 50000 })
    ).toBe(false);
  });
});

describe("planSamakanSelisih", () => {
  it("data tunggal belum berubah: samakan ketetapan dan sisa tagihan", () => {
    expect(planSamakanSelisih(entry(), [{ id: 7, ketetapan: 50000, paymentStatus: "BELUM_LUNAS" }])).toEqual({
      ok: true,
      recordId: 7,
      ketetapanBaru: 60000,
      sisaTagihanBaru: 60000,
    });
    expect(planSamakanSelisih(entry(), [{ id: 7, ketetapan: 50000, paymentStatus: "LUNAS" }])).toMatchObject({
      ok: true,
      sisaTagihanBaru: 0,
    });
  });

  it("menolak data ganda, data hilang, sudah sama, dan temuan basi", () => {
    expect(planSamakanSelisih(entry(), []).ok).toBe(false);
    expect(
      planSamakanSelisih(entry(), [
        { id: 7, ketetapan: 25000, paymentStatus: "BELUM_LUNAS" },
        { id: 8, ketetapan: 25000, paymentStatus: "BELUM_LUNAS" },
      ]).ok
    ).toBe(false);
    expect(planSamakanSelisih(entry(), [{ id: 7, ketetapan: 60000, paymentStatus: "BELUM_LUNAS" }]).ok).toBe(false);
    const basi = planSamakanSelisih(entry(), [{ id: 7, ketetapan: 52000, paymentStatus: "BELUM_LUNAS" }]);
    expect(basi.ok).toBe(false);
    if (!basi.ok) expect(basi.reason).toContain("sudah berubah");
  });
});
