import fs from "fs";
import path from "path";
import { getStorageRoot } from "@/lib/storage";

/**
 * Peta bidang WP berisi NOP lengkap + nama, jadi TIDAK boleh di public/.
 * Disimpan di storage privat dan hanya disajikan ke petugas login
 * lewat /api/peta/wp. File lama di public/maps/wp.json hanya dibaca
 * sebagai fallback migrasi; penulisan selalu ke storage privat.
 */
export function getWpJsonPrivatePath(): string {
  return path.join(getStorageRoot(), "maps", "wp.json");
}

function getWpJsonLegacyPublicPath(): string {
  return path.join(process.cwd(), "public/maps/wp.json");
}

// Cache parse di memori, divalidasi mtime+ukuran file: ribuan polygon tidak
// di-parse ulang tiap request, tetapi hasil edit langsung terbaca karena
// mtime/ukuran berubah sesudah penulisan.
let wpCache: { path: string; mtimeMs: number; size: number; raw: string; data: { type: string; features: any[] } } | null =
  null;

function readWpRaw(): { raw: string; etag: string } {
  for (const p of [getWpJsonPrivatePath(), getWpJsonLegacyPublicPath()]) {
    try {
      const stat = fs.statSync(/*turbopackIgnore: true*/ p);
      if (wpCache && wpCache.path === p && wpCache.mtimeMs === stat.mtimeMs && wpCache.size === stat.size) {
        return { raw: wpCache.raw, etag: `"wp-${stat.mtimeMs}-${stat.size}"` };
      }
      const raw = fs.readFileSync(/*turbopackIgnore: true*/ p, "utf-8");
      let data: { type: string; features: any[] };
      try {
        data = JSON.parse(raw);
      } catch {
        data = { type: "FeatureCollection", features: [] };
      }
      wpCache = { path: p, mtimeMs: stat.mtimeMs, size: stat.size, raw, data };
      return { raw, etag: `"wp-${stat.mtimeMs}-${stat.size}"` };
    } catch {
      // file tidak ada, coba path berikutnya
    }
  }
  return { raw: JSON.stringify({ type: "FeatureCollection", features: [] }), etag: '"wp-empty"' };
}

export function readWpJson(): { type: string; features: any[] } {
  readWpRaw();
  // Salinan dangkal agar pemanggil yang mengubah features tidak merusak cache
  return wpCache
    ? { ...wpCache.data, features: [...(wpCache.data.features || [])] }
    : { type: "FeatureCollection", features: [] };
}

/** Isi mentah + ETag untuk respons /api/peta/wp (304 bila belum berubah). */
export function readWpJsonRaw(): { raw: string; etag: string } {
  return readWpRaw();
}

export function writeWpJson(data: unknown): void {
  const privatePath = getWpJsonPrivatePath();
  fs.mkdirSync(path.dirname(privatePath), { recursive: true });
  fs.writeFileSync(privatePath, JSON.stringify(data), "utf-8");
  wpCache = null; // edit langsung terbaca pada request berikutnya
  // Setelah tersalin ke privat, hapus salinan publik lama agar tidak bocor.
  const legacy = getWpJsonLegacyPublicPath();
  if (fs.existsSync(legacy)) fs.unlinkSync(legacy);
}

/** Samarkan nama warga untuk tampilan publik: kata pertama + inisial sisanya. */
export function maskNamaWp(nama: string): string {
  const parts = (nama || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] || "";
  return [parts[0], ...parts.slice(1).map((p) => `${p[0]}.`)].join(" ");
}
