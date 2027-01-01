"use client";

import { useEffect, useState } from "react";
import { useAppDialog } from "@/components/ui/app-dialog";
import { X, UserRoundPen, Search, CheckCircle2, AlertTriangle } from "lucide-react";

type UnmappedNop = {
  nop: string;
  namaWp: string;
  dusun: string;
  rt: string;
  rw: string;
  paymentStatus: string;
};

type Props = {
  tahun: number;
  current: { name: string; fullNop: string; index?: number; geometry?: unknown };
  onClose: () => void;
  onSaved: () => void;
  container?: HTMLElement | null;
};

/**
 * Ganti pemilik/NOP bidang yang sudah terpetakan: polygon tetap,
 * pemilik baru dipilih dari NOP data pajak yang belum terpetakan.
 */
export function WpReassignPanel({ tahun, current, onClose, onSaved, container }: Props) {
  const { dialog, confirm } = useAppDialog(container);
  const [list, setList] = useState<UnmappedNop[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<UnmappedNop | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/gis-sync-report?tahun=${tahun}`)
      .then((r) => r.json())
      .then((d) => setList(d.missingFromGis || []))
      .catch(() => setError("Gagal memuat daftar NOP belum terpetakan"))
      .finally(() => setLoading(false));
  }, [tahun]);

  const q = search.toLowerCase();
  const filtered = list.filter(
    (w) =>
      w.nop.toLowerCase().includes(q) ||
      w.namaWp.toLowerCase().includes(q) ||
      w.dusun.toLowerCase().includes(q)
  );

  async function handleSave() {
    if (!selected) return;
    if (
      !(await confirm({
        title: "Ganti pemilik bidang ini?",
        description: `Lama: ${current.name} (${current.fullNop})\nBaru: ${selected.namaWp} (${selected.nop})\n\nGambar batas bidang tidak berubah.`,
        confirmLabel: "Ya, Ganti Pemilik",
      }))
    )
      return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/peta/wp-digitize", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oldFullNop: current.fullNop, newFullNop: selected.nop, tahun, clickedIndex: current.index, clickedGeometry: current.geometry }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Gagal mengganti pemilik");
      onSaved();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
    {dialog}
    <div className="absolute top-3 left-3 right-3 sm:right-auto z-[600] sm:w-80 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-xl rounded-2xl shadow-2xl border border-slate-200 dark:border-zinc-700 overflow-hidden flex flex-col max-h-[calc(100%-2rem)]">
      <div className="flex items-center justify-between px-3.5 py-2.5 bg-amber-600 text-white shrink-0">
        <div className="flex items-center gap-2">
          <UserRoundPen className="w-4 h-4" />
          <span className="font-black text-sm uppercase tracking-widest">Ganti Pemilik / NOP</span>
        </div>
        <button onClick={onClose} className="hover:bg-white/20 rounded-lg p-1 transition-colors" aria-label="Tutup">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 shrink-0">
        <div className="text-[9px] font-black uppercase tracking-widest text-slate-400">Bidang saat ini · batas tidak berubah</div>
        <div className="text-xs font-black text-slate-800 dark:text-white truncate mt-1">{current.name}</div>
        <div className="text-[10px] text-slate-500 font-mono mt-0.5">{current.fullNop}</div>
        <p className="text-[10px] text-amber-700 dark:text-amber-300 font-bold leading-relaxed mt-2">
          Pilih pemilik baru dari NOP data pajak {tahun} yang belum terpetakan.
        </p>
      </div>

      {selected && (
        <div className="px-4 py-3 border-b border-slate-100 dark:border-zinc-700 shrink-0">
          <div className="text-[9px] font-black uppercase tracking-widest text-slate-400">Pemilik baru</div>
          <div className="text-xs font-black text-slate-800 dark:text-white truncate mt-1">{selected.namaWp}</div>
          <div className="text-[10px] text-slate-500 font-mono mt-0.5">{selected.nop}</div>
          <button
            onClick={handleSave}
            disabled={saving}
            className="mt-2.5 w-full min-h-10 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-[11px] font-black uppercase tracking-widest py-2 rounded-xl transition-colors flex items-center justify-center gap-2"
          >
            {saving ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            {saving ? "Menyimpan..." : "Ganti Pemilik Bidang Ini"}
          </button>
        </div>
      )}

      {error && (
        <div className="px-4 py-2 bg-rose-50 dark:bg-rose-900/20 border-b border-rose-100 shrink-0">
          <div className="text-[10px] text-rose-600 font-bold flex items-center gap-1">
            <AlertTriangle className="w-3 h-3 shrink-0" /> {error}
          </div>
        </div>
      )}

      <div className="px-3 py-2 border-b border-slate-100 dark:border-zinc-700 shrink-0">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
          <input
            type="text"
            placeholder="Cari nama atau NOP baru..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 text-[11px] rounded-lg border border-slate-200 dark:border-zinc-600 bg-white dark:bg-zinc-800 text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-300"
          />
        </div>
      </div>

      <div className="overflow-y-auto flex-1 min-h-0">
        {loading && (
          <div className="flex items-center justify-center py-8 gap-2 text-slate-400">
            <div className="w-4 h-4 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
            <span className="text-xs">Memuat...</span>
          </div>
        )}
        {!loading && filtered.length === 0 && (
          <div className="py-8 px-4 text-center text-slate-400">
            <p className="text-xs font-bold">{search ? "Tidak ditemukan" : "Tidak ada NOP belum terpetakan"}</p>
            <p className="text-[10px] mt-1 leading-relaxed">
              NOP pemilik baru harus sudah ada di data pajak {tahun} dan belum terpetakan di bidang lain.
            </p>
          </div>
        )}
        {!loading &&
          filtered.map((wp) => (
            <button
              key={wp.nop}
              onClick={() => setSelected(selected?.nop === wp.nop ? null : wp)}
              className={`w-full text-left px-4 py-2.5 border-b border-slate-50 dark:border-zinc-800 hover:bg-amber-50 dark:hover:bg-zinc-800 transition-colors ${
                selected?.nop === wp.nop ? "bg-amber-100 dark:bg-amber-900/30 border-l-2 border-l-amber-500" : ""
              }`}
            >
              <div className="text-xs font-bold text-slate-800 dark:text-white truncate">{wp.namaWp}</div>
              <div className="text-[10px] text-slate-500 font-mono mt-0.5 truncate">{wp.nop}</div>
              <div className="text-[9px] text-slate-400 mt-0.5">
                RT {wp.rt} RW {wp.rw} · {wp.dusun}
              </div>
            </button>
          ))}
      </div>

      <div className="px-4 py-2 border-t border-slate-100 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 shrink-0">
        <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider text-center">
          {filtered.length} NOP belum terpetakan
        </p>
      </div>
    </div>
    </>
  );
}
