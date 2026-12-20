"use client";

import { useEffect, useState } from "react";
import { History, Loader2 } from "lucide-react";
import { getPaymentHistory } from "@/app/actions/tax-update-actions";
import { PAYMENT_LEDGER_SOURCE_LABELS } from "@/lib/payment-ledger";
import { formatCurrency, getPaymentStatusLabel } from "@/lib/utils";
import type { PaymentStatus } from "@prisma/client";

type HistoryEntry = {
  id: string;
  fromStatus: PaymentStatus | null;
  toStatus: PaymentStatus;
  amountBefore: number;
  amountAfter: number;
  sisaAfter: number;
  tanggalBayar: Date | string | null;
  tempatBayar: string | null;
  source: string;
  actorName: string | null;
  note: string | null;
  createdAt: Date | string;
};

function formatDateTime(value: Date | string | null): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Riwayat catatan pembayaran satu WP (admin & petugas pemilik data). */
export function PaymentHistory({ taxId }: { taxId: number }) {
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setEntries(null);
    setError(null);
    getPaymentHistory(taxId).then((res) => {
      if (cancelled) return;
      if (res.success) {
        setEntries(res.data as HistoryEntry[]);
      } else {
        setError(res.message || "Gagal memuat riwayat pembayaran.");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [taxId]);

  return (
    <div className="rounded-xl border border-zinc-100 bg-zinc-50/50 p-4 dark:border-zinc-800/50 dark:bg-zinc-900/30">
      <div className="mb-3 flex items-center gap-2">
        <History className="text-primary h-4 w-4" />
        <span className="text-muted-foreground text-xs font-bold uppercase">
          Riwayat Pembayaran
        </span>
      </div>

      {entries === null && !error && (
        <div className="text-muted-foreground flex items-center gap-2 text-xs">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Memuat riwayat…
        </div>
      )}
      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
      {entries !== null && entries.length === 0 && (
        <p className="text-muted-foreground text-xs">
          Belum ada catatan perubahan pembayaran untuk WP ini.
        </p>
      )}
      {entries !== null && entries.length > 0 && (
        <ul className="max-h-64 space-y-2 overflow-y-auto pr-1">
          {entries.map((entry) => (
            <li key={entry.id} className="rounded-lg bg-white/60 p-3 text-xs dark:bg-black/20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-black tracking-wide uppercase">
                  {entry.fromStatus
                    ? `${getPaymentStatusLabel(entry.fromStatus)} → ${getPaymentStatusLabel(entry.toStatus)}`
                    : `Data masuk: ${getPaymentStatusLabel(entry.toStatus)}`}
                </span>
                <span className="text-muted-foreground font-semibold">
                  {formatDateTime(entry.createdAt)}
                </span>
              </div>
              <div className="text-muted-foreground mt-1 space-y-0.5 font-medium">
                <p>
                  Pembayaran {formatCurrency(entry.amountBefore)} →{" "}
                  {formatCurrency(entry.amountAfter)} · Sisa {formatCurrency(entry.sisaAfter)}
                </p>
                <p>
                  {PAYMENT_LEDGER_SOURCE_LABELS[entry.source] ?? entry.source}
                  {entry.actorName ? ` oleh ${entry.actorName}` : ""}
                  {entry.tempatBayar ? ` · ${entry.tempatBayar}` : ""}
                  {entry.tanggalBayar ? ` · tgl bayar ${formatDateTime(entry.tanggalBayar)}` : ""}
                </p>
                {entry.note && <p className="italic">{entry.note}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
