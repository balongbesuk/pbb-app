import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { requireMobileAuth } from "@/lib/mobile-auth";
import { readWpJsonRaw } from "@/lib/wp-map";

/**
 * Peta bidang WP (NOP lengkap + nama) hanya untuk petugas login
 * (web ADMIN/PENARIK atau aplikasi Android petugas ber-token).
 * Publik tidak lagi bisa mengambil /maps/wp.json.
 */
export async function GET(req: Request) {
  let isOfficer = false;
  const session = await getServerSession(authOptions);
  const role = (session?.user as any)?.role;
  if (role === "ADMIN" || role === "PENARIK") isOfficer = true;
  if (!isOfficer) {
    try {
      await requireMobileAuth(req);
      isOfficer = true;
    } catch {}
  }
  if (!isOfficer) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { raw, etag } = readWpJsonRaw();
  // Revalidasi tiap muat: hasil edit langsung tampil, tetapi bila file belum
  // berubah server cukup membalas 304 tanpa mengirim ulang ribuan polygon.
  const headers = {
    "Cache-Control": "private, max-age=0, must-revalidate",
    ETag: etag,
  };
  if (req.headers.get("if-none-match") === etag) {
    return new NextResponse(null, { status: 304, headers });
  }
  return new NextResponse(raw, {
    headers: { ...headers, "Content-Type": "application/json" },
  });
}
