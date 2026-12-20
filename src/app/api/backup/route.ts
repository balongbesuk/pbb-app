import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import type { AppUser } from "@/types/app";
import { buildFullBackupZip } from "@/lib/full-backup";

/**
 * Backup aplikasi utuh (ZIP v2): database + uploads + arsip digital +
 * peta + env.template tanpa rahasia, lengkap dengan manifest checksum.
 * Hanya ADMIN — isi database termasuk data WP dan hash password.
 */
export async function GET(_req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user as AppUser | undefined;
    if (!session || user?.role !== "ADMIN") {
      return new NextResponse("Unauthorized", { status: 401 });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const zipName = `PBB-Backup-Utuh-${timestamp}.zip`;
    const { buffer } = await buildFullBackupZip();

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${zipName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Backup Error:", error);
    const message = error instanceof Error ? error.message : "Internal Server Error";
    return new NextResponse(message, { status: 500 });
  }
}
