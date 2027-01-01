import { prisma } from "@/lib/prisma";

/**
 * Tahun pajak aktif dari konfigurasi desa — satu-satunya patokan tahun
 * untuk dashboard, publik, peta GIS, laporan, penugasan, dan endpoint APK.
 * Tahun kalender hanya cadangan bila konfigurasi belum ada.
 */
export async function getTahunAktif(): Promise<number> {
  try {
    const config = await prisma.villageConfig.findFirst({
      where: { id: 1 },
      select: { tahunPajak: true },
    });
    return config?.tahunPajak || new Date().getFullYear();
  } catch {
    return new Date().getFullYear();
  }
}

/** Parameter tahun eksplisit dihormati; tanpa parameter mengikuti tahun aktif. */
export async function resolveTahun(param: string | null | undefined): Promise<number> {
  const parsed = param ? parseInt(param, 10) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : getTahunAktif();
}
