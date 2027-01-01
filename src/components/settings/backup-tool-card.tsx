"use client";

import { useEffect, useState } from "react";

import { Download, DatabaseZap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RestoreAssignmentsButton } from "./restore-assignments-button";

import { RestoreDatabaseButton } from "./restore-database-button";

export function BackupToolCard() {
  // Tahun penugasan mengikuti tahun pajak aktif, bukan tahun yang di-hardcode:
  // sesudah tahun aktif diganti (mis. 2027), backup/restore tidak boleh
  // diam-diam menarik atau menimpa penugasan tahun sebelumnya.
  const [tahunPajak, setTahunPajak] = useState<number | null>(null);

  useEffect(() => {
    fetch("/api/village-config")
      .then((resp) => resp.json())
      .then((config) => {
        if (config.tahunPajak) setTahunPajak(config.tahunPajak);
      })
      .catch(() => {});
  }, []);

  return (
    <Card className="glass relative overflow-hidden border-none shadow-lg">
      <div className="absolute top-0 right-0 p-4 opacity-10">
        <DatabaseZap className="h-20 w-20" />
      </div>
      <CardHeader>
        <CardTitle className="text-lg">Backup & Restore Sistem</CardTitle>
        <CardDescription>
          Simpan dan pulihkan seluruh aplikasi: database, uploads, arsip digital, dan peta.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase opacity-60">
              Ekspor Excel
            </p>
            <Button
              variant="outline"
              className="border-primary/20 hover:bg-primary/5 w-full gap-2"
              disabled={tahunPajak === null}
              onClick={() => window.open(`/api/backup-assignments?tahun=${tahunPajak}`, "_blank")}
            >
              <Download className="h-4 w-4" />
              Backup Penugasan{tahunPajak ? ` ${tahunPajak}` : ""}
            </Button>
          </div>

          <div className="border-border/50 space-y-2 border-t pt-2">
            <p className="text-muted-foreground text-xs font-medium tracking-wider uppercase opacity-60">
              Impor Excel
            </p>
            {tahunPajak !== null && <RestoreAssignmentsButton tahun={tahunPajak} />}
            <p className="text-muted-foreground text-[10px] leading-tight italic">
              *Gunakan file hasil backup penugasan sebelumnya untuk memulihkan alokasi penarik
              secara masal.
            </p>
          </div>

          <div className="border-border/50 space-y-4 border-t pt-4">
            <p className="flex items-center gap-1 text-xs font-bold tracking-wider text-rose-600 uppercase opacity-80 dark:text-rose-400">
              <DatabaseZap className="h-3 w-3" /> BACKUP UTUH APLIKASI (ZIP)
            </p>
            <Button
              className="w-full gap-2 bg-emerald-600 font-bold text-white shadow-md hover:bg-emerald-700"
              onClick={() => window.open("/api/backup", "_blank")}
            >
              <Download className="h-4 w-4" />
              Backup Utuh
            </Button>

            <RestoreDatabaseButton />

            <p className="text-muted-foreground text-[10px] leading-tight italic">
              *Backup utuh berisi database, uploads, arsip digital, peta, dan template .env
              tanpa rahasia (secret tidak ikut, isi ulang saat pindah server). Restore
              memvalidasi checksum, membuat backup pengaman keadaan sekarang secara otomatis,
              lalu mengganti data; bila gagal di tengah jalan, data lama dipulihkan kembali.
              Simpan file backup di tempat aman karena berisi data WP.
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
