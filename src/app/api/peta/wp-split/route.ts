import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { readWpJson, writeWpJson } from "@/lib/wp-map";
import { prisma } from "@/lib/prisma";
import { resolveTahun } from "@/lib/tahun-aktif";
import { cleanNop } from "@/lib/wp-reassign";
import { splitWpFeature } from "@/lib/wp-split";

// POST - Pecah satu bidang WP jadi dua bidang NOP berbeda dengan garis potong.
// Bidang pertama tetap NOP asal; NOP bidang kedua wajib ada di data pajak
// tahun terpilih dan belum terpetakan. Nama diambil dari database.
export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user || (session.user as any).role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { oldFullNop, newFullNop, tahun: tahunParam, line } = await req.json();
    if (!oldFullNop || !newFullNop || !line) {
      return NextResponse.json(
        { error: "oldFullNop, newFullNop, dan garis potong diperlukan" },
        { status: 400 }
      );
    }
    const tahun = await resolveTahun(tahunParam != null ? String(tahunParam) : null);

    const rows = await prisma.taxData.findMany({
      where: { tahun },
      select: { nop: true, namaWp: true },
    });
    const target = rows.find((r) => cleanNop(r.nop) === cleanNop(newFullNop));
    if (!target) {
      return NextResponse.json(
        { error: `NOP bidang baru tidak ada di data pajak ${tahun}. Impor/perbarui data pajak dulu, baru pecah bidang.` },
        { status: 404 }
      );
    }

    const wpData = readWpJson();
    const result = splitWpFeature(wpData.features || [], oldFullNop, target.nop, target.namaWp, line);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    wpData.features = result.features;
    writeWpJson(wpData);
    return NextResponse.json({ success: true, kept: result.kept, added: result.added });
  } catch (err) {
    console.error("[wp-split] Error:", err);
    return NextResponse.json({ error: "Gagal memecah bidang" }, { status: 500 });
  }
}
