import { parseDocument, DomUtils } from "htmlparser2";
import type { Element } from "domhandler";

/** Semua elemen turunan dengan tag tertentu, urutan dokumen. */
function descendants(root: Element, tags: string[]): Element[] {
  const found: Element[] = [];
  const walk = (node: Element) => {
    for (const child of node.children) {
      if (child.type !== "tag") continue;
      const el = child as Element;
      if (tags.includes(el.tagName)) found.push(el);
      walk(el);
    }
  };
  walk(root);
  return found;
}

/** Baris tabel HTML sebagai teks sel td per tr. */
export function extractHtmlTableRows(html: string): string[][] {
  const doc = parseDocument(html);
  return descendants(doc as unknown as Element, ["tr"]).map((tr) =>
    descendants(tr, ["td"]).map((td) => DomUtils.getText(td).trim()),
  );
}

/**
 * Sel td beserta teks sel dua langkah sesudahnya (pola label : nilai
 * di halaman Bapenda), untuk pembacaan kepala halaman.
 */
export function extractHtmlLabelCells(html: string): { text: string; valueText: string }[] {
  const doc = parseDocument(html);
  return descendants(doc as unknown as Element, ["td"]).map((td) => {
    const next = DomUtils.nextElementSibling(td);
    const value = next ? DomUtils.nextElementSibling(next) : null;
    return {
      text: DomUtils.getText(td).trim(),
      valueText: value ? DomUtils.getText(value).trim() : "",
    };
  });
}

/**
 * Parser halaman cek bayar Bapenda Jombang (publik, tanpa login).
 *
 * Struktur halaman hasil: kepala berisi NOP utuh + nama/alamat wajib pajak,
 * lalu tabel 10 kolom:
 * TAHUN | KETETAPAN | TAGIHAN POKOK | TAGIHAN DENDA | TAGIHAN TOTAL |
 * BAYAR POKOK | BAYAR DENDA | BAYAR TOTAL | JATUH TEMPO | TANGGAL PEMBAYARAN
 *
 * Aturan lunas (sesuai halaman resmi): tagihan total tertulis angka 0
 * eksplisit. Sel kosong / "-" / teks tak terbaca BUKAN 0. Tanggal pembayaran
 * terisi saja tidak melunaskan bila tagihan sisa masih > 0 (pembayaran
 * sebagian), dan NOP di kepala halaman harus cocok dengan NOP yang diminta
 * sebelum baris tahunnya dipercaya.
 */

export interface BapendaParseResult {
  /** NOP di kepala halaman cocok dengan NOP yang diminta. */
  nopMatches: boolean;
  /** Baris tahun yang diminta ditemukan di tabel. */
  rowFound: boolean;
  /** Lunas: NOP cocok, baris ada, tagihan total angka 0 eksplisit. */
  isPaid: boolean;
  /** Ketetapan menurut Bapenda (td[1]); null bila sel tidak berisi angka. */
  ketetapanBapenda: number | null;
  /** Tagihan total tersisa (td[4]); null bila sel tidak berisi angka eksplisit. */
  tagihanTotal: number | null;
  /** Bayar pokok (td[5]); null bila tidak eksplisit. */
  bayarPokok: number | null;
  /** Bayar denda (td[6]); null bila tidak eksplisit. */
  bayarDenda: number | null;
  /** Bayar total termasuk denda (td[7]); null bila tidak eksplisit. */
  bayarTotal: number | null;
  /** Tanggal pembayaran mentah (td[9]). */
  paymentDateStr: string;
  /** Tanggal pembayaran terparse dan sah; null bila kosong/tidak sah. */
  paymentDate: Date | null;
  /** Nama wajib pajak di kepala halaman; null bila label tidak ditemukan. */
  namaBapenda: string | null;
  /** Alamat subjek pajak di kepala halaman; null bila tidak ditemukan. */
  alamatSubjekBapenda: string | null;
  /** Alamat objek pajak di kepala halaman; null bila tidak ditemukan. */
  alamatObjekBapenda: string | null;
}

/**
 * Baca nominal rupiah eksplisit: "43.774", "43.774,00", "0", "Rp 43.774".
 * Mengembalikan null untuk sel kosong, "-", atau teks yang bukan angka —
 * pemanggil tidak boleh menganggapnya 0.
 */
export function parseBapendaAmount(text: string): number | null {
  const cleaned = text
    .trim()
    .replace(/^rp\.?\s*/i, "")
    .replace(/\s+/g, "");
  if (!cleaned || cleaned === "-") return null;
  // Ribuan bertitik dan/atau desimal berkoma, atau angka polos.
  if (!/^-?\d{1,3}(\.\d{3})*(,\d+)?$/.test(cleaned) && !/^-?\d+(,\d+)?$/.test(cleaned)) {
    return null;
  }
  const value = Number(cleaned.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(value) ? value : null;
}

const MONTHS: Record<string, number> = {
  JAN: 0,
  FEB: 1,
  MAR: 2,
  APR: 3,
  MEI: 4,
  MAY: 4,
  JUN: 5,
  JUL: 6,
  AGT: 7,
  AUG: 7,
  SEP: 8,
  OKT: 9,
  OCT: 9,
  NOV: 10,
  DES: 11,
  DEC: 11,
};

/**
 * Parse tanggal pembayaran Bapenda "DD-MM-YYYY" / "DD-MON-YYYY" secara
 * ketat: komponen harus membentuk tanggal kalender yang sah
 * (00-00-0000 dan 31-02-2026 ditolak). Null bila tidak sah.
 */
export function parseBapendaDateStrict(dateStr: string): Date | null {
  const match = dateStr.trim().match(/^(\d{1,2})[-/](\d{1,2}|[A-Za-z]{3})[-/](\d{2,4})$/);
  if (!match) return null;

  const day = parseInt(match[1], 10);
  const monthPart = match[2].toUpperCase();
  let year = parseInt(match[3], 10);
  if (match[3].length === 2) year += 2000;

  const month = /^\d+$/.test(monthPart) ? parseInt(monthPart, 10) - 1 : MONTHS[monthPart];
  if (month === undefined || month < 0 || month > 11) return null;
  if (year < 2000 || year > 2100 || day < 1 || day > 31) return null;

  const date = new Date(year, month, day);
  // Tolak tanggal yang "meluber" ke bulan berikutnya (mis. 31-02).
  if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) {
    return null;
  }
  return date;
}

/**
 * Cari NOP utuh di teks halaman. NOP bisa tertulis polos 18 digit atau
 * berpisah titik/strip/spasi (35.17.040.019.006-0093.0). Token lain yang
 * kebetulan 18 digit tidak dihitung kecuali persis sama dengan yang diminta.
 */
export function pageContainsNop(html: string, cleanNop: string): boolean {
  const text = html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;?/gi, " ")
    .replace(/&amp;/gi, "&");
  const candidates = text.match(/\d[\d.\-\s]{15,30}\d/g) ?? [];
  return candidates.some((candidate) => candidate.replace(/\D/g, "") === cleanNop);
}

/**
 * Baca pasangan label-nilai di kepala halaman, mis.
 * <tr><td>Nama Wajib Pajak</td><td>...</td></tr>. Label dicocokkan
 * longgar (huruf besar/kecil, titik dua) agar perubahan kecil layout
 * tidak langsung menghilangkan identitas.
 */
function headerValue(
  rows: { label: string; value: string }[],
  labels: string[],
): string | null {
  for (const row of rows) {
    const label = row.label.trim().replace(/:$/, "").toUpperCase();
    if (!labels.includes(label)) continue;
    const text = row.value.trim().replace(/^:\s*/, "");
    if (text) return text;
  }
  return null;
}

export function parseBapendaHtml(html: string, cleanNop: string, tahun: number): BapendaParseResult {
  const doc = parseDocument(html);
  const trs = descendants(doc as unknown as Element, ["tr"]);
  const headerRows = trs
    .map((tr) => descendants(tr, ["td", "th"]))
    .filter((cells) => cells.length >= 2)
    .map((cells) => ({
      label: DomUtils.getText(cells[0]),
      value: DomUtils.getText(cells[1]),
    }));
  const nopMatches = pageContainsNop(html, cleanNop);
  const identity = {
    namaBapenda: headerValue(headerRows, ["NAMA WAJIB PAJAK", "NAMA WP", "NAMA"]),
    alamatSubjekBapenda: headerValue(headerRows, [
      "ALAMAT SUBJEK PAJAK",
      "ALAMAT WP",
      "ALAMAT WAJIB PAJAK",
    ]),
    alamatObjekBapenda: headerValue(headerRows, ["ALAMAT OBJEK PAJAK", "ALAMAT OP", "ALAMAT OBJEK"]),
  };

  let row: BapendaParseResult | null = null;

  for (const tr of trs) {
    if (row) break;
    const tds = descendants(tr, ["td"]);
    if (tds.length < 10) continue;
    if (DomUtils.getText(tds[0]).trim() !== tahun.toString()) continue;

    const cell = (index: number) => DomUtils.getText(tds[index]).trim();
    const tagihanTotal = parseBapendaAmount(cell(4));
    const paymentDateStr = cell(9) === "-" ? "" : cell(9);

    row = {
      nopMatches,
      rowFound: true,
      // Tagihan 0 eksplisit = lunas. Tanggal terisi tidak cukup:
      // pembayaran sebagian bertanggal dengan sisa > 0 tetap belum lunas.
      isPaid: nopMatches && tagihanTotal === 0,
      ketetapanBapenda: parseBapendaAmount(cell(1)),
      tagihanTotal,
      bayarPokok: parseBapendaAmount(cell(5)),
      bayarDenda: parseBapendaAmount(cell(6)),
      bayarTotal: parseBapendaAmount(cell(7)),
      paymentDateStr,
      paymentDate: paymentDateStr ? parseBapendaDateStrict(paymentDateStr) : null,
      ...identity,
    };
  }

  return (
    row ?? {
      nopMatches,
      rowFound: false,
      isPaid: false,
      ketetapanBapenda: null,
      tagihanTotal: null,
      bayarPokok: null,
      bayarDenda: null,
      bayarTotal: null,
      paymentDateStr: "",
      paymentDate: null,
      ...identity,
    }
  );
}
