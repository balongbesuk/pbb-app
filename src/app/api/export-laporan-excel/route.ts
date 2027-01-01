import { NextRequest, NextResponse } from "next/server";
import { resolveTahun } from "@/lib/tahun-aktif";
import { prisma } from "@/lib/prisma";
import ExcelJS from "exceljs";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import path from "path";
import { sanitizeExcelCellValue, sanitizeExcelText } from "@/lib/export-safety";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return new NextResponse("Unauthorized", { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const tahun = await resolveTahun(searchParams.get("tahun"));

    // Fetch village config for header
    const configRow = await prisma.villageConfig.findFirst({
      where: { id: 1 },
      select: {
        namaDesa: true,
        kecamatan: true,
        kabupaten: true,
        logoUrl: true,
      },
    });
    const villageConfig = configRow || {
      namaDesa: "",
      kecamatan: "",
      kabupaten: "",
      logoUrl: null,
    };

    // Aggregate Data by Penarik and PaymentStatus
    const penarikStatsRaw = await prisma.taxData.groupBy({
      by: ["penarikId", "paymentStatus"],
      where: { tahun },
      _count: { nop: true },
      _sum: { ketetapan: true, pembayaran: true, sisaTagihan: true },
    });

    interface PenarikStat {
      penarikId: string | null;
      nop: number;
      ketetapan: number;
      pembayaran: number;
      sisaTagihan: number;
      lunas: number;
      belum: number;
      sengketa: number;
      tdkTerbit: number;
      name?: string;
      dusun?: string;
    }

    const map = new Map<string, PenarikStat>();
    penarikStatsRaw.forEach((s) => {
      const pId = s.penarikId || "unassigned";
      if (!map.has(pId)) {
        map.set(pId, { 
          penarikId: s.penarikId, 
          nop: 0, 
          ketetapan: 0, 
          pembayaran: 0, 
          sisaTagihan: 0, 
          lunas: 0, 
          belum: 0,
          sengketa: 0,
          tdkTerbit: 0
        });
      }
      const c = map.get(pId)!;
      c.nop += s._count.nop;
      c.ketetapan += s._sum.ketetapan || 0;
      c.pembayaran += s._sum.pembayaran || 0;
      c.sisaTagihan += s._sum.sisaTagihan || 0;
      if (s.paymentStatus === "LUNAS") c.lunas += s._count.nop;
      else if (s.paymentStatus === "BELUM_LUNAS") c.belum += s._count.nop;
      else if (s.paymentStatus === "SUSPEND") c.sengketa += s._count.nop;
      else if (s.paymentStatus === "TIDAK_TERBIT") c.tdkTerbit += s._count.nop;
    });

    const penarikStatsFlat = Array.from(map.values());

    const penarikUsers = await prisma.user.findMany({
      where: { role: "PENARIK" },
      select: { id: true, name: true, dusun: true },
    });

    const penarikMap = new Map<string, { name: string | null; dusun: string | null }>(
      penarikUsers.map((u: { id: string; name: string | null; dusun: string | null }) => [u.id, u])
    );

    const combinedStats = penarikStatsFlat
      .map((stat: PenarikStat) => ({
        ...stat,
        name: stat.penarikId
          ? penarikMap.get(stat.penarikId as string)?.name || "Penarik Tidak Ditemukan"
          : "Belum Dialokasikan",
        dusun: stat.penarikId
          ? penarikMap.get(stat.penarikId as string)?.dusun || ""
          : "",
      }))
      .sort((a, b) => (a.name || "").localeCompare(b.name || ""));

    // Calculate overall totals
    const totalWp = combinedStats.reduce((acc: number, curr: PenarikStat) => acc + curr.nop, 0);
    const totalWpLunas = combinedStats.reduce(
      (acc: number, curr: PenarikStat) => acc + curr.lunas,
      0
    );
    const totalWpBelumLunas = combinedStats.reduce(
      (acc: number, curr: PenarikStat) => acc + curr.belum,
      0
    );
    const totalTarget = combinedStats.reduce(
      (acc: number, curr: PenarikStat) => acc + (curr.ketetapan || 0),
      0
    );
    const totalRealisasi = combinedStats.reduce(
      (acc: number, curr: PenarikStat) => acc + (curr.pembayaran || 0),
      0
    );
    const totalSisa = combinedStats.reduce(
      (acc: number, curr: PenarikStat) => acc + (curr.sisaTagihan || 0),
      0
    );
    const overallPercent = totalTarget > 0 ? (totalRealisasi / totalTarget) * 100 : 0;

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "PBB Manager";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet(`Laporan Rekapitulasi ${tahun}`);

    // ─── KOP SURAT (Header Area) rows 1–5 ────────────────────────────────
    const COL_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L"];

    // Rows 1-4: header text (merged B1:L4, logo goes in A1:A4)
    sheet.mergeCells("B1:L4");
    const kopCell = sheet.getCell("B1");
    const kopLines: string[] = [];
    if (villageConfig.namaDesa) {
      kopLines.push(`PEMERINTAH DESA ${String(villageConfig.namaDesa).toUpperCase()}`);
    } else {
      kopLines.push("PEMERINTAH DESA");
    }
    if (villageConfig.kecamatan && villageConfig.kabupaten) {
      kopLines.push(
        `KECAMATAN ${String(villageConfig.kecamatan).toUpperCase()}, KABUPATEN ${String(villageConfig.kabupaten).toUpperCase()}`
      );
    }
    kopLines.push("");
    kopLines.push("LAPORAN REKAPITULASI PAJAK BUMI DAN BANGUNAN");
    kopLines.push(`TAHUN PAJAK ${tahun}`);

    kopCell.value = sanitizeExcelText(kopLines.join("\n"));
    kopCell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    kopCell.font = { bold: true, size: 12, name: "Arial" };
    for (let r = 1; r <= 4; r++) sheet.getRow(r).height = 18;

    // Insert logo image if available
    if (villageConfig.logoUrl) {
      try {
        const logoPath = path.join(
          /* turbopackIgnore: true */ process.cwd(),
          "public",
          String(villageConfig.logoUrl).replace(/^\//, "")
        );
        const ext = (String(villageConfig.logoUrl).split(".").pop() || "png").toLowerCase();
        const imageType: "png" | "jpeg" | "gif" = ext === "jpg" || ext === "jpeg" ? "jpeg" : ext === "gif" ? "gif" : "png";

        const imageId = workbook.addImage({
          filename: logoPath,
          extension: imageType,
        });

        sheet.addImage(imageId, "A1:B4");
      } catch (imgErr) {
        console.warn("Could not insert logo into Excel:", imgErr);
      }
    }

    // Row 5: blue separator strip
    sheet.mergeCells("A5:L5");
    sheet.getCell("A5").fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1A56DB" },
    };
    sheet.getRow(5).height = 4;

    // Row 6: empty spacer
    sheet.getRow(6).height = 8;

    // ─── COLUMN DEFINITIONS ───────────────────────────────────────────────
    sheet.columns = [
      { key: "no", width: 5 },
      { key: "penarikName", width: 30 },
      { key: "wilayah", width: 15 },
      { key: "totalWp", width: 10 },
      { key: "lunas", width: 10 },
      { key: "belum", width: 10 },
      { key: "sengketa", width: 10 },
      { key: "tdkTerbit", width: 10 },
      { key: "target", width: 22 },
      { key: "realisasi", width: 22 },
      { key: "sisa", width: 22 },
      { key: "persentase", width: 15 },
    ];

    // Header row at row 7
    const headerRowNum = 7;
    const headerRow = sheet.getRow(headerRowNum);
    headerRow.values = [
      sanitizeExcelText("No"),
      sanitizeExcelText("Penarik / Kolektor"),
      sanitizeExcelText("Wilayah"),
      sanitizeExcelText("Total WP"),
      sanitizeExcelText("Lunas"),
      sanitizeExcelText("Belum"),
      sanitizeExcelText("Sengketa"),
      sanitizeExcelText("Tdk Terbit"),
      sanitizeExcelText("Ketetapan (Target)"),
      sanitizeExcelText("Realisasi (Terbayar)"),
      sanitizeExcelText("Sisa Pagu"),
      sanitizeExcelText("Persentase (%)"),
    ];
    headerRow.font = { bold: true, name: "Arial", size: 10, color: { argb: "FFFFFFFF" } };
    headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1A56DB" } };
    headerRow.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    headerRow.height = 30;
    COL_LETTERS.forEach((col) => {
      sheet.getCell(`${col}${headerRowNum}`).border = {
        top: { style: "thin" },
        bottom: { style: "thin" },
        left: { style: "thin", color: { argb: "FFAAAAAA" } },
        right: { style: "thin", color: { argb: "FFAAAAAA" } },
      };
    });

    const currencyFormat = '"Rp"#,##0;[Red]\\-"Rp"#,##0';

    // ─── DATA ROWS ────────────────────────────────────────────────────────
    let rowIndex = headerRowNum + 1;
    combinedStats.forEach((stat, index) => {
      const target = stat.ketetapan || 0;
      const realisasi = stat.pembayaran || 0;
      const sisa = stat.sisaTagihan || 0;
      const percent = target > 0 ? (realisasi / target) * 100 : 0;

      const row = sheet.addRow({
        no: index + 1,
        penarikName: sanitizeExcelCellValue(stat.name || ""),
        wilayah: sanitizeExcelCellValue(stat.dusun || "-"),
        totalWp: stat.nop,
        lunas: stat.lunas,
        belum: stat.belum,
        sengketa: stat.sengketa,
        tdkTerbit: stat.tdkTerbit,
        target,
        realisasi,
        sisa,
        persentase: parseFloat(percent.toFixed(2)),
      });

      row.font = { name: "Arial", size: 10 };
      // Zebra striping
      if (index % 2 === 1) {
        row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF0F4FF" } };
      }
      row.alignment = { vertical: "middle" };
      COL_LETTERS.forEach((col) => {
        row.getCell(col).border = {
          top: { style: "hair", color: { argb: "FFDDDDDD" } },
          bottom: { style: "hair", color: { argb: "FFDDDDDD" } },
          left: { style: "hair", color: { argb: "FFDDDDDD" } },
          right: { style: "hair", color: { argb: "FFDDDDDD" } },
        };
      });

      rowIndex++;
    });

    // Currency formatting for data rows (Now I, J, K)
    for (let current = headerRowNum + 1; current < rowIndex; current++) {
      sheet.getCell(`I${current}`).numFmt = currencyFormat;
      sheet.getCell(`J${current}`).numFmt = currencyFormat;
      sheet.getCell(`K${current}`).numFmt = currencyFormat;
    }

    // ─── TOTAL ROW ────────────────────────────────────────────────────────
    const totalRow = sheet.addRow({
      no: "",
      penarikName: sanitizeExcelText("TOTAL KESELURUHAN"),
      wilayah: sanitizeExcelText("-"),
      totalWp: totalWp,
      lunas: totalWpLunas,
      belum: totalWpBelumLunas,
      sengketa: combinedStats.reduce((a,c)=>a+c.sengketa, 0),
      tdkTerbit: combinedStats.reduce((a,c)=>a+c.tdkTerbit, 0),
      target: totalTarget,
      realisasi: totalRealisasi,
      sisa: totalSisa,
      persentase: parseFloat(overallPercent.toFixed(2)),
    });

    totalRow.font = { bold: true, name: "Arial", size: 10 };
    totalRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF176" } };
    COL_LETTERS.forEach((col) => {
      totalRow.getCell(col).border = {
        top: { style: "medium", color: { argb: "FFAAAAAA" } },
        bottom: { style: "medium", color: { argb: "FFAAAAAA" } },
        left: { style: "thin", color: { argb: "FFDDDDDD" } },
        right: { style: "thin", color: { argb: "FFDDDDDD" } },
      };
    });
    sheet.getCell(`I${rowIndex}`).numFmt = currencyFormat;
    sheet.getCell(`J${rowIndex}`).numFmt = currencyFormat;
    sheet.getCell(`K${rowIndex}`).numFmt = currencyFormat;

    // ─── FOOTER ───────────────────────────────────────────────────────────
    sheet.addRow([]);
    const footerRow = sheet.addRow([
      sanitizeExcelText(`Dicetak: ${new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" })}`),
    ]);
    footerRow.font = { italic: true, size: 9, color: { argb: "FF888888" }, name: "Arial" };

    const buffer = await workbook.xlsx.writeBuffer();

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Disposition": `attachment; filename="Laporan_Rekapitulasi_PBB_${tahun}.xlsx"`,
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
    });
  } catch (error) {
    console.error("Export Error: ", error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
