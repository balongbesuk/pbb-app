/**
 * Ganti pemilik/NOP bidang GIS WP tanpa mengubah polygon.
 * Murni (tanpa I/O) agar bisa dites: validasi format, keberadaan bidang lama,
 * dan duplikat NOP baru di bidang lain.
 */
export type WpFeature = {
  type: string;
  geometry: unknown;
  properties?: Record<string, unknown> & { fullNop?: string };
  [key: string]: unknown;
};

export type ReassignResult =
  | { ok: true; features: WpFeature[]; feature: WpFeature }
  | { ok: false; status: number; error: string };

export const cleanNop = (nop: unknown): string => String(nop ?? "").replace(/\D/g, "");

export type ClickedFeatureSelector = {
  /** Indeks bidang yang diklik di daftar fitur saat peta dimuat. */
  index?: unknown;
  /** Geometri persis bidang yang diklik, untuk memastikan tidak salah bidang. */
  geometry?: unknown;
};

export function reassignWpFeature(
  features: WpFeature[],
  oldFullNop: unknown,
  newFullNop: unknown,
  newName: string,
  clicked?: ClickedFeatureSelector
): ReassignResult {
  const oldClean = cleanNop(oldFullNop);
  const newClean = cleanNop(newFullNop);

  if (oldClean.length !== 18) {
    return { ok: false, status: 400, error: "NOP lama tidak valid (harus 18 digit)" };
  }
  if (newClean.length !== 18) {
    return { ok: false, status: 400, error: "NOP baru tidak valid (harus 18 digit)" };
  }
  if (!newName.trim()) {
    return { ok: false, status: 400, error: "Nama pemilik baru kosong di data pajak" };
  }

  const oldIndexes = features
    .map((f, i) => (cleanNop(f.properties?.fullNop) === oldClean ? i : -1))
    .filter((i) => i >= 0);
  if (oldIndexes.length === 0) {
    return { ok: false, status: 404, error: "Bidang NOP lama tidak ditemukan di peta" };
  }
  // NOP lama boleh tercatat di lebih dari satu bidang: yang diganti hanya
  // bidang yang diklik, dikenali dari geometri persisnya (dan indeksnya bila
  // masih cocok). Bidang lain dengan NOP lama yang sama tidak disentuh.
  let idx: number | undefined;
  if (clicked?.geometry != null) {
    const clickedGeometry = JSON.stringify(clicked.geometry);
    const matching = oldIndexes.filter(
      (i) => JSON.stringify(features[i].geometry) === clickedGeometry
    );
    if (matching.length === 0) {
      return {
        ok: false,
        status: 409,
        error: "Bidang yang diklik sudah berubah di server, muat ulang peta lalu coba lagi",
      };
    }
    const clickedIndex = Number(clicked.index);
    idx = matching.includes(clickedIndex) ? clickedIndex : matching[0];
  } else if (oldIndexes.length > 1) {
    return {
      ok: false,
      status: 409,
      error: "NOP lama tercatat di lebih dari satu bidang, rapikan dulu agar tidak salah ganti",
    };
  } else {
    idx = oldIndexes[0];
  }

  const duplicate = features.some(
    (f, i) => i !== idx && cleanNop(f.properties?.fullNop) === newClean
  );
  if (duplicate) {
    return { ok: false, status: 409, error: "NOP baru sudah terpetakan di bidang lain" };
  }
  const old = features[idx];
  const feature: WpFeature = {
    ...old, // geometry polygon tetap persis
    properties: {
      ...old.properties,
      name: newName.trim(),
      blok: newClean.substring(10, 13),
      nop: newClean.substring(13, 17),
      fullNop: String(newFullNop),
    },
  };
  const next = features.slice();
  next[idx] = feature;
  return { ok: true, features: next, feature };
}
