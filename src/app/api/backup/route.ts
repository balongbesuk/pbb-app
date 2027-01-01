import fs from "fs";
import path from "path";
import { Readable } from "stream";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import type { AppUser } from "@/types/app";
import { resolveBackupPaths, streamFullBackupToFile } from "@/lib/full-backup";

/**
 * Backup aplikasi utuh (ZIP v2): database + uploads + arsip digital +
 * peta + env.template tanpa rahasia, lengkap dengan manifest checksum.
 * Hanya ADMIN — isi database termasuk data WP dan hash password.
 *
 * ZIP ditulis streaming ke disk (bukan dibangun di RAM) agar arsip
 * besar tidak membuat VPS kecil kehabisan memori / timeout 524.
 * Satu backup berjalan dalam satu waktu; file hasil disimpan di
 * folder backups/ server (dibersihkan bila lebih dari 7 hari).
 */

const globalForBackup = globalThis as unknown as { pbbBackupRunning?: boolean };

export async function GET(_req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user as AppUser | undefined;
    if (!session || user?.role !== "ADMIN") {
      return new NextResponse("Unauthorized", { status: 401 });
    }
    if (globalForBackup.pbbBackupRunning) {
      return new NextResponse("Backup sedang berjalan, tunggu sampai selesai.", {
        status: 409,
      });
    }
    globalForBackup.pbbBackupRunning = true;
    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      const zipName = `PBB-Backup-Utuh-${timestamp}.zip`;
      const backupDir = resolveBackupPaths().backupDir;
      const destPath = path.join(/*turbopackIgnore: true*/ backupDir, zipName);
      await streamFullBackupToFile(destPath);

      // Bersihkan backup server lama (>7 hari), sisakan yang baru ini.
      try {
        const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
        for (const name of fs.readdirSync(/*turbopackIgnore: true*/ backupDir)) {
          if (!name.startsWith("PBB-Backup-Utuh-") || name === zipName) continue;
          const full = path.join(/*turbopackIgnore: true*/ backupDir, name);
          if (fs.statSync(/*turbopackIgnore: true*/ full).mtimeMs < cutoff) {
            fs.unlinkSync(/*turbopackIgnore: true*/ full);
          }
        }
      } catch {
        // pembersihan gagal tidak menggagalkan backup
      }

      const stat = fs.statSync(/*turbopackIgnore: true*/ destPath);
      const stream = Readable.toWeb(
        fs.createReadStream(/*turbopackIgnore: true*/ destPath)
      ) as ReadableStream;
      return new NextResponse(stream, {
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": `attachment; filename="${zipName}"`,
          "Content-Length": String(stat.size),
          "Cache-Control": "no-store",
        },
      });
    } finally {
      globalForBackup.pbbBackupRunning = false;
    }
  } catch (error) {
    console.error("Backup Error:", error);
    const message = error instanceof Error ? error.message : "Internal Server Error";
    return new NextResponse(message, { status: 500 });
  }
}
