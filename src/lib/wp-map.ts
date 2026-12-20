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

export function readWpJson(): { type: string; features: any[] } {
  for (const p of [getWpJsonPrivatePath(), getWpJsonLegacyPublicPath()]) {
    if (fs.existsSync(/*turbopackIgnore: true*/ p)) {
      try {
        return JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ p, "utf-8"));
      } catch {
        return { type: "FeatureCollection", features: [] };
      }
    }
  }
  return { type: "FeatureCollection", features: [] };
}

export function writeWpJson(data: unknown): void {
  const privatePath = getWpJsonPrivatePath();
  fs.mkdirSync(path.dirname(privatePath), { recursive: true });
  fs.writeFileSync(privatePath, JSON.stringify(data), "utf-8");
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
