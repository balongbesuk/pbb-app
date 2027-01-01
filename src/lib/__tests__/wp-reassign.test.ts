import { describe, expect, it } from "vitest";
import { reassignWpFeature, type WpFeature } from "../wp-reassign";

const geom = { type: "Polygon", coordinates: [[[112.1, -7.5], [112.2, -7.5], [112.2, -7.6], [112.1, -7.5]]] };
const features = (): WpFeature[] => [
  { type: "Feature", geometry: geom, properties: { name: "LAMA", blok: "001", nop: "0159", fullNop: "35.17.040.019.001-0159.0", extra: "tetap" } },
  { type: "Feature", geometry: { type: "Polygon", coordinates: [] }, properties: { name: "LAIN", blok: "002", nop: "0001", fullNop: "35.17.040.019.002-0001.0" } },
];

describe("reassignWpFeature", () => {
  it("ganti NOP+nama, polygon dan properti lain tetap", () => {
    const r = reassignWpFeature(features(), "351704001900101590", "35.17.040.019.003-0200.0", " BARU ");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.feature.geometry).toBe(geom);
    expect(r.feature.properties).toMatchObject({ name: "BARU", blok: "003", nop: "0200", fullNop: "35.17.040.019.003-0200.0", extra: "tetap" });
    expect(r.features[1].properties?.name).toBe("LAIN");
  });

  it("tolak NOP baru yang sudah terpetakan di bidang lain", () => {
    const r = reassignWpFeature(features(), "35.17.040.019.001-0159.0", "351704001900200010", "BARU");
    expect(r).toMatchObject({ ok: false, status: 409 });
  });

  it("tolak bidang lama tidak ada / format salah / nama kosong", () => {
    expect(reassignWpFeature(features(), "35.17.040.019.009-9999.0", "35.17.040.019.003-0200.0", "BARU")).toMatchObject({ ok: false, status: 404 });
    expect(reassignWpFeature(features(), "123", "35.17.040.019.003-0200.0", "BARU")).toMatchObject({ ok: false, status: 400 });
    expect(reassignWpFeature(features(), "35.17.040.019.001-0159.0", "abc", "BARU")).toMatchObject({ ok: false, status: 400 });
    expect(reassignWpFeature(features(), "35.17.040.019.001-0159.0", "35.17.040.019.003-0200.0", " ")).toMatchObject({ ok: false, status: 400 });
  });

  it("NOP lama ganda: hanya bidang yang diklik yang diganti", () => {
    const geom2 = { type: "Polygon", coordinates: [[[112.3, -7.5], [112.4, -7.5], [112.4, -7.6], [112.3, -7.5]]] };
    const dup = [...features(), { ...features()[0], geometry: geom2, properties: { ...features()[0].properties, name: "KEMBAR" } }];
    const r = reassignWpFeature(dup, "35.17.040.019.001-0159.0", "35.17.040.019.003-0200.0", "BARU", { index: 2, geometry: geom2 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.features[2].properties).toMatchObject({ name: "BARU", fullNop: "35.17.040.019.003-0200.0" });
    expect(r.features[2].geometry).toBe(geom2);
    // Bidang kembar lain tetap NOP lama
    expect(r.features[0].properties).toMatchObject({ name: "LAMA", fullNop: "35.17.040.019.001-0159.0" });
  });

  it("tolak bila geometri bidang yang diklik sudah berubah / tanpa penanda bidang ganda", () => {
    const dup = [...features(), features()[0]];
    expect(reassignWpFeature(dup, "35.17.040.019.001-0159.0", "35.17.040.019.003-0200.0", "BARU")).toMatchObject({ ok: false, status: 409 });
    expect(reassignWpFeature(features(), "35.17.040.019.001-0159.0", "35.17.040.019.003-0200.0", "BARU", { index: 0, geometry: { type: "Polygon", coordinates: [] } })).toMatchObject({ ok: false, status: 409 });
  });
});
