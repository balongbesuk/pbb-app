import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { requireMobileAuth } from "@/lib/mobile-auth";
import { readWpJson } from "@/lib/wp-map";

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
  return NextResponse.json(readWpJson(), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
