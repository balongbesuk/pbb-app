import { Scale } from "lucide-react";
import { format } from "date-fns";
import { id } from "date-fns/locale";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getSelisihKetetapan } from "@/app/actions/bapenda-selisih-actions";
import { SelisihKetetapanActions } from "@/components/bapenda/selisih-ketetapan-actions";
import { formatDottedNop } from "@/lib/utils";

function rupiah(value: number) {
  return `Rp${value.toLocaleString("id-ID")}`;
}

export default async function SelisihKetetapanPage() {
  const rows = await getSelisihKetetapan();
  const totalSelisih = rows.reduce((sum, row) => sum + row.selisih, 0);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-3xl font-bold">
          <Scale className="text-primary h-8 w-8" />
          Selisih Ketetapan Bapenda
        </h1>
        <p className="text-muted-foreground mt-1">
          NOP yang ketetapan Bapenda-nya berbeda dari data lokal, ditemukan saat sinkron.
          Samakan ke Bapenda bila data lokal yang salah input, atau abaikan bila data lokal
          yang benar. Ketetapan lokal tidak pernah diubah otomatis.
        </p>
      </div>

      <Card className="overflow-hidden rounded-3xl border border-zinc-100 bg-white shadow-sm dark:border-zinc-900 dark:bg-zinc-950">
        <CardHeader className="border-b border-zinc-50 px-6 pt-6 pb-5 dark:border-zinc-900/50">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Menunggu Keputusan</CardTitle>
              <CardDescription>
                {rows.length > 0
                  ? `Total selisih ${rupiah(totalSelisih)} dari ${rows.length} temuan`
                  : "Tidak ada selisih ketetapan yang menunggu keputusan"}
              </CardDescription>
            </div>
            <div className="bg-primary/10 text-primary rounded-full px-4 py-1 text-xs font-black uppercase tracking-tight">
              {rows.length} Temuan
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {rows.length === 0 ? (
            <div className="text-muted-foreground p-12 text-center text-sm italic">
              Belum ada selisih ketetapan tercatat. Temuan baru muncul otomatis setiap sinkron
              Bapenda menemukan ketetapan yang berbeda.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm">
                <thead>
                  <tr className="border-b border-zinc-100 text-left text-xs tracking-wider text-zinc-500 uppercase dark:border-zinc-900">
                    <th className="px-6 py-3 font-bold">Wajib Pajak</th>
                    <th className="px-4 py-3 font-bold">Ketetapan Lokal</th>
                    <th className="px-4 py-3 font-bold">Ketetapan Bapenda</th>
                    <th className="px-4 py-3 font-bold">Selisih</th>
                    <th className="px-4 py-3 font-bold">Ditemukan</th>
                    <th className="px-6 py-3 font-bold">Keputusan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-50 dark:divide-zinc-900/50">
                  {rows.map((row) => (
                    <tr key={row.id} className="align-top">
                      <td className="px-6 py-4">
                        <div className="font-bold">{row.namaWp || "-"}</div>
                        <div className="text-muted-foreground font-mono text-xs">
                          {formatDottedNop(row.nop)} • {row.tahun}
                          {row.paymentStatus ? ` • ${row.paymentStatus}` : ""}
                        </div>
                        {row.basi && row.alasanTidakBisaSamakan && (
                          <Badge variant="outline" className="mt-2 border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                            {row.alasanTidakBisaSamakan}
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        {rupiah(row.ketetapanLokal)}
                        {row.ketetapanLokalSekarang !== null &&
                          row.ketetapanLokalSekarang !== row.ketetapanLokal && (
                            <div className="text-muted-foreground text-xs">
                              sekarang {rupiah(row.ketetapanLokalSekarang)}
                            </div>
                          )}
                      </td>
                      <td className="px-4 py-4 font-bold whitespace-nowrap">
                        {rupiah(row.ketetapanBapenda)}
                      </td>
                      <td
                        className={`px-4 py-4 font-bold whitespace-nowrap ${
                          row.selisih > 0 ? "text-rose-600" : "text-emerald-600"
                        }`}
                      >
                        {row.selisih > 0 ? "+" : ""}
                        {rupiah(row.selisih)}
                      </td>
                      <td className="text-muted-foreground px-4 py-4 whitespace-nowrap">
                        {format(new Date(row.createdAt), "dd MMM yyyy • HH:mm", { locale: id })}
                      </td>
                      <td className="px-6 py-4">
                        <SelisihKetetapanActions
                          id={row.id}
                          bisaSamakan={row.bisaSamakan}
                          alasanTidakBisaSamakan={row.alasanTidakBisaSamakan}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
