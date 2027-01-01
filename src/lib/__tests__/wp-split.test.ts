import { describe, expect, it } from "vitest";
import { splitRing, splitWpFeature } from "../wp-split";
import type { WpFeature } from "../wp-reassign";

const square: [number, number][] = [
  [112.23, -7.57],
  [112.24, -7.57],
  [112.24, -7.56],
  [112.23, -7.56],
  [112.23, -7.57],
];

const feature = (fullNop: string, name = "Lama"): WpFeature => ({
  type: "Feature",
  geometry: { type: "Polygon", coordinates: [square] },
  properties: { name, blok: "019", nop: "0060", fullNop },
});

const OLD = "351704001900603540";
const NEW = "351704001900603550";

describe("splitRing", () => {
  it("memotong kotak jadi dua dengan garis lurus melintasi bidang", () => {
    const r = splitRing(square, [
      [112.235, -7.575],
      [112.235, -7.555],
    ]);
    expect(r.ok).toBe(true);
    if (r.ok) {
      for (const ring of r.rings) {
        expect(ring.length).toBeGreaterThanOrEqual(4);
        expect(ring[0]).toEqual(ring[ring.length - 1]);
      }
    }
  });

  it("mengikuti garis berbelok di dalam bidang", () => {
    const r = splitRing(square, [
      [112.235, -7.575],
      [112.238, -7.565],
      [112.235, -7.555],
    ]);
    expect(r.ok).toBe(true);
    if (r.ok) {
      const hasBend = r.rings.some((ring) =>
        ring.some((c) => Math.abs(c[0] - 112.238) < 1e-9 && Math.abs(c[1] + 7.565) < 1e-9)
      );
      expect(hasBend).toBe(true);
    }
  });

  it("menolak garis yang mulai di dalam bidang", () => {
    const r = splitRing(square, [
      [112.235, -7.565],
      [112.235, -7.555],
    ]);
    expect(r.ok).toBe(false);
  });

  it("menolak garis yang tidak melintasi bidang", () => {
    const r = splitRing(square, [
      [112.25, -7.575],
      [112.25, -7.555],
    ]);
    expect(r.ok).toBe(false);
  });

  it("menolak serpihan terlalu kecil", () => {
    const r = splitRing(square, [
      [112.230001, -7.575],
      [112.230001, -7.555],
    ]);
    expect(r.ok).toBe(false);
  });
});

describe("splitWpFeature", () => {
  const line: [number, number][] = [
    [112.235, -7.575],
    [112.235, -7.555],
  ];

  it("satu bidang jadi dua NOP berbeda, bidang asal tetap NOP lama", () => {
    const r = splitWpFeature([feature(OLD)], OLD, NEW, "Pemilik Baru", line);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.features).toHaveLength(2);
      expect(r.kept.properties?.fullNop).toBe(OLD);
      expect(r.added.properties?.fullNop).toBe(NEW);
      expect(r.added.properties?.name).toBe("Pemilik Baru");
    }
  });

  it("menolak NOP baru yang sudah terpetakan", () => {
    const r = splitWpFeature([feature(OLD), feature(NEW)], OLD, NEW, "Baru", line);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.status).toBe(409);
  });

  it("menolak NOP baru sama dengan asal dan format salah", () => {
    expect(splitWpFeature([feature(OLD)], OLD, OLD, "Baru", line).ok).toBe(false);
    expect(splitWpFeature([feature(OLD)], OLD, "123", "Baru", line).ok).toBe(false);
  });

  it("menolak bidang asal ganda dan MultiPolygon", () => {
    expect(splitWpFeature([feature(OLD), feature(OLD)], OLD, NEW, "Baru", line).ok).toBe(false);
    const multi: WpFeature = {
      type: "Feature",
      geometry: { type: "MultiPolygon", coordinates: [[square]] },
      properties: { fullNop: OLD },
    };
    expect(splitWpFeature([multi], OLD, NEW, "Baru", line).ok).toBe(false);
  });
});
