/**
 * Pencarian WP untuk Peta WP (petugas login).
 * Murni fungsi agar bisa dites: endpoint mengambil baris tahun terpilih
 * lalu menyaring/mengurutkan di sini. NOP dicocokkan tanpa titik/strip,
 * nama/alamat/penarik tanpa peka huruf besar-kecil.
 */

export type WpSearchRow = {
  nop: string;
  namaWp: string;
  alamatObjek: string;
  dusun: string | null;
  rt: string | null;
  rw: string | null;
  paymentStatus: string;
  ketetapan: number;
  sisaTagihan: number;
  penarikNama: string | null;
};

export type WpSearchResult = WpSearchRow & {
  /** Jumlah bidang polygon dengan NOP ini di peta (0 = belum terpetakan). */
  jumlahBidang: number;
  terpetakan: boolean;
};

export function cleanNop(nop: string): string {
  return (nop || "").replace(/\D/g, "");
}

/** Hitung bidang per NOP bersih dari fitur GeoJSON peta WP. */
export function hitungBidangPerNop(features: Array<{ properties?: { fullNop?: string } | null }> | undefined): Map<string, number> {
  const map = new Map<string, number>();
  for (const f of features || []) {
    const nop = cleanNop(f?.properties?.fullNop || "");
    if (!nop) continue;
    map.set(nop, (map.get(nop) || 0) + 1);
  }
  return map;
}

function skorCocok(row: WpSearchRow, q: string, qDigits: string): number {
  const nopDigits = cleanNop(row.nop);
  let skor = -1;
  if (qDigits.length >= 4) {
    if (nopDigits === qDigits) skor = Math.max(skor, 100);
    else if (nopDigits.startsWith(qDigits)) skor = Math.max(skor, 80);
    else if (nopDigits.includes(qDigits)) skor = Math.max(skor, 60);
  }
  const nama = row.namaWp.toLowerCase();
  if (nama.startsWith(q)) skor = Math.max(skor, 70);
  else if (nama.includes(q)) skor = Math.max(skor, 50);
  if (row.alamatObjek.toLowerCase().includes(q)) skor = Math.max(skor, 40);
  if ((row.dusun || "").toLowerCase().includes(q)) skor = Math.max(skor, 35);
  if ((row.penarikNama || "").toLowerCase().includes(q)) skor = Math.max(skor, 30);
  return skor;
}

export function cariWp(
  rows: WpSearchRow[],
  query: string,
  bidangPerNop: Map<string, number>,
  limit = 15,
): WpSearchResult[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const qDigits = cleanNop(q);
  return rows
    .map((row) => ({ row, skor: skorCocok(row, q, qDigits) }))
    .filter((x) => x.skor >= 0)
    .sort((a, b) => b.skor - a.skor || a.row.namaWp.localeCompare(b.row.namaWp))
    .slice(0, Math.max(1, limit))
    .map(({ row }) => {
      const jumlahBidang = bidangPerNop.get(cleanNop(row.nop)) || 0;
      return { ...row, jumlahBidang, terpetakan: jumlahBidang > 0 };
    });
}

/** Satu WP persis per NOP (untuk tautan pin dari Detail Objek Pajak). */
export function wpPerNop(
  rows: WpSearchRow[],
  nop: string,
  bidangPerNop: Map<string, number>,
): WpSearchResult | null {
  const target = cleanNop(nop);
  if (!target) return null;
  const row = rows.find((r) => cleanNop(r.nop) === target);
  if (!row) return null;
  const jumlahBidang = bidangPerNop.get(target) || 0;
  return { ...row, jumlahBidang, terpetakan: jumlahBidang > 0 };
}
