import { NextResponse } from "next/server";
import { resolveTahun } from "@/lib/tahun-aktif";
export const dynamic = "force-dynamic";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { readWpJson } from "@/lib/wp-map";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const tahun = await resolveTahun(searchParams.get("tahun"));

  // Baca NOP dari peta WP privat (storage, bukan public/)
  const gisNops = new Set<string>(
    (readWpJson().features || []).map((f: any) => (f.properties?.fullNop || "").replace(/\D/g, ""))
  );

  // Ambil semua NOP dari database
  const dbWps = await prisma.taxData.findMany({
    where: { tahun },
    select: {
      nop: true,
      namaWp: true,
      alamatObjek: true,
      dusun: true,
      rt: true,
      rw: true,
      paymentStatus: true,
    },
    orderBy: { nop: "asc" },
  });

  // NOP ada di database tapi tidak ada di peta
  const missingFromGis = dbWps
    .filter((w) => !gisNops.has(w.nop.replace(/\D/g, "")))
    .map((w) => ({
      nop: w.nop,
      namaWp: w.namaWp,
      alamatObjek: w.alamatObjek,
      dusun: w.dusun || "-",
      rt: w.rt || "-",
      rw: w.rw || "-",
      paymentStatus: w.paymentStatus,
    }));

  // Hitung NOP ada di peta tapi tidak di database
  const dbNopSet = new Set(dbWps.map((w) => w.nop.replace(/\D/g, "")));
  const gisOnlyCount = [...gisNops].filter((n) => !dbNopSet.has(n)).length;

  return NextResponse.json({
    summary: {
      totalDb: dbWps.length,
      totalGis: gisNops.size,
      missingFromGis: missingFromGis.length,
      gisOnlyCount,
    },
    missingFromGis,
  });
}
