import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveTahun } from "@/lib/tahun-aktif";
import { readWpJson } from "@/lib/wp-map";
import { cariWp, hitungBidangPerNop, wpPerNop, type WpSearchRow } from "@/lib/wp-search";

/**
 * Pencarian WP untuk kotak cari di Peta WP — hanya petugas web login
 * (ADMIN/PENARIK), mengikuti tahun terpilih/aktif. Endpoint petugas/APK
 * yang sudah ada tidak diubah. Hasil menyertakan tanda terpetakan dari
 * file bidang WP privat.
 */
export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  const role = (session?.user as any)?.role;
  if (role !== "ADMIN" && role !== "PENARIK") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const tahun = await resolveTahun(searchParams.get("tahun"));
  const q = (searchParams.get("q") || "").trim();
  const nop = (searchParams.get("nop") || "").trim();
  if (!nop && q.length < 2) {
    return NextResponse.json({ tahun, results: [] });
  }

  const rows = await prisma.taxData.findMany({
    where: { tahun },
    select: {
      nop: true,
      namaWp: true,
      alamatObjek: true,
      dusun: true,
      rt: true,
      rw: true,
      paymentStatus: true,
      ketetapan: true,
      sisaTagihan: true,
      penarik: { select: { name: true } },
    },
  });
  const mapped: WpSearchRow[] = rows.map((r) => ({
    nop: r.nop,
    namaWp: r.namaWp,
    alamatObjek: r.alamatObjek,
    dusun: r.dusun,
    rt: r.rt,
    rw: r.rw,
    paymentStatus: r.paymentStatus,
    ketetapan: r.ketetapan,
    sisaTagihan: r.sisaTagihan,
    penarikNama: r.penarik?.name ?? null,
  }));
  const bidangPerNop = hitungBidangPerNop(readWpJson().features);

  if (nop) {
    const result = wpPerNop(mapped, nop, bidangPerNop);
    return NextResponse.json({ tahun, results: result ? [result] : [] });
  }
  return NextResponse.json({ tahun, results: cariWp(mapped, q, bidangPerNop, 15) });
}
