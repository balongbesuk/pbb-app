"use client";

import { useEffect, useState } from "react";
import { useAppDialog } from "@/components/ui/app-dialog";
import { X, Scissors, Search, CheckCircle2, AlertTriangle, PenLine } from "lucide-react";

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
  current: { name: string; fullNop: string };
  /** Garis potong hasil gambar di peta ([lng,lat][]), null bila belum digambar */
  line: [number, number][] | null;
  drawing: boolean;
  onDrawLine: () => void;
  onClose: () => void;
  onSaved: () => void;
  container?: HTMLElement | null;
};

/**
 * Pecah bidang WP: bidang pertama tetap NOP asal, bidang kedua memakai NOP
 * data pajak yang belum terpetakan. Garis potong digambar melintasi bidang.
 */
export function WpSplitPanel({ tahun, current, line, drawing, onDrawLine, onClose, onSaved, container }: Props) {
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
    if (!selected || !line) return;
    if (
      !(await confirm({
        title: "Pecah bidang ini jadi dua?",
        description: `Bidang 1 (tetap): ${current.name} (${current.fullNop})\nBidang 2 (baru): ${selected.namaWp} (${selected.nop})\n\nGaris potong yang digambar jadi batas bersama kedua bidang.`,
        confirmLabel: "Ya, Pecah Bidang",
      }))
    )
      return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/peta/wp-split", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oldFullNop: current.fullNop, newFullNop: selected.nop, tahun, line }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Gagal memecah bidang");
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
    <div className="absolute top-4 left-4 z-[600] w-80 max-w-[calc(100%-2rem)] bg-white/95 dark:bg-zinc-900/95 backdrop-blur-xl rounded-2xl shadow-2xl border border-slate-200 dark:border-zinc-700 overflow-hidden flex flex-col max-h-[calc(100%-2rem)]">
      <div className="flex items-center justify-between px-4 py-3 bg-violet-600 text-white shrink-0">
        <div className="flex items-center gap-2">
          <Scissors className="w-4 h-4" />
          <span className="font-black text-sm uppercase tracking-widest">Pecah Bidang WP</span>
        </div>
        <button onClick={onClose} className="hover:bg-white/20 rounded-lg p-1 transition-colors" aria-label="Tutup">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-4 py-3 border-b border-slate-100 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 shrink-0">
        <div className="text-[9px] font-black uppercase tracking-widest text-slate-400">Bidang 1 · tetap NOP asal</div>
        <div className="text-xs font-black text-slate-800 dark:text-white truncate mt-1">{current.name}</div>
        <div className="text-[10px] text-slate-500 font-mono mt-0.5">{current.fullNop}</div>
        <p className="text-[10px] text-violet-700 dark:text-violet-300 font-bold leading-relaxed mt-2">
          1. Pilih NOP bidang 2 dari data pajak {tahun} yang belum terpetakan. 2. Gambar garis potong
          mulai dari luar bidang, melintasi bidang, berakhir di luar bidang. 3. Simpan.
        </p>
        <button
          onClick={onDrawLine}
          className={`mt-3 w-full text-[11px] font-black uppercase tracking-widest py-2 rounded-xl transition-colors flex items-center justify-center gap-2 ${
            drawing
              ? "bg-violet-100 text-violet-700 border border-violet-300"
              : "bg-violet-600 hover:bg-violet-700 text-white"
          }`}
        >
          <PenLine className="w-4 h-4" />
          {drawing ? "Gambar garis di peta, klik titik akhir 2x..." : line ? "Gambar Ulang Garis Potong" : "Gambar Garis Potong"}
        </button>
        {line && !drawing && (
          <p className="text-[10px] text-emerald-600 font-bold mt-2 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" /> Garis potong siap ({line.length} titik)
          </p>
        )}
      </div>

      {selected && (
        <div className="px-4 py-3 border-b border-slate-100 dark:border-zinc-700 shrink-0">
          <div className="text-[9px] font-black uppercase tracking-widest text-slate-400">Bidang 2 · NOP baru</div>
          <div className="text-xs font-black text-slate-800 dark:text-white truncate mt-1">{selected.namaWp}</div>
          <div className="text-[10px] text-slate-500 font-mono mt-0.5">{selected.nop}</div>
          <button
            onClick={handleSave}
            disabled={saving || !line}
            className="mt-3 w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-black uppercase tracking-widest py-2 rounded-xl transition-colors flex items-center justify-center gap-2"
          >
            {saving ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <Scissors className="w-4 h-4" />
            )}
            {saving ? "Menyimpan..." : line ? "Pecah Jadi Dua Bidang" : "Gambar Garis Dulu"}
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
            placeholder="Cari nama atau NOP bidang 2..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 text-[11px] rounded-lg border border-slate-200 dark:border-zinc-600 bg-white dark:bg-zinc-800 text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-300"
          />
        </div>
      </div>

      <div className="overflow-y-auto flex-1 min-h-0">
        {loading && (
          <div className="flex items-center justify-center py-8 gap-2 text-slate-400">
            <div className="w-4 h-4 border-2 border-violet-500 border-t-transparent rounded-full animate-spin" />
            <span className="text-xs">Memuat...</span>
          </div>
        )}
        {!loading && filtered.length === 0 && (
          <div className="py-8 px-4 text-center text-slate-400">
            <p className="text-xs font-bold">{search ? "Tidak ditemukan" : "Tidak ada NOP belum terpetakan"}</p>
            <p className="text-[10px] mt-1 leading-relaxed">
              NOP bidang 2 harus sudah ada di data pajak {tahun} dan belum terpetakan di bidang lain.
            </p>
          </div>
        )}
        {!loading &&
          filtered.map((wp) => (
            <button
              key={wp.nop}
              onClick={() => setSelected(selected?.nop === wp.nop ? null : wp)}
              className={`w-full text-left px-4 py-2.5 border-b border-slate-50 dark:border-zinc-800 hover:bg-violet-50 dark:hover:bg-zinc-800 transition-colors ${
                selected?.nop === wp.nop ? "bg-violet-100 dark:bg-violet-900/30 border-l-2 border-l-violet-500" : ""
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
