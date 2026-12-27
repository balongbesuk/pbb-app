import { prisma } from "@/lib/prisma";
import { formatDottedNop } from "@/lib/utils";
import { checkRateLimit } from "@/lib/rate-limit";
import { notifyUser, notifyNopSubscribers } from "@/lib/push-notification";
import axios from "axios";
import { buildPaymentLedgerEntry, recordPaymentLedger } from "@/lib/payment-ledger";
import { parseBapendaHtml } from "@/lib/bapenda-parse";
import {
  evaluateCircuit,
  shouldAlertAdmin,
  type BapendaRunOutcome,
  type BapendaRunRecord,
} from "@/lib/bapenda-health";
import { compareBapendaIdentity } from "@/lib/bapenda-identity";
import {
  SELISIH_ACTION,
  isDuplicateSelisih,
  parseSelisihDetails,
} from "@/lib/bapenda-selisih";

const PUBLIC_BAPENDA_RATE_LIMIT = {
  limit: 10,
  windowMs: 60 * 1000,
};

export type BapendaSyncResponse =
  | { status: 200; body: { success: true; isPaid: true; message: string; date?: string } }
  | { status: 200; body: { success: true; isPaid: false; message: string } }
  | { status: 400 | 403 | 404 | 429 | 502 | 503 | 500; body: { error: string } };


/** Catat hasil satu run sinkron (pengaman kesehatan, saran 6). */
async function recordBapendaRun(
  outcome: BapendaRunOutcome,
  cleanNop: string,
  tahun: number,
  reason?: string
): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        action: "BAPENDA_SYNC_RUN",
        entity: "TaxData",
        details: JSON.stringify({ outcome, nop: cleanNop, tahun, ...(reason ? { reason } : {}) }),
      },
    });
  } catch (err) {
    console.error("Gagal mencatat run sinkron Bapenda:", err);
  }
}

async function recentBapendaRuns(): Promise<BapendaRunRecord[]> {
  const logs = await prisma.auditLog.findMany({
    where: { action: "BAPENDA_SYNC_RUN" },
    orderBy: { createdAt: "desc" },
    take: 30,
    select: { details: true, createdAt: true },
  });
  const runs: BapendaRunRecord[] = [];
  for (const log of logs) {
    try {
      const parsed = JSON.parse(log.details ?? "{}") as { outcome?: BapendaRunOutcome };
      if (parsed.outcome) runs.push({ outcome: parsed.outcome, at: log.createdAt });
    } catch {
      // Catatan rusak diabaikan, bukan dianggap kegagalan.
    }
  }
  return runs;
}

async function notifyAdmins(title: string, message: string): Promise<void> {
  try {
    const admins = await prisma.user.findMany({ where: { role: "ADMIN" }, select: { id: true } });
    if (admins.length === 0) return;
    await prisma.notification.createMany({
      data: admins.map((admin) => ({ userId: admin.id, title, message, type: "INFO" as const, link: "/admin/pajak" })),
    });
    for (const admin of admins) notifyUser(admin.id, title, message);
  } catch (err) {
    console.error("Gagal mengirim peringatan admin sinkron Bapenda:", err);
  }
}

/**
 * Catat kegagalan run; bila kegagalan beruntun tepat mencapai ambang
 * breaker, beri tahu admin sekali (Bapenda down / layout berubah).
 */
async function recordBapendaFailure(
  outcome: BapendaRunOutcome,
  cleanNop: string,
  tahun: number,
  reason: string
): Promise<void> {
  await recordBapendaRun(outcome, cleanNop, tahun, reason);
  try {
    const runs = await recentBapendaRuns();
    if (shouldAlertAdmin(runs)) {
      await notifyAdmins(
        "Sinkron Bapenda Bermasalah",
        `Sinkron Bapenda gagal beruntun (${reason}). Sinkron dihentikan sementara otomatis; periksa apakah server/layout Bapenda berubah.`
      );
    }
  } catch (err) {
    console.error("Gagal memeriksa kesehatan sinkron Bapenda:", err);
  }
}

export function buildJombangBapendaUrl(cleanNop: string) {
  const p1 = cleanNop.substring(0, 2);
  const p2 = cleanNop.substring(2, 4);
  const p3 = cleanNop.substring(4, 7);
  const p4 = cleanNop.substring(7, 10);
  const p5 = cleanNop.substring(10, 13);
  const p6 = cleanNop.substring(13, 17);
  const p7 = cleanNop.substring(17, 18);

  return `https://bapenda.jombangkab.go.id/cek-bayar/ceknopbayar-jmb.kab?module=pbb&kata=${p1}&kata1=${p2}&kata2=${p3}&kata3=${p4}&kata4=${p5}&kata5=${p6}&kata6=${p7}&viewpbb=`;
}

export async function syncBapendaStatus({
  nop,
  tahun,
  clientIp,
}: {
  nop: string;
  tahun: number;
  clientIp: string;
}): Promise<BapendaSyncResponse> {
  const cleanNop = nop.replace(/\D/g, "");

  if (!cleanNop || !tahun) {
    return { status: 400, body: { error: "NOP dan Tahun diperlukan." } };
  }

  if (cleanNop.length !== 18) {
    return {
      status: 400,
      body: { error: `NOP harus 18 digit angka (Terdeteksi ${cleanNop.length} digit: ${cleanNop}).` },
    };
  }

  const rateLimitKey = `public-bapenda:${clientIp}:${cleanNop}`;
  const rateLimitResult = await checkRateLimit(rateLimitKey, PUBLIC_BAPENDA_RATE_LIMIT);
  if (!rateLimitResult.allowed) {
    return {
      status: 429,
      body: {
        error: `Terlalu banyak percobaan sinkronisasi. Coba lagi dalam ${rateLimitResult.retryAfter} detik.`,
      },
    };
  }

  const config = await prisma.villageConfig.findFirst({ where: { id: 1 } });
  if (!config?.enableBapendaSync) {
    return {
      status: 403,
      body: { error: "Fitur Sinkronisasi Bapenda sedang dinonaktifkan oleh Admin." },
    };
  }

  // Bangun format NOP bertitik (karena di DB Jombang tersimpan "35.17.040.019.006-0093.0")
  const dottedNop = formatDottedNop(cleanNop);

  const taxRecords = await prisma.taxData.findMany({
    where: {
      tahun,
      OR: [{ nop }, { nop: cleanNop }, { nop: dottedNop }],
    },
    select: {
      id: true,
      nop: true,
      namaWp: true,
      alamatObjek: true,
      penarikId: true,
      ketetapan: true,
      paymentStatus: true,
      pembayaran: true,
      sisaTagihan: true,
      tanggalBayar: true,
      tempatBayar: true,
    },
  });

  if (taxRecords.length === 0) {
    return {
      status: 404,
      body: { error: "Data pajak tidak ditemukan untuk NOP dan tahun tersebut." },
    };
  }

  const unpaidRecords = taxRecords.filter((record) => record.paymentStatus !== "LUNAS");
  if (unpaidRecords.length === 0) {
    return {
      status: 200,
      body: {
        success: true,
        isPaid: true,
        message: "Data sudah berstatus LUNAS di sistem desa.",
      },
    };
  }

  // Circuit breaker: kegagalan beruntun (Bapenda down/layout berubah)
  // menghentikan sinkron sementara agar tidak menghajar server Bapenda.
  try {
    const circuit = evaluateCircuit(await recentBapendaRuns());
    if (circuit.open) {
      await recordBapendaRun("diblokir_breaker", cleanNop, tahun, `${circuit.consecutiveFailures} kegagalan beruntun`);
      return {
        status: 503,
        body: {
          error: `Sinkron Bapenda dihentikan sementara karena server Bapenda bermasalah beruntun. Coba lagi dalam ${Math.ceil(circuit.retryAfterSeconds / 60)} menit.`,
        },
      };
    }
  } catch (err) {
    // Gagal membaca catatan kesehatan tidak boleh mematikan sinkron.
    console.error("Gagal memeriksa circuit breaker Bapenda:", err);
  }

  let htmlText = "";
  const targetUrl = buildJombangBapendaUrl(cleanNop);
  
  try {
    console.log(`[Bapenda Sync] Requesting: ${targetUrl}`);
    const response = await axios.get(targetUrl, {
      timeout: 20000,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
        "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
        "Cache-Control": "no-cache",
        "Pragma": "no-cache",
        "Upgrade-Insecure-Requests": "1",
      },
      validateStatus: () => true,
    });

    if (response.status !== 200) {
      await recordBapendaFailure("gagal_http", cleanNop, tahun, `HTTP ${response.status} dari Bapenda`);
      return {
        status: 502,
        body: { error: "Gagal terhubung ke server Bapenda (Status HTTP tidak OK)." },
      };
    }
    
    htmlText = response.data;
  } catch (error) {
    let errorMessage = "Server Bapenda sedang tidak dapat diakses atau offline.";
    
    if (axios.isAxiosError(error)) {
      if (error.code === 'ECONNABORTED') {
        errorMessage = "Koneksi ke Bapenda timeout (Server lambat).";
      } else if (error.code === 'ENOTFOUND') {
        errorMessage = "Domain Bapenda tidak dapat ditemukan (DNS Error).";
      } else if (error.response) {
        errorMessage = `Bapenda merespon dengan status ${error.response.status}.`;
      } else if (error.request) {
        errorMessage = "Tidak ada respon dari server Bapenda (Kemungkinan IP Terblokir).";
      } else {
        errorMessage = `Gagal koneksi: ${error.message}`;
      }
    }

    console.error("[Bapenda Sync Error]:", error);
    await recordBapendaFailure("gagal_koneksi", cleanNop, tahun, errorMessage);

    return {
      status: 502,
      body: { error: errorMessage },
    };
  }
  const parsed = parseBapendaHtml(htmlText, cleanNop, tahun);
  const paymentDateStr = parsed.paymentDate ? parsed.paymentDateStr : "";

  // Baris tahun ada tetapi NOP kepala halaman tidak cocok: halaman itu
  // bukan milik NOP yang diminta (atau layout Bapenda berubah). Jangan
  // melunaskan siapa pun; gagal keras supaya ketahuan, bukan diam-diam.
  if (parsed.rowFound && !parsed.nopMatches) {
    console.error(
      `[Bapenda Sync] NOP kepala halaman tidak cocok untuk NOP ${cleanNop} tahun ${tahun}; sinkron dibatalkan.`
    );
    await recordBapendaFailure("layout_berubah", cleanNop, tahun, "NOP kepala halaman Bapenda tidak cocok");
    return {
      status: 502,
      body: {
        error:
          "Data Bapenda tidak cocok dengan NOP yang dicek. Sinkronisasi dibatalkan demi keamanan, coba lagi nanti atau hubungi petugas.",
      },
    };
  }

  // Peringatan beda nama/alamat (saran 8): cukup tandai untuk admin,
  // data lokal tidak diubah otomatis. Hanya bila NOP kepala halaman
  // cocok sehingga identitas di halaman memang milik NOP ini.
  if (parsed.nopMatches && (parsed.namaBapenda || parsed.alamatObjekBapenda || parsed.alamatSubjekBapenda)) {
    try {
      const comparison = compareBapendaIdentity({
        namaLokal: taxRecords[0]?.namaWp,
        alamatLokal: taxRecords[0]?.alamatObjek,
        namaBapenda: parsed.namaBapenda,
        alamatBapenda: parsed.alamatObjekBapenda ?? parsed.alamatSubjekBapenda,
      });
      if (comparison.namaBeda || comparison.alamatBeda) {
        const sejak = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const sudahDitandai = await prisma.auditLog.findFirst({
          where: {
            action: "BAPENDA_IDENTITY_MISMATCH",
            createdAt: { gte: sejak },
            details: { contains: cleanNop },
          },
          select: { id: true },
        });
        if (!sudahDitandai) {
          const bagian = [
            comparison.namaBeda ? `nama lokal "${taxRecords[0]?.namaWp}" vs Bapenda "${parsed.namaBapenda}"` : null,
            comparison.alamatBeda
              ? `alamat lokal "${taxRecords[0]?.alamatObjek}" vs Bapenda "${parsed.alamatObjekBapenda ?? parsed.alamatSubjekBapenda}"`
              : null,
          ].filter(Boolean).join("; ");
          await prisma.auditLog.create({
            data: {
              action: "BAPENDA_IDENTITY_MISMATCH",
              entity: "TaxData",
              entityId: taxRecords[0] ? String(taxRecords[0].id) : null,
              details: `NOP ${cleanNop} tahun ${tahun}: beda identitas kepala halaman Bapenda (${bagian}). Kemungkinan mutasi/balik nama belum tercatat; data lokal TIDAK diubah otomatis, periksa manual.`,
            },
          });
          await notifyAdmins(
            "Beda Nama/Alamat Bapenda",
            `NOP ${cleanNop}: ${bagian}. Kemungkinan mutasi belum tercatat, periksa manual.`
          );
        }
      }
    } catch (err) {
      console.error("Gagal menandai beda identitas Bapenda:", err);
    }
  }

  // Laporan selisih ketetapan (saran 4): ketetapan Bapenda dicocokkan
  // dengan ketetapan lokal data yang belum lunas, apa pun hasil sinkron
  // (lunas/belum/sebagian) — data DHKP yang salah input ketahuan sebelum
  // penagihan. Selisih dicatat terstruktur untuk halaman admin
  // /selisih-ketetapan; ketetapan lokal TIDAK diubah otomatis, admin
  // yang memutuskan samakan/abaikan. Selisih persis sama tidak dicatat
  // ulang, termasuk yang sudah diabaikan.
  const ketetapanLokal = unpaidRecords.reduce(
    (sum: number, record: { ketetapan: number }) => sum + record.ketetapan,
    0
  );
  const ketetapanSelisih =
    parsed.rowFound &&
    parsed.nopMatches &&
    parsed.ketetapanBapenda !== null &&
    parsed.ketetapanBapenda !== ketetapanLokal
      ? parsed.ketetapanBapenda - ketetapanLokal
      : 0;
  if (ketetapanSelisih !== 0 && parsed.ketetapanBapenda !== null) {
    try {
      const existingLogs = await prisma.auditLog.findMany({
        where: { action: SELISIH_ACTION, details: { contains: cleanNop } },
        orderBy: { createdAt: "desc" },
        take: 50,
        select: { id: true, details: true, createdAt: true },
      });
      const existing = existingLogs
        .map((log) => parseSelisihDetails(log.id, log.details, log.createdAt))
        .filter((entry) => entry !== null);
      const candidate = {
        nop: cleanNop,
        tahun,
        ketetapanBapenda: parsed.ketetapanBapenda,
        ketetapanLokal,
      };
      if (!isDuplicateSelisih(existing, candidate)) {
        await prisma.auditLog.create({
          data: {
            action: SELISIH_ACTION,
            entity: "TaxData",
            entityId: unpaidRecords[0] ? String(unpaidRecords[0].id) : null,
            details: JSON.stringify({
              ...candidate,
              namaWp: taxRecords[0]?.namaWp ?? "",
              selisih: ketetapanSelisih,
              recordIds: unpaidRecords.map((record) => record.id),
            }),
          },
        });
        await notifyAdmins(
          "Selisih Ketetapan Bapenda",
          `NOP ${cleanNop} tahun ${tahun}: ketetapan Bapenda Rp${parsed.ketetapanBapenda.toLocaleString("id-ID")} vs lokal Rp${ketetapanLokal.toLocaleString("id-ID")}. Periksa di menu Selisih Ketetapan.`
        );
      }
    } catch (err) {
      console.error("Gagal mencatat selisih ketetapan Bapenda:", err);
    }
  }

  if (parsed.isPaid) {
    const parsedTgl = parsed.paymentDate ?? new Date();

    // Catat bayar total dari Bapenda (termasuk denda) bila terbaca;
    // bila selnya kosong/0, jatuh ke ketetapan lokal seperti sebelumnya.
    // Bayar total hanya dipakai utuh untuk satu data; data ganda per
    // NOP+tahun tetap memakai ketetapan masing-masing agar tidak dobel.
    const pembayaranUntuk = (record: (typeof unpaidRecords)[number]) =>
      unpaidRecords.length === 1 && parsed.bayarTotal !== null && parsed.bayarTotal > 0
        ? parsed.bayarTotal
        : record.ketetapan;

    await prisma.$transaction(async (tx) => {
      for (const record of unpaidRecords) {
        await tx.taxData.update({
          where: { id: record.id },
          data: {
            paymentStatus: "LUNAS",
            pembayaran: pembayaranUntuk(record),
            sisaTagihan: 0,
            tanggalBayar: parsedTgl,
            tempatBayar: "Bapenda (Auto-Sync)",
            updatedAt: new Date(),
          },
        });
      }
      await recordPaymentLedger(
        tx,
        unpaidRecords.map((record) =>
          buildPaymentLedgerEntry(
            { ...record, tahun },
            {
              ...record,
              tahun,
              paymentStatus: "LUNAS",
              pembayaran: pembayaranUntuk(record),
              sisaTagihan: 0,
              tanggalBayar: parsedTgl,
              tempatBayar: "Bapenda (Auto-Sync)",
            },
            { source: "BAPENDA_SYNC", actorName: "Bapenda (Auto-Sync)" }
          )
        )
      );
    });

    const rincianBayar =
      parsed.bayarTotal !== null
        ? ` Bayar total Bapenda Rp${parsed.bayarTotal.toLocaleString("id-ID")}` +
          (parsed.bayarDenda ? ` (termasuk denda Rp${parsed.bayarDenda.toLocaleString("id-ID")})` : "") +
          "."
        : "";
    const rincianSelisih = ketetapanSelisih
      ? ` PERHATIAN: ketetapan Bapenda Rp${parsed.ketetapanBapenda?.toLocaleString("id-ID")} berbeda dari ketetapan lokal Rp${ketetapanLokal.toLocaleString("id-ID")} (selisih Rp${ketetapanSelisih.toLocaleString("id-ID")}); ketetapan lokal tidak diubah, periksa data.`
      : "";
    const detailsText = `Auto-Sync Bapenda: Wajib Pajak NOP ${cleanNop} (${taxRecords[0]?.namaWp || "Seseorang"}) telah LUNAS pada ${paymentDateStr || "Bapenda"}.${rincianBayar}${rincianSelisih}`;

    await prisma.auditLog.create({
      data: {
        action: "PUBLIC_BAPENDA_SYNC",
        entity: "TaxData",
        details: detailsText,
      },
    });

    try {
      const admins = await prisma.user.findMany({
        where: { role: "ADMIN" },
        select: { id: true },
      });
      const targetUsers = new Set<string>();
      admins.forEach((admin) => targetUsers.add(admin.id));
      unpaidRecords.forEach((record) => {
        if (record.penarikId) targetUsers.add(record.penarikId);
      });

      if (targetUsers.size > 0) {
        const notifData = Array.from(targetUsers).map((userId) => ({
          userId,
          title: "Lunas Bapenda Otomatis",
          message: `Wajib Pajak ${taxRecords[0]?.namaWp || "N/A"} (NOP ${cleanNop}) baru saja lunas via server Bapenda.`,
          type: "ACCEPTED" as const,
          link: "/admin/pajak",
        }));

        await prisma.notification.createMany({ data: notifData });

        // Kirim Push Notification ke petugas
        for (const userId of Array.from(targetUsers)) {
          notifyUser(userId, "Lunas Bapenda Otomatis", `Wajib Pajak ${taxRecords[0]?.namaWp || "N/A"} (NOP ${cleanNop}) baru saja lunas.`);
        }
      }
      
      // Kirim Push Notification ke warga yang mensubscribe NOP ini (tanpa full NOP)
      const maskedNop = `${cleanNop.substring(0, 5)}...${cleanNop.substring(14)}`;
      notifyNopSubscribers(cleanNop, "Pembayaran Diterima!", `Tagihan PBB Anda untuk NOP ${maskedNop} telah dinyatakan LUNAS di server pusat.`);
      
    } catch (notifErr) {
      console.error("Gagal mengirim notifikasi:", notifErr);
    }

    await recordBapendaRun("lunas", cleanNop, tahun);
    return {
      status: 200,
      body: {
        success: true,
        isPaid: true,
        date: paymentDateStr,
        message: `Otomatis dilunaskan! Tercatat dibayar pada ${paymentDateStr || "Bapenda"}`,
      },
    };
  }

  // Pembayaran sebagian: tanggal bayar terisi tetapi tagihan sisa > 0.
  // Tetap BELUM lunas; sampaikan sisanya, jangan dilunaskan.
  if (
    parsed.rowFound &&
    parsed.nopMatches &&
    parsed.tagihanTotal !== null &&
    parsed.tagihanTotal > 0 &&
    parsed.paymentDate
  ) {
    await recordBapendaRun("sebagian", cleanNop, tahun);
    return {
      status: 200,
      body: {
        success: true,
        isPaid: false,
        message: `Pembayaran sebagian tercatat di Bapenda pada ${parsed.paymentDateStr}, tagihan ${tahun} masih tersisa Rp${parsed.tagihanTotal.toLocaleString("id-ID")} dan BELUM lunas.`,
      },
    };
  }

  await recordBapendaRun(parsed.rowFound ? "belum_lunas" : "tidak_ditemukan", cleanNop, tahun);
  return {
    status: 200,
    body: {
      success: true,
      isPaid: false,
      message: `Tagihan ${tahun} masih BELUM lunas di server pusat.`,
    },
  };
}
