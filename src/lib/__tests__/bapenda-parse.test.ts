import { describe, expect, it } from "vitest";
import {
  pageContainsNop,
  parseBapendaAmount,
  parseBapendaDateStrict,
  parseBapendaHtml,
} from "@/lib/bapenda-parse";

const NOP = "351704001900600930";

function page({
  headerNop = "35.17.040.019.006-0093.0",
  rows = "",
}: {
  headerNop?: string;
  rows?: string;
}) {
  return `<html><body>
    <table><tr><td>NOP</td><td>${headerNop}</td></tr>
    <tr><td>Nama Wajib Pajak</td><td>CONTOH WARGA</td></tr></table>
    <table>
      <tr><th>TAHUN PAJAK</th><th>KETETAPAN PBB</th><th>TAGIHAN POKOK</th><th>TAGIHAN DENDA</th><th>TAGIHAN TOTAL</th><th>BAYAR POKOK</th><th>BAYAR DENDA</th><th>BAYAR TOTAL</th><th>JATUH TEMPO</th><th>TANGGAL PEMBAYARAN</th></tr>
      ${rows}
    </table></body></html>`;
}

function row(cells: string[]) {
  return `<tr>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`;
}

const LUNAS = row(["2026", "43.774", "0", "0", "0", "43.774", "1.500", "45.274", "30-09-2026", "29-09-2026"]);

describe("parseBapendaAmount", () => {
  it("membaca angka eksplisit termasuk 0 dan ribuan bertitik", () => {
    expect(parseBapendaAmount("0")).toBe(0);
    expect(parseBapendaAmount("43.774")).toBe(43774);
    expect(parseBapendaAmount("Rp 1.500.000,00")).toBe(1500000);
  });

  it("sel kosong/strip/teks bukan 0", () => {
    expect(parseBapendaAmount("")).toBeNull();
    expect(parseBapendaAmount("-")).toBeNull();
    expect(parseBapendaAmount("LUNAS")).toBeNull();
  });
});

describe("parseBapendaDateStrict", () => {
  it("menerima tanggal sah numerik dan nama bulan", () => {
    expect(parseBapendaDateStrict("29-09-2026")?.getDate()).toBe(29);
    expect(parseBapendaDateStrict("05-JAN-2026")?.getMonth()).toBe(0);
  });

  it("menolak tanggal tidak sah", () => {
    expect(parseBapendaDateStrict("00-00-0000")).toBeNull();
    expect(parseBapendaDateStrict("31-02-2026")).toBeNull();
    expect(parseBapendaDateStrict("2026-09-29")).toBeNull();
    expect(parseBapendaDateStrict("-")).toBeNull();
  });
});

describe("pageContainsNop", () => {
  it("menemukan NOP bertitik maupun polos, menolak NOP lain", () => {
    expect(pageContainsNop(page({ rows: LUNAS }), NOP)).toBe(true);
    expect(pageContainsNop(page({ headerNop: NOP, rows: LUNAS }), NOP)).toBe(true);
    expect(pageContainsNop(page({ headerNop: "35.17.040.019.006-0094.0", rows: LUNAS }), NOP)).toBe(false);
  });
});

describe("parseBapendaHtml", () => {
  it("tagihan 0 eksplisit = lunas, bayar total termasuk denda terbaca", () => {
    const result = parseBapendaHtml(page({ rows: LUNAS }), NOP, 2026);
    expect(result.nopMatches).toBe(true);
    expect(result.isPaid).toBe(true);
    expect(result.ketetapanBapenda).toBe(43774);
    expect(result.bayarDenda).toBe(1500);
    expect(result.bayarTotal).toBe(45274);
    expect(result.paymentDate?.getFullYear()).toBe(2026);
  });

  it("NOP kepala halaman tidak cocok = tidak lunas", () => {
    const result = parseBapendaHtml(
      page({ headerNop: "35.17.040.019.006-0094.0", rows: LUNAS }),
      NOP,
      2026
    );
    expect(result.rowFound).toBe(true);
    expect(result.nopMatches).toBe(false);
    expect(result.isPaid).toBe(false);
  });

  it("sel tagihan kosong bukan lunas", () => {
    const kosong = row(["2026", "43.774", "", "", "", "", "", "", "30-09-2026", "-"]);
    const result = parseBapendaHtml(page({ rows: kosong }), NOP, 2026);
    expect(result.tagihanTotal).toBeNull();
    expect(result.isPaid).toBe(false);
  });

  it("pembayaran sebagian bertanggal dengan sisa > 0 tidak lunas", () => {
    const sebagian = row(["2026", "43.774", "20.000", "0", "20.000", "23.774", "0", "23.774", "30-09-2026", "10-09-2026"]);
    const result = parseBapendaHtml(page({ rows: sebagian }), NOP, 2026);
    expect(result.isPaid).toBe(false);
    expect(result.tagihanTotal).toBe(20000);
    expect(result.paymentDate).not.toBeNull();
  });

  it("tanggal tidak sah tidak dipakai, tagihan 0 tetap lunas tanpa tanggal", () => {
    const tanggalRusak = row(["2026", "43.774", "0", "0", "0", "43.774", "0", "43.774", "30-09-2026", "00-00-0000"]);
    const result = parseBapendaHtml(page({ rows: tanggalRusak }), NOP, 2026);
    expect(result.isPaid).toBe(true);
    expect(result.paymentDate).toBeNull();
    expect(result.paymentDateStr).toBe("00-00-0000");
  });

  it("halaman tidak ditemukan / tahun lain = belum lunas", () => {
    expect(parseBapendaHtml("<html><body>Maaf Objek/NOP Tidak ditemukan</body></html>", NOP, 2026).isPaid).toBe(false);
    const tahunLain = row(["2025", "43.774", "0", "0", "0", "43.774", "0", "43.774", "30-09-2025", "29-09-2025"]);
    const result = parseBapendaHtml(page({ rows: tahunLain }), NOP, 2026);
    expect(result.rowFound).toBe(false);
    expect(result.isPaid).toBe(false);
  });
});
