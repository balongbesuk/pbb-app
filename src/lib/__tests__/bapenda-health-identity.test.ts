import { describe, expect, it } from "vitest";
import {
  consecutiveFailures,
  evaluateCircuit,
  shouldAlertAdmin,
  type BapendaRunRecord,
} from "@/lib/bapenda-health";
import { compareBapendaIdentity } from "@/lib/bapenda-identity";
import { parseBapendaHtml } from "@/lib/bapenda-parse";

const now = new Date("2026-12-27T01:00:00Z");
const run = (outcome: BapendaRunRecord["outcome"], minutesAgo = 0): BapendaRunRecord => ({
  outcome,
  at: new Date(now.getTime() - minutesAgo * 60 * 1000),
});
const failures = (n: number, minutesAgo = 1) =>
  Array.from({ length: n }, () => run("gagal_koneksi", minutesAgo));

describe("circuit breaker sinkron Bapenda", () => {
  it("di bawah ambang tetap tertutup", () => {
    expect(evaluateCircuit(failures(4), now).open).toBe(false);
  });

  it("5 kegagalan beruntun membuka breaker selama cooldown", () => {
    const state = evaluateCircuit(failures(5, 1), now);
    expect(state.open).toBe(true);
    expect(state.retryAfterSeconds).toBeGreaterThan(0);
    expect(state.retryAfterSeconds).toBeLessThanOrEqual(600);
  });

  it("lewat cooldown percobaan berikutnya dibiarkan (half-open)", () => {
    expect(evaluateCircuit(failures(5, 11), now).open).toBe(false);
  });

  it("keberhasilan memutus rentetan; run diblokir tidak memperpanjang", () => {
    expect(consecutiveFailures([run("lunas"), ...failures(5)])).toBe(0);
    expect(consecutiveFailures([run("diblokir_breaker"), ...failures(5)])).toBe(5);
    expect(evaluateCircuit([run("diblokir_breaker", 0), ...failures(5, 11)], now).open).toBe(false);
  });

  it("peringatan admin hanya tepat saat mencapai ambang", () => {
    expect(shouldAlertAdmin(failures(5))).toBe(true);
    expect(shouldAlertAdmin(failures(6))).toBe(false);
    expect(shouldAlertAdmin(failures(4))).toBe(false);
  });
});

describe("beda nama/alamat Bapenda vs lokal", () => {
  it("nama sama beda gelar/ejaan kapital tidak ditandai", () => {
    const result = compareBapendaIdentity({
      namaLokal: "H. Contoh Warga",
      alamatLokal: "Dusun Krajan RT 01 RW 02",
      namaBapenda: "CONTOH WARGA",
      alamatBapenda: "DSN KRAJAN RT.01 RW.02 BALONGBESUK DIWEK",
    });
    expect(result.namaBeda).toBe(false);
    expect(result.alamatBeda).toBe(false);
  });

  it("nama pemilik berbeda jauh ditandai", () => {
    const result = compareBapendaIdentity({
      namaLokal: "Contoh Warga",
      alamatLokal: "Krajan",
      namaBapenda: "ORANG LAIN SEKALI",
      alamatBapenda: "KRAJAN",
    });
    expect(result.namaBeda).toBe(true);
  });

  it("data Bapenda kosong tidak ditandai", () => {
    const result = compareBapendaIdentity({
      namaLokal: "Contoh Warga",
      alamatLokal: "Krajan",
      namaBapenda: null,
      alamatBapenda: null,
    });
    expect(result.namaBeda).toBe(false);
    expect(result.alamatBeda).toBe(false);
  });
});

describe("identitas kepala halaman Bapenda", () => {
  it("nama dan alamat subjek/objek terbaca dari label", () => {
    const html = `<html><body><table>
      <tr><td>NOP</td><td>35.17.040.019.006-0093.0</td></tr>
      <tr><td>Nama Wajib Pajak</td><td>CONTOH WARGA</td></tr>
      <tr><td>Alamat Subjek Pajak</td><td>DSN KRAJAN</td></tr>
      <tr><td>Alamat Objek Pajak</td><td>KRAJAN RT 01 RW 02</td></tr></table>
      <table><tr><td>2026</td><td>43.774</td><td>0</td><td>0</td><td>0</td><td>43.774</td><td>0</td><td>43.774</td><td>30-09-2026</td><td>29-09-2026</td></tr></table>
      </body></html>`;
    const result = parseBapendaHtml(html, "351704001900600930", 2026);
    expect(result.namaBapenda).toBe("CONTOH WARGA");
    expect(result.alamatSubjekBapenda).toBe("DSN KRAJAN");
    expect(result.alamatObjekBapenda).toBe("KRAJAN RT 01 RW 02");
    expect(result.isPaid).toBe(true);
  });
});
