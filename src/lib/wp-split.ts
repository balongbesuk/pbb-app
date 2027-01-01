/**
 * Pecah satu bidang GIS WP menjadi dua bidang NOP berbeda dengan garis potong.
 * Murni (tanpa I/O) agar bisa dites.
 *
 * Aturan aman:
 * - Bidang asal harus Polygon satu ring (tanpa lubang/MultiPolygon).
 * - Garis potong harus mulai dan berakhir di luar bidang dan memotong
 *   batas tepat dua kali (garis boleh berbelok di dalam bidang).
 * - Kedua hasil harus berluas nyata (bukan serpihan) dan jumlah luasnya
 *   sama dengan bidang asal.
 * - NOP hasil kedua wajib belum terpetakan; bidang pertama tetap NOP asal.
 */
import { cleanNop, type WpFeature } from "./wp-reassign";

export type Coord = [number, number];

export type SplitResult =
  | { ok: true; features: WpFeature[]; kept: WpFeature; added: WpFeature }
  | { ok: false; status: number; error: string };

const EPS = 1e-12;

function isCoord(v: unknown): v is Coord {
  return (
    Array.isArray(v) &&
    v.length >= 2 &&
    Number.isFinite(v[0]) &&
    Number.isFinite(v[1]) &&
    Math.abs(v[0]) <= 180 &&
    Math.abs(v[1]) <= 90
  );
}

function ringArea(ring: Coord[]): number {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    sum += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return Math.abs(sum / 2);
}

function pointInRing(pt: Coord, ring: Coord[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length - 1; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > pt[1] !== yj > pt[1]) {
      const x = xi + ((pt[1] - yi) / (yj - yi)) * (xj - xi);
      if (pt[0] < x) inside = !inside;
    }
  }
  return inside;
}

type Crossing = {
  point: Coord;
  /** posisi sepanjang garis potong: indeks segmen + t */
  linePos: number;
  /** posisi sepanjang ring: indeks sisi + u */
  ringPos: number;
};

function segmentIntersection(
  p: Coord, p2: Coord, q: Coord, q2: Coord
): { point: Coord; t: number; u: number } | null {
  const r: Coord = [p2[0] - p[0], p2[1] - p[1]];
  const s: Coord = [q2[0] - q[0], q2[1] - q[1]];
  const denom = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(denom) < EPS) return null; // sejajar/berimpit
  const qp: Coord = [q[0] - p[0], q[1] - p[1]];
  const t = (qp[0] * s[1] - qp[1] * s[0]) / denom;
  const u = (qp[0] * r[1] - qp[1] * r[0]) / denom;
  if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) return null;
  const tc = Math.min(1, Math.max(0, t));
  return { point: [p[0] + tc * r[0], p[1] + tc * r[1]], t: tc, u: Math.min(1, Math.max(0, u)) };
}

function dedupeRing(points: Coord[]): Coord[] {
  const out: Coord[] = [];
  for (const pt of points) {
    const last = out[out.length - 1];
    if (!last || Math.abs(last[0] - pt[0]) > 1e-12 || Math.abs(last[1] - pt[1]) > 1e-12) {
      out.push(pt);
    }
  }
  if (out.length > 1) {
    const first = out[0];
    const last = out[out.length - 1];
    if (Math.abs(first[0] - last[0]) > 1e-12 || Math.abs(first[1] - last[1]) > 1e-12) {
      out.push([...first] as Coord);
    }
  }
  return out;
}

/** Potong ring dengan garis; kembalikan dua ring tertutup atau pesan galat. */
export function splitRing(
  ringInput: unknown,
  lineInput: unknown
): { ok: true; rings: [Coord[], Coord[]] } | { ok: false; error: string } {
  if (!Array.isArray(ringInput) || ringInput.length < 4 || !ringInput.every(isCoord)) {
    return { ok: false, error: "Batas bidang asal tidak valid" };
  }
  if (!Array.isArray(lineInput) || lineInput.length < 2 || !lineInput.every(isCoord)) {
    return { ok: false, error: "Garis potong tidak valid, gambar garis melintasi bidang" };
  }
  const ring = (ringInput as Coord[]).map((c) => [c[0], c[1]] as Coord);
  const line = (lineInput as Coord[]).map((c) => [c[0], c[1]] as Coord);
  // Pastikan ring tertutup
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (Math.abs(first[0] - last[0]) > EPS || Math.abs(first[1] - last[1]) > EPS) {
    ring.push([...first] as Coord);
  }
  const originalArea = ringArea(ring);
  if (originalArea <= 0) return { ok: false, error: "Batas bidang asal tidak valid" };

  if (pointInRing(line[0], ring) || pointInRing(line[line.length - 1], ring)) {
    return {
      ok: false,
      error: "Garis potong harus mulai dan berakhir di luar bidang, melintasi seluruh bidang",
    };
  }

  const crossings: Crossing[] = [];
  for (let i = 0; i < line.length - 1; i++) {
    for (let j = 0; j < ring.length - 1; j++) {
      const hit = segmentIntersection(line[i], line[i + 1], ring[j], ring[j + 1]);
      if (!hit) continue;
      const dup = crossings.some(
        (c) => Math.abs(c.point[0] - hit.point[0]) < 1e-10 && Math.abs(c.point[1] - hit.point[1]) < 1e-10
      );
      if (!dup) crossings.push({ point: hit.point, linePos: i + hit.t, ringPos: j + hit.u });
    }
  }
  crossings.sort((a, b) => a.linePos - b.linePos);
  if (crossings.length !== 2) {
    return {
      ok: false,
      error:
        crossings.length === 0
          ? "Garis potong tidak melintasi bidang"
          : "Garis potong memotong batas lebih dari dua kali, gambar garis yang lebih sederhana melintasi bidang sekali",
    };
  }
  const [c1, c2] = crossings;

  // Sub-garis di dalam bidang, dari c1 ke c2 mengikuti garis gambar
  const innerLine: Coord[] = [c1.point];
  for (let i = Math.floor(c1.linePos) + 1; i <= Math.floor(c2.linePos); i++) {
    if (i > c1.linePos && i < c2.linePos) innerLine.push(line[i]);
  }
  innerLine.push(c2.point);

  // Jalan menyusuri ring dari satu titik potong ke titik potong lain
  const ringWalk = (from: Crossing, to: Crossing): Coord[] => {
    const pts: Coord[] = [from.point];
    const n = ring.length - 1; // jumlah sisi / titik unik
    let idx = Math.ceil(from.ringPos - 1e-9) % n;
    const endIdx = Math.floor(to.ringPos + 1e-9) % n;
    let guard = 0;
    while (idx !== (endIdx + 1) % n && guard++ <= n + 1) {
      // berhenti bila titik berikutnya sudah melewati posisi 'to'
      const pos = idx < from.ringPos ? idx + n : idx;
      const toPos = to.ringPos < from.ringPos ? to.ringPos + n : to.ringPos;
      if (pos > toPos + 1e-9) break;
      pts.push(ring[idx]);
      idx = (idx + 1) % n;
    }
    pts.push(to.point);
    return pts;
  };

  const ringA = dedupeRing([...ringWalk(c1, c2), ...innerLine.slice(1, -1).reverse()]);
  const ringB = dedupeRing([...ringWalk(c2, c1), ...innerLine.slice(1, -1)]);

  for (const r of [ringA, ringB]) {
    if (r.length < 4) return { ok: false, error: "Hasil pecahan tidak valid, coba garis potong lain" };
    const area = ringArea(r);
    if (area < originalArea * 0.001) {
      return { ok: false, error: "Salah satu hasil pecahan terlalu kecil, geser garis potongnya" };
    }
  }
  const total = ringArea(ringA) + ringArea(ringB);
  if (Math.abs(total - originalArea) > originalArea * 0.01) {
    return { ok: false, error: "Hasil pecahan tidak menutup bidang asal, coba garis potong lain" };
  }
  return { ok: true, rings: [ringA, ringB] };
}

export function splitWpFeature(
  features: WpFeature[],
  oldFullNop: unknown,
  newFullNop: unknown,
  newName: string,
  line: unknown
): SplitResult {
  const oldClean = cleanNop(oldFullNop);
  const newClean = cleanNop(newFullNop);
  if (oldClean.length !== 18) return { ok: false, status: 400, error: "NOP bidang asal tidak valid (harus 18 digit)" };
  if (newClean.length !== 18) return { ok: false, status: 400, error: "NOP bidang baru tidak valid (harus 18 digit)" };
  if (oldClean === newClean) return { ok: false, status: 400, error: "NOP bidang baru harus berbeda dari bidang asal" };
  if (!newName.trim()) return { ok: false, status: 400, error: "Nama pemilik bidang baru kosong di data pajak" };

  const oldIndexes = features
    .map((f, i) => (cleanNop(f.properties?.fullNop) === oldClean ? i : -1))
    .filter((i) => i >= 0);
  if (oldIndexes.length === 0) return { ok: false, status: 404, error: "Bidang asal tidak ditemukan di peta" };
  if (oldIndexes.length > 1) {
    return { ok: false, status: 409, error: "NOP asal tercatat di lebih dari satu bidang, rapikan dulu agar tidak salah pecah" };
  }
  if (features.some((f) => cleanNop(f.properties?.fullNop) === newClean)) {
    return { ok: false, status: 409, error: "NOP bidang baru sudah terpetakan di bidang lain" };
  }

  const idx = oldIndexes[0];
  const old = features[idx];
  const geometry = old.geometry as { type?: string; coordinates?: unknown } | null;
  if (!geometry || geometry.type !== "Polygon" || !Array.isArray(geometry.coordinates)) {
    return { ok: false, status: 400, error: "Bidang asal bukan polygon tunggal, tidak bisa dipecah otomatis" };
  }
  if (geometry.coordinates.length !== 1) {
    return { ok: false, status: 400, error: "Bidang asal punya lubang/bagian tambahan, pecah manual lewat hapus + digitasi ulang" };
  }

  const split = splitRing(geometry.coordinates[0], line);
  if (!split.ok) return { ok: false, status: 400, error: split.error };
  const [ringA, ringB] = split.rings;

  const kept: WpFeature = {
    ...old,
    geometry: { type: "Polygon", coordinates: [ringA] },
  };
  const added: WpFeature = {
    type: "Feature",
    geometry: { type: "Polygon", coordinates: [ringB] },
    properties: {
      name: newName.trim(),
      blok: newClean.substring(10, 13),
      nop: newClean.substring(13, 17),
      fullNop: String(newFullNop),
    },
  };
  const next = features.slice();
  next.splice(idx, 1, kept, added);
  return { ok: true, features: next, kept, added };
}
