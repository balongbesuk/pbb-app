"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/server-auth";
import {
  SELISIH_ACTION,
  SELISIH_RESOLUSI_ACTION,
  buildPendingSelisih,
  parseResolusiDetails,
  parseSelisihDetails,
  planSamakanSelisih,
  type KeputusanSelisih,
  type SelisihKetetapan,
} from "@/lib/bapenda-selisih";

export interface SelisihKetetapanRow extends SelisihKetetapan {
  /** Ketetapan lokal saat ini (jumlah data terkait), null bila data hilang. */
  ketetapanLokalSekarang: number | null;
  paymentStatus: string | null;
  /** Temuan basi: data lokal sudah berubah sejak temuan dicatat. */
  basi: boolean;
  /** Boleh disamakan langsung (data tunggal dan belum berubah). */
  bisaSamakan: boolean;
  alasanTidakBisaSamakan: string | null;
}

async function loadPendingSelisih(): Promise<SelisihKetetapan[]> {
  const logs = await prisma.auditLog.findMany({
    where: { action: { in: [SELISIH_ACTION, SELISIH_RESOLUSI_ACTION] } },
    orderBy: { createdAt: "desc" },
    take: 1000,
    select: { id: true, action: true, details: true, createdAt: true },
  });
  const entries: SelisihKetetapan[] = [];
  const resolvedIds = new Set<string>();
  for (const log of logs) {
    if (log.action === SELISIH_ACTION) {
      const entry = parseSelisihDetails(log.id, log.details, log.createdAt);
      if (entry) entries.push(entry);
    } else {
      const resolusi = parseResolusiDetails(log.details);
      if (resolusi) resolvedIds.add(resolusi.selisihId);
    }
  }
  return buildPendingSelisih(entries, resolvedIds);
}

/** Daftar selisih ketetapan yang menunggu keputusan admin. */
export async function getSelisihKetetapan(): Promise<SelisihKetetapanRow[]> {
  await requireAdmin();
  const pending = await loadPendingSelisih();
  if (pending.length === 0) return [];

  const recordIds = [...new Set(pending.flatMap((entry) => entry.recordIds))];
  const records = await prisma.taxData.findMany({
    where: { id: { in: recordIds } },
    select: { id: true, ketetapan: true, paymentStatus: true },
  });
  const byId = new Map(records.map((record) => [record.id, record]));

  return pending.map((entry) => {
    const current = entry.recordIds
      .map((id) => byId.get(id))
      .filter((record) => record !== undefined);
    const plan = planSamakanSelisih(entry, current);
    return {
      ...entry,
      ketetapanLokalSekarang:
        current.length > 0 ? current.reduce((sum, record) => sum + record.ketetapan, 0) : null,
      paymentStatus: current[0]?.paymentStatus ?? null,
      basi: !plan.ok,
      bisaSamakan: plan.ok,
      alasanTidakBisaSamakan: plan.ok ? null : plan.reason,
    };
  });
}

async function resolveSelisih(id: string, keputusan: KeputusanSelisih) {
  const { userId } = await requireAdmin();
  const pending = await loadPendingSelisih();
  const entry = pending.find((item) => item.id === id);
  if (!entry) {
    return { success: false, message: "Temuan selisih tidak ditemukan atau sudah diputuskan." };
  }

  if (keputusan === "disamakan") {
    const current = await prisma.taxData.findMany({
      where: { id: { in: entry.recordIds } },
      select: { id: true, ketetapan: true, paymentStatus: true },
    });
    const plan = planSamakanSelisih(entry, current);
    if (!plan.ok) return { success: false, message: plan.reason };

    await prisma.$transaction(async (tx) => {
      await tx.taxData.update({
        where: { id: plan.recordId },
        data: {
          ketetapan: plan.ketetapanBaru,
          sisaTagihan: plan.sisaTagihanBaru,
          updatedAt: new Date(),
        },
      });
      await tx.auditLog.create({
        data: {
          action: SELISIH_RESOLUSI_ACTION,
          entity: "TaxData",
          entityId: String(plan.recordId),
          userId,
          details: JSON.stringify({
            selisihId: entry.id,
            keputusan,
            nop: entry.nop,
            tahun: entry.tahun,
            ketetapanLama: entry.ketetapanLokal,
            ketetapanBaru: plan.ketetapanBaru,
          }),
        },
      });
    });
    revalidatePath("/selisih-ketetapan");
    revalidatePath("/data-pajak");
    return {
      success: true,
      message: `Ketetapan NOP ${entry.nop} tahun ${entry.tahun} disamakan ke Bapenda: Rp${plan.ketetapanBaru.toLocaleString("id-ID")}.`,
    };
  }

  await prisma.auditLog.create({
    data: {
      action: SELISIH_RESOLUSI_ACTION,
      entity: "TaxData",
      entityId: entry.recordIds[0] ? String(entry.recordIds[0]) : null,
      userId,
      details: JSON.stringify({
        selisihId: entry.id,
        keputusan,
        nop: entry.nop,
        tahun: entry.tahun,
        ketetapanBapenda: entry.ketetapanBapenda,
        ketetapanLokal: entry.ketetapanLokal,
      }),
    },
  });
  revalidatePath("/selisih-ketetapan");
  return {
    success: true,
    message: `Selisih ketetapan NOP ${entry.nop} tahun ${entry.tahun} diabaikan; data lokal tidak diubah.`,
  };
}

/** Samakan ketetapan lokal ke ketetapan Bapenda (admin). */
export async function samakanSelisihKetetapan(id: string) {
  try {
    return await resolveSelisih(id, "disamakan");
  } catch (error) {
    console.error("Gagal menyamakan selisih ketetapan:", error);
    return { success: false, message: error instanceof Error ? error.message : "Gagal menyamakan ketetapan." };
  }
}

/** Abaikan temuan selisih tanpa mengubah data lokal (admin). */
export async function abaikanSelisihKetetapan(id: string) {
  try {
    return await resolveSelisih(id, "diabaikan");
  } catch (error) {
    console.error("Gagal mengabaikan selisih ketetapan:", error);
    return { success: false, message: error instanceof Error ? error.message : "Gagal mengabaikan selisih." };
  }
}
