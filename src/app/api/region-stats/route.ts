import { NextResponse } from "next/server";
import { resolveTahun } from "@/lib/tahun-aktif";
import { prisma } from "@/lib/prisma";

type AggregateRow = {
  rt?: string | null;
  rw?: string | null;
  dusun?: string | null;
  total: number | bigint;
  lunas: number | bigint | null;
};

const statsCache = new Map<string, { data: any; expiry: number }>();

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const tahun = await resolveTahun(searchParams.get("tahun"));

    const cacheKey = `region-stats:${tahun}`;
    const cached = statsCache.get(cacheKey);
    const nowTime = Date.now();
    if (cached && cached.expiry > nowTime) {
      return NextResponse.json(cached.data, {
        headers: {
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
        },
      });
    }

    const stats: Record<string, { total: number; lunas: number; percentage: number }> = {};

    const [rtRows, rwRows, dusunRows, desaRows, blokRows] = await Promise.all([
      prisma.$queryRaw<AggregateRow[]>`
        SELECT
          rt,
          rw,
          COUNT(*) AS total,
          SUM(CASE WHEN paymentStatus = 'LUNAS' THEN 1 ELSE 0 END) AS lunas
        FROM TaxData
        WHERE tahun = ${tahun}
          AND rt IS NOT NULL
          AND rt != ''
          AND rw IS NOT NULL
          AND rw != ''
        GROUP BY rt, rw
      `,
      prisma.$queryRaw<AggregateRow[]>`
        SELECT
          rw,
          COUNT(*) AS total,
          SUM(CASE WHEN paymentStatus = 'LUNAS' THEN 1 ELSE 0 END) AS lunas
        FROM TaxData
        WHERE tahun = ${tahun}
          AND rw IS NOT NULL
          AND rw != ''
        GROUP BY rw
      `,
      prisma.$queryRaw<AggregateRow[]>`
        SELECT
          dusun,
          COUNT(*) AS total,
          SUM(CASE WHEN paymentStatus = 'LUNAS' THEN 1 ELSE 0 END) AS lunas
        FROM TaxData
        WHERE tahun = ${tahun}
          AND dusun IS NOT NULL
          AND dusun != ''
        GROUP BY dusun
      `,
      prisma.$queryRaw<AggregateRow[]>`
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN paymentStatus = 'LUNAS' THEN 1 ELSE 0 END) AS lunas
        FROM TaxData
        WHERE tahun = ${tahun}
      `,
      prisma.$queryRaw<{ blok: string; total: number; lunas: number }[]>`
        SELECT
          SUBSTR(nop, INSTR(nop, '-') - 3, 3) as blok,
          COUNT(*) AS total,
          SUM(CASE WHEN paymentStatus = 'LUNAS' THEN 1 ELSE 0 END) AS lunas
        FROM TaxData
        WHERE tahun = ${tahun}
          AND nop LIKE '%-%'
        GROUP BY blok
      `,
    ]);

    for (const row of rtRows) {
      const rt = parseInt(String(row.rt), 10);
      const rw = parseInt(String(row.rw), 10);
      if (Number.isNaN(rt) || Number.isNaN(rw)) {
        continue;
      }

      const total = Number(row.total);
      const lunas = Number(row.lunas ?? 0);
      stats[`RT_${rt}RW_${rw}`] = { total, lunas, percentage: 0 };
    }

    for (const row of rwRows) {
      const rw = parseInt(String(row.rw), 10);
      if (Number.isNaN(rw)) {
        continue;
      }

      const total = Number(row.total);
      const lunas = Number(row.lunas ?? 0);
      stats[`RW_${rw}`] = { total, lunas, percentage: 0 };
    }

    for (const row of dusunRows) {
      const dusun = String(row.dusun ?? "").trim().toUpperCase();
      if (!dusun) {
        continue;
      }

      const total = Number(row.total);
      const lunas = Number(row.lunas ?? 0);
      stats[`DUSUN_${dusun}`] = { total, lunas, percentage: 0 };
    }

    // Process Blok Stats
    for (const row of blokRows) {
      const blok = String(row.blok || "").trim();
      if (!blok) continue;
      const total = Number(row.total);
      const lunas = Number(row.lunas ?? 0);
      stats[`BLOK_${blok}`] = { total, lunas, percentage: 0 };
    }

    const desaRow = desaRows[0];
    const totalAll = Number(desaRow?.total ?? 0);
    const lunasAll = Number(desaRow?.lunas ?? 0);
    stats["DESA_TOTAL"] = {
      total: totalAll,
      lunas: lunasAll,
      percentage: totalAll > 0 ? (lunasAll / totalAll) * 100 : 0,
    };

    // Hitung persentase untuk semua level
    for (const key of Object.keys(stats)) {
      const s = stats[key];
      s.percentage = s.total > 0 ? (s.lunas / s.total) * 100 : 0;
    }

    statsCache.set(cacheKey, { data: stats, expiry: Date.now() + 5 * 60 * 1000 });

    return NextResponse.json(stats, {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    });
  } catch (error) {
    console.error("Gagal menghitung statistik wilayah:", error);
    return NextResponse.json({}, { status: 500 });
  }
}
