import { describe, expect, it } from "vitest";
// Inti cache wilayah HP diuji dari sini karena pbb-mobile tidak punya test runner.
import {
  cacheAgeLabel,
  filterTaxpayers,
  isCacheFor,
  isCacheStale,
  patchCachedTaxpayer,
  type RegionCache,
} from "../../../pbb-mobile/src/utils/region-cache-core";

const cache: RegionCache = {
  serverUrl: "https://pbb.contoh.id",
  userId: "7",
  tahun: 2026,
  downloadedAt: "2026-12-21T00:12:00.000Z",
  taxpayers: [
    { id: 1, namaWp: "Budi Santoso", nop: "35.17.010.001.001-0001.0", dusun: "Krajan", paymentStatus: "LUNAS", ketetapan: 50000 },
    { id: 2, namaWp: "Ani Wijaya", nop: "35.17.010.001.001-0002.0", dusun: "Sumber", paymentStatus: "BELUM_LUNAS", ketetapan: 75000 },
    { id: 3, namaWp: "Citra Lestari", nop: "35.17.010.002.003-0003.0", dusun: "Krajan", paymentStatus: "BELUM_LUNAS", ketetapan: 60000 },
  ],
};

describe("cache data wilayah offline", () => {
  it("hanya berlaku untuk server, petugas, dan tahun yang sama", () => {
    expect(isCacheFor(cache, "https://pbb.contoh.id/", "7", 2026)).toBe(true);
    expect(isCacheFor(cache, "https://pbb.contoh.id", "8", 2026)).toBe(false);
    expect(isCacheFor(cache, "https://desa-lain.id", "7", 2026)).toBe(false);
    expect(isCacheFor(cache, "https://pbb.contoh.id", "7", 2025)).toBe(false);
    expect(isCacheFor(null, "https://pbb.contoh.id", "7", 2026)).toBe(false);
  });

  it("cari lokal nama/dusun/NOP dan belum lunas di atas", () => {
    expect(filterTaxpayers(cache.taxpayers, "", false).map((w) => w.id)).toEqual([2, 3, 1]);
    expect(filterTaxpayers(cache.taxpayers, "krajan", false).map((w) => w.id)).toEqual([3, 1]);
    expect(filterTaxpayers(cache.taxpayers, "0030003", false).map((w) => w.id)).toEqual([3]);
    expect(filterTaxpayers(cache.taxpayers, "", true).map((w) => w.id)).toEqual([2, 3]);
  });

  it("tandai lunas offline memperbarui cache tanpa mengubah aslinya", () => {
    const patched = patchCachedTaxpayer(cache, { id: 2, paymentStatus: "LUNAS", pembayaran: 75000 });
    expect(patched.taxpayers.find((w) => w.id === 2)?.paymentStatus).toBe("LUNAS");
    expect(patched.taxpayers.find((w) => w.id === 2)?.namaWp).toBe("Ani Wijaya");
    expect(cache.taxpayers.find((w) => w.id === 2)?.paymentStatus).toBe("BELUM_LUNAS");
  });

  it("stempel umur dan basi setelah 24 jam", () => {
    const now = new Date("2026-12-21T03:00:00.000Z");
    expect(cacheAgeLabel(cache.downloadedAt, now)).toContain("hari ini");
    expect(isCacheStale(cache.downloadedAt, now)).toBe(false);
    expect(isCacheStale(cache.downloadedAt, new Date("2026-12-23T03:00:00.000Z"))).toBe(true);
    expect(cacheAgeLabel("bukan-tanggal", now)).toContain("tersimpan di HP");
  });
});
