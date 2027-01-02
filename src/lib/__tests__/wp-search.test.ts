import { describe, expect, it } from "vitest";
import { cariWp, hitungBidangPerNop, wpPerNop, type WpSearchRow } from "../wp-search";

const rows: WpSearchRow[] = [
  {
    nop: "35.17.040.019.006-0216.0",
    namaWp: "DEWI WIDYARTI",
    alamatObjek: "BALONGBESUK",
    dusun: "Balongbesuk",
    rt: "000",
    rw: "00",
    paymentStatus: "BELUM_LUNAS",
    ketetapan: 20000,
    sisaTagihan: 20000,
    penarikNama: "Hari Bayudi",
  },
  {
    nop: "35.17.040.019.006-0217.0",
    namaWp: "BUDI SANTOSO",
    alamatObjek: "MOJOSONGO",
    dusun: "Mojosongo",
    rt: "001",
    rw: "02",
    paymentStatus: "LUNAS",
    ketetapan: 50000,
    sisaTagihan: 0,
    penarikNama: null,
  },
];

const bidang = hitungBidangPerNop([
  { properties: { fullNop: "35.17.040.019.006-0216.0" } },
  { properties: { fullNop: "351704001900602160" } },
  { properties: { fullNop: "" } },
  {},
]);

describe("pencarian WP peta", () => {
  it("menghitung bidang ganda per NOP bersih", () => {
    expect(bidang.get("351704001900602160")).toBe(2);
  });

  it("mencari nama tanpa peka huruf dan menandai terpetakan", () => {
    const hasil = cariWp(rows, "dewi", bidang);
    expect(hasil).toHaveLength(1);
    expect(hasil[0].terpetakan).toBe(true);
    expect(hasil[0].jumlahBidang).toBe(2);
  });

  it("mencari NOP dengan atau tanpa titik-strip", () => {
    expect(cariWp(rows, "35170400190060217", bidang)[0]?.namaWp).toBe("BUDI SANTOSO");
    expect(cariWp(rows, "006-0217", bidang)[0]?.namaWp).toBe("BUDI SANTOSO");
  });

  it("mencari alamat dan penarik, yang belum terpetakan tetap tampil", () => {
    expect(cariWp(rows, "mojosongo", bidang)[0]?.terpetakan).toBe(false);
    expect(cariWp(rows, "hari", bidang)[0]?.namaWp).toBe("DEWI WIDYARTI");
  });

  it("query terlalu pendek tidak menghasilkan apa-apa", () => {
    expect(cariWp(rows, "d", bidang)).toEqual([]);
  });

  it("wpPerNop untuk tautan pin, null bila tidak ada", () => {
    expect(wpPerNop(rows, "35.17.040.019.006-0216.0", bidang)?.jumlahBidang).toBe(2);
    expect(wpPerNop(rows, "35.17.040.019.006-9999.0", bidang)).toBeNull();
  });
});
