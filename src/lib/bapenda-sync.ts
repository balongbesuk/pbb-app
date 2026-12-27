import { prisma } from "@/lib/prisma";
import { formatDottedNop } from "@/lib/utils";
import { checkRateLimit } from "@/lib/rate-limit";
import { notifyUser, notifyNopSubscribers } from "@/lib/push-notification";
import axios from "axios";
import { buildPaymentLedgerEntry, recordPaymentLedger } from "@/lib/payment-ledger";
import { parseBapendaHtml } from "@/lib/bapenda-parse";

const PUBLIC_BAPENDA_RATE_LIMIT = {
  limit: 10,
  windowMs: 60 * 1000,
};

export type BapendaSyncResponse =
  | { status: 200; body: { success: true; isPaid: true; message: string; date?: string } }
  | { status: 200; body: { success: true; isPaid: false; message: string } }
  | { status: 400 | 403 | 404 | 429 | 502 | 500; body: { error: string } };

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
    return {
      status: 502,
      body: {
        error:
          "Data Bapenda tidak cocok dengan NOP yang dicek. Sinkronisasi dibatalkan demi keamanan, coba lagi nanti atau hubungi petugas.",
      },
    };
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

    // Cocokkan ketetapan Bapenda dengan ketetapan lokal. Selisih dicatat
    // di audit untuk ditindaklanjuti admin, tidak diam-diam ditimpa.
    const ketetapanLokal = unpaidRecords.reduce((sum: number, record: { ketetapan: number }) => sum + record.ketetapan, 0);
    const ketetapanSelisih =
      parsed.ketetapanBapenda !== null && parsed.ketetapanBapenda !== ketetapanLokal
        ? parsed.ketetapanBapenda - ketetapanLokal
        : 0;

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
    return {
      status: 200,
      body: {
        success: true,
        isPaid: false,
        message: `Pembayaran sebagian tercatat di Bapenda pada ${parsed.paymentDateStr}, tagihan ${tahun} masih tersisa Rp${parsed.tagihanTotal.toLocaleString("id-ID")} dan BELUM lunas.`,
      },
    };
  }

  return {
    status: 200,
    body: {
      success: true,
      isPaid: false,
      message: `Tagihan ${tahun} masih BELUM lunas di server pusat.`,
    },
  };
}
