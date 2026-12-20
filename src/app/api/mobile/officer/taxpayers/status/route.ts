import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createAuditLog } from "@/app/actions/log-actions";
import { requireMobileAuth, unauthorizedMobileResponse } from "@/lib/mobile-auth";
import type { PaymentStatus, TaxData } from "@prisma/client";
import { notifyUser, notifyNopSubscribers } from "@/lib/push-notification";
import { buildPaymentLedgerEntry, recordPaymentLedger } from "@/lib/payment-ledger";
import {
  decideStatusSync,
  isValidClientOpId,
  parseIsoDate,
  resolveTanggalBayar,
} from "@/lib/mobile-sync";

// POST status pembayaran petugas. Mendukung antrean offline Android:
// - clientOpId (opsional): kunci idempotensi; kirim ulang operasi yang sama
//   mengembalikan hasil lama tanpa menerapkan ulang / notifikasi ulang.
// - baseStatus/baseUpdatedAt (opsional): keadaan saat petugas melihat data.
//   Bila server sudah berubah sejak itu dan status tujuan belum tercapai,
//   ditolak 409 SYNC_CONFLICT agar antrean lama tidak menimpa data baru
//   (mis. LUNAS dari sinkron Bapenda tidak diturunkan antrean basi).
// Tanpa field tersebut perilaku lama tetap: ubah status langsung.
export async function POST(req: Request) {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };

  try {
    let auth;
    try {
      auth = await requireMobileAuth(req);
    } catch {
      return unauthorizedMobileResponse(headers);
    }

    const body = await req.json().catch(() => null);
    const { taxId, status, clientOpId, baseStatus, baseUpdatedAt, queuedAt } = body ?? {};

    if (!taxId || !status) {
      return NextResponse.json({ success: false, error: "Data tidak lengkap" }, { status: 400, headers });
    }

    const validStatuses = ["LUNAS", "BELUM_LUNAS", "TIDAK_TERBIT", "SUSPEND"];
    if (!validStatuses.includes(status)) {
      return NextResponse.json({ success: false, error: "Status tidak valid" }, { status: 400, headers });
    }
    if (baseStatus != null && !validStatuses.includes(baseStatus)) {
      return NextResponse.json({ success: false, error: "Status dasar tidak valid" }, { status: 400, headers });
    }
    if (clientOpId != null && !isValidClientOpId(clientOpId)) {
      return NextResponse.json({ success: false, error: "clientOpId tidak valid" }, { status: 400, headers });
    }

    const numericTaxId = parseInt(String(taxId), 10);
    if (!Number.isFinite(numericTaxId)) {
      return NextResponse.json({ success: false, error: "ID pajak tidak valid" }, { status: 400, headers });
    }

    const paymentStatus = status as PaymentStatus;
    const baseDate = parseIsoDate(baseUpdatedAt);
    const queuedDate = parseIsoDate(queuedAt);

    type Outcome = "APPLIED" | "ALREADY" | "CONFLICT" | "DUPLICATE" | "MISMATCH" | "NOT_FOUND" | "FORBIDDEN";
    let result: { outcome: Outcome; taxData: TaxData | null; updatedTax: TaxData | null };
    try {
      result = await prisma.$transaction(async (tx) => {
        const taxData = await tx.taxData.findUnique({
          where: { id: numericTaxId },
        });

        if (!taxData) {
          return { outcome: "NOT_FOUND" as Outcome, taxData: null, updatedTax: null };
        }

        if (auth.role === "PENARIK" && taxData.penarikId !== auth.userId) {
          return { outcome: "FORBIDDEN" as Outcome, taxData: null, updatedTax: null };
        }

        // Kirim ulang operasi yang sama: kembalikan hasil lama.
        if (clientOpId) {
          const existing = await tx.mobileSyncOperation.findUnique({
            where: { clientOpId },
          });
          if (existing) {
            if (
              existing.userId !== auth.userId ||
              existing.taxId !== numericTaxId ||
              existing.status !== paymentStatus
            ) {
              return { outcome: "MISMATCH" as Outcome, taxData, updatedTax: taxData };
            }
            return {
              outcome: (existing.outcome === "CONFLICT" ? "CONFLICT" : "DUPLICATE") as Outcome,
              taxData,
              updatedTax: taxData,
            };
          }
        }

        const decision = decideStatusSync({
          currentStatus: taxData.paymentStatus,
          currentUpdatedAt: taxData.updatedAt,
          desiredStatus: paymentStatus,
          baseStatus: baseStatus ?? null,
          baseUpdatedAt: baseDate,
        });

        const recordOp = async (outcome: string) => {
          if (clientOpId) {
            await tx.mobileSyncOperation.create({
              data: {
                clientOpId,
                userId: auth.userId,
                taxId: numericTaxId,
                status: paymentStatus,
                outcome,
              },
            });
          }
        };

        if (decision === "already") {
          await recordOp("ALREADY");
          return { outcome: "ALREADY" as Outcome, taxData, updatedTax: taxData };
        }
        if (decision === "conflict") {
          await recordOp("CONFLICT");
          return { outcome: "CONFLICT" as Outcome, taxData, updatedTax: taxData };
        }

        const pembayaran = paymentStatus === "LUNAS" ? taxData.ketetapan : 0;
        const sisaTagihan = paymentStatus === "LUNAS" ? 0 : taxData.ketetapan;
        const updatedTax = await tx.taxData.update({
          where: { id: numericTaxId },
          data: {
            paymentStatus,
            pembayaran,
            sisaTagihan,
            tanggalBayar:
              paymentStatus === "LUNAS"
                ? resolveTanggalBayar(queuedDate, new Date())
                : null,
          },
        });
        // Catatan pembayaran dalam transaksi yang sama (hanya jalur APPLIED;
        // duplikat/konflik/sudah-sama tidak mencatat ledger baru).
        await recordPaymentLedger(tx, [
          buildPaymentLedgerEntry(taxData, updatedTax, {
            source: "MOBILE",
            actorId: auth.userId,
            actorName: auth.name ?? null,
            note: clientOpId ? `Sinkron antrean offline ${clientOpId}` : null,
          }),
        ]);
        await recordOp("APPLIED");
        return { outcome: "APPLIED" as Outcome, taxData, updatedTax };
      });
    } catch (error) {
      // Balapan dua kiriman clientOpId sama: yang kalah kena unique
      // constraint; perlakukan sebagai duplikat, bukan error 500.
      if (clientOpId && (error as { code?: string })?.code === "P2002") {
        const taxData = await prisma.taxData.findUnique({ where: { id: numericTaxId } });
        return NextResponse.json(
          { success: true, duplicate: true, message: "Operasi sudah diterima server.", data: taxData },
          { headers }
        );
      }
      throw error;
    }

    if (result.outcome === "NOT_FOUND") {
      return NextResponse.json({ success: false, error: "Data Wajib Pajak tidak ditemukan" }, { status: 404, headers });
    }
    if (result.outcome === "FORBIDDEN") {
      return NextResponse.json(
        { success: false, error: "Anda tidak diperbolehkan mengubah data milik penarik lain." },
        { status: 403, headers }
      );
    }
    if (result.outcome === "MISMATCH") {
      return NextResponse.json(
        { success: false, code: "IDEMPOTENCY_MISMATCH", error: "clientOpId sudah dipakai untuk operasi lain." },
        { status: 409, headers }
      );
    }

    const taxData = result.taxData as TaxData;
    const statusLabels: Record<string, string> = {
      "LUNAS": "LUNAS",
      "BELUM_LUNAS": "BELUM LUNAS (DIBATALKAN)",
      "SUSPEND": "SENGKETA",
      "TIDAK_TERBIT": "TIDAK TERBIT"
    };

    if (result.outcome === "CONFLICT") {
      return NextResponse.json(
        {
          success: false,
          code: "SYNC_CONFLICT",
          error: `Data di server sudah berubah menjadi ${statusLabels[taxData.paymentStatus] || taxData.paymentStatus}. Antrean tidak diterapkan.`,
          data: result.updatedTax,
        },
        { status: 409, headers }
      );
    }

    if (result.outcome === "DUPLICATE" || result.outcome === "ALREADY") {
      return NextResponse.json(
        {
          success: true,
          duplicate: result.outcome === "DUPLICATE",
          alreadyApplied: result.outcome === "ALREADY",
          message: `Status sudah ${statusLabels[status] || status} di server.`,
          data: result.updatedTax,
        },
        { headers }
      );
    }

    // Hanya perubahan yang benar-benar diterapkan yang dicatat & dinotifikasi.
    await createAuditLog(
      "UPDATE_STATUS_MOBILE",
      "TaxData",
      taxData.namaWp,
      `Petugas mengubah status pembayaran WP ${taxData.namaWp} menjadi ${statusLabels[status] || status}` +
        (clientOpId ? ` (sinkron antrean offline ${clientOpId}${queuedDate ? `, ditandai ${queuedDate.toISOString()}` : ""})` : ""),
      auth.userId
    );

    if (status === "LUNAS" || status === "BELUM_LUNAS") {
      const isLunas = status === "LUNAS";
      const penarikName = await prisma.user.findUnique({
        where: { id: auth.userId },
        select: { name: true },
      });

      const title = isLunas ? "✅ Setoran PBB Lunas" : "⚠️ Status Dibatalkan";
      const message = isLunas
        ? `${penarikName?.name || "Petugas"} mengkonfirmasi WP ${taxData.namaWp} telah membayar.`
        : `${penarikName?.name || "Petugas"} membatalkan pelunasan WP ${taxData.namaWp} menjadi Belum Lunas.`;

      const admins = await prisma.user.findMany({
        where: { role: { in: ["ADMIN", "PENGGUNA"] } },
        select: { id: true },
      });

      if (admins.length > 0) {
        await prisma.notification.createMany({
          data: admins.map((admin) => ({
            userId: admin.id,
            title,
            message,
            type: isLunas ? "ACCEPTED" : "INFO",
          })),
        });

        for (const admin of admins) {
          notifyUser(admin.id, title, message);
        }
      }

      const cleanNop = taxData.nop.replace(/\D/g, "");
      if (cleanNop.length >= 18) {
        const maskedNop = `${cleanNop.substring(0, 5)}...${cleanNop.substring(14)}`;
        const citizenTitle = isLunas ? "Pembayaran Diterima!" : "Pembayaran Dibatalkan";
        const citizenMessage = isLunas
          ? `Tagihan PBB Anda untuk NOP ${maskedNop} telah dinyatakan LUNAS di server pusat.`
          : `Pembayaran PBB untuk NOP ${maskedNop} telah dibatalkan menjadi BELUM LUNAS.`;
        notifyNopSubscribers(cleanNop, citizenTitle, citizenMessage);
      }
    }

    return NextResponse.json({
      success: true,
      message: `Status berhasil diubah menjadi ${statusLabels[status] || status}`,
      data: result.updatedTax
    }, { headers });

  } catch (error) {
    console.error("Taxpayer Status API Error:", error);
    const message = error instanceof Error ? error.message : "Internal Server Error";
    return NextResponse.json({ success: false, error: message }, { status: 500, headers });
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    },
  });
}
