import { prisma } from "@/lib/prisma";
import { resolveTahun } from "@/lib/tahun-aktif";
import { TaxDataTable } from "@/components/tax/tax-data-table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import type { AppUser } from "@/types/app";
import { Suspense } from "react";
import { TaxTableSkeleton } from "@/components/tax/table/tax-skeleton";
import { TaxAddManualDialog } from "@/components/tax/tax-add-manual-dialog";
import { redirect } from "next/navigation";
import { buildTaxWhereInput } from "@/lib/tax-query";
import { DashboardFilters } from "@/components/dashboard/dashboard-filters";


type FilterOptionsCacheItem = {
  uniqueDusuns: string[];
  uniqueRws: string[];
  uniqueRts: string[];
  uniqueBloks: string[];
  expiry: number;
};
const filterOptionsCache = new Map<number, FilterOptionsCacheItem>();

async function getCachedFilterOptions(tahun: number) {
  const now = Date.now();
  const cached = filterOptionsCache.get(tahun);
  if (cached && cached.expiry > now) {
    return cached;
  }

  // Distinct per kolom + blok dari segmen NOP di SQL: hasil belasan baris,
  // bukan seluruh WP tahun itu (distinct gabungan + nop = 1 baris per WP).
  const [dusunRows, rwRows, rtRows, blokRows] = await Promise.all([
    prisma.taxData.findMany({ where: { tahun }, select: { dusun: true }, distinct: ["dusun"] }),
    prisma.taxData.findMany({ where: { tahun }, select: { rw: true }, distinct: ["rw"] }),
    prisma.taxData.findMany({ where: { tahun }, select: { rt: true }, distinct: ["rt"] }),
    prisma.$queryRaw<{ blok: string }[]>`
      SELECT DISTINCT substr(replace(replace(nop, '.', ''), '-', ''), 11, 3) AS blok
      FROM TaxData
      WHERE tahun = ${tahun} AND length(replace(replace(nop, '.', ''), '-', '')) >= 13
    `,
  ]);

  const uniqueDusuns = dusunRows.map((o) => o.dusun).filter(Boolean) as string[];
  const uniqueRws = (rwRows.map((o) => o.rw).filter(Boolean) as string[]).sort();
  const uniqueRts = (rtRows.map((o) => o.rt).filter(Boolean) as string[]).sort();
  const uniqueBloks = blokRows.map((o) => o.blok).filter(Boolean).sort();

  const item: FilterOptionsCacheItem = {
    uniqueDusuns,
    uniqueRws,
    uniqueRts,
    uniqueBloks,
    expiry: now + 5 * 60 * 1000,
  };
  filterOptionsCache.set(tahun, item);
  return item;
}

export default async function DataPajakPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    page?: string;
    tahun?: string;
    dusun?: string;
    rw?: string;
    rt?: string;
    blok?: string;
    penarik?: string;
    regionStatus?: string;
    paymentStatus?: string;
  }>;
}) {
  const session = await getServerSession(authOptions);
  const currentUser = session?.user as AppUser | undefined;
  if (!currentUser) {
    redirect("/");
  }

  const params = await searchParams;
  const query = params.q || "";
  const page = parseInt(params.page || "1");
  const tahun = await resolveTahun(params.tahun);
  const filterDusun = params.dusun || "";
  const filterRw = params.rw || "";
  const filterRt = params.rt || "";
  const filterBlok = params.blok || "";
  const filterPenarik = params.penarik || "";
  const regionStatus = params.regionStatus || "all";
  const paymentStatus = params.paymentStatus || "all";
  const pageSize = 50;

  const whereClause = buildTaxWhereInput({
    tahun,
    q: query,
    dusun: filterDusun,
    rw: filterRw,
    rt: filterRt,
    blok: filterBlok,
    penarik: filterPenarik,
    regionStatus,
    paymentStatus,
  });

  const [data, total, penariks, filterOptions, dusunRefsRaw, villageRegions] = await Promise.all([
    prisma.taxData.findMany({
      where: whereClause,
      include: {
        penarik: {
          select: {
            id: true,
            name: true,
            phoneNumber: true,
            dusun: true,
            rt: true,
            rw: true,
          },
        },
      },
      orderBy: { nop: "asc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.taxData.count({
      where: whereClause,
    }),
    prisma.user.findMany({
      where: { role: "PENARIK" },
      select: { id: true, name: true, dusun: true, rt: true, rw: true },
    }),
    getCachedFilterOptions(tahun),
    prisma.dusunReference.findMany({
      select: { name: true },
      orderBy: { name: "asc" },
    }),
    prisma.villageRegion.findMany({
      select: { dusun: true, rw: true, rt: true },
    }),
  ]);

  const availableFilters = {
    dusun: filterOptions.uniqueDusuns,
    rw: filterOptions.uniqueRws,
    rt: filterOptions.uniqueRts,
    blok: filterOptions.uniqueBloks,
    penarik: penariks.map((p) => ({ id: p.id, name: p.name || "" })),
    dusunRefs: dusunRefsRaw.map((d) => d.name),
  };

  const configDusuns = Array.from(new Set(villageRegions.map(v => v.dusun))).sort();
  const configRws = Array.from(new Set(villageRegions.map(v => v.rw))).sort();
  const configRts = Array.from(new Set(villageRegions.map(v => v.rt))).sort();

  // Fallback to populated data if config is empty
  const passDusuns = configDusuns.length > 0 ? configDusuns : (availableFilters.dusunRefs.length > 0 ? availableFilters.dusunRefs : filterOptions.uniqueDusuns);
  const passRws = configRws.length > 0 ? configRws : filterOptions.uniqueRws;
  const passRts = configRts.length > 0 ? configRts : filterOptions.uniqueRts;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold">Data Pajak PBB</h1>
          <p className="text-muted-foreground mt-1 flex items-center gap-1.5 flex-wrap">
            Kelola dan pantau seluruh data pajak terdaftar tahun{" "}
            <span className="font-black text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-lg border border-emerald-200 dark:border-emerald-800">
              {tahun}
            </span>
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <Suspense fallback={<div className="h-9 w-[190px] animate-pulse bg-muted rounded-2xl" />}>
            <DashboardFilters />
          </Suspense>
          <TaxAddManualDialog
            dusunList={passDusuns}
            rwList={passRws}
            rtList={passRts}
          />
        </div>
      </div>

      <Card className="glass border-none shadow-xl">
        <CardHeader className="pb-0">
          <CardTitle>Daftar Wajib Pajak {tahun}</CardTitle>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<TaxTableSkeleton isMobile={false} />}>
            <TaxDataTable
              initialData={JSON.parse(JSON.stringify(data))}
              total={total}
              pageSize={pageSize}
              penariks={JSON.parse(JSON.stringify(penariks))}
              availableFilters={availableFilters}
              currentUser={currentUser}
            />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  );
}
