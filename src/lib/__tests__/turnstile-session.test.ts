import { afterEach, describe, expect, it } from "vitest";
import { createTurnstileSession, isTurnstileSessionValid } from "@/lib/turnstile-session";

const NOW = 1_800_000_000_000;

afterEach(() => {
  delete process.env.NEXTAUTH_SECRET;
  delete process.env.TURNSTILE_SECRET_KEY;
});

describe("turnstile session", () => {
  it("valid sepanjang kunjungan, batas aman server 12 jam", () => {
    process.env.NEXTAUTH_SECRET = "rahasia-uji";
    const value = createTurnstileSession(NOW);
    expect(value).toBeTruthy();
    expect(isTurnstileSessionValid(value, NOW + 11 * 60 * 60 * 1000)).toBe(true);
    expect(isTurnstileSessionValid(value, NOW + 13 * 60 * 60 * 1000)).toBe(false);
  });

  it("menolak tanda tangan palsu dan nilai rusak", () => {
    process.env.NEXTAUTH_SECRET = "rahasia-uji";
    const value = createTurnstileSession(NOW)!;
    expect(isTurnstileSessionValid(value.replace(/.$/, "x"), NOW)).toBe(false);
    expect(isTurnstileSessionValid("bukan-token", NOW)).toBe(false);
    expect(isTurnstileSessionValid(undefined, NOW)).toBe(false);
  });

  it("tanpa secret tidak menerbitkan sesi", () => {
    expect(createTurnstileSession(NOW)).toBeNull();
    expect(isTurnstileSessionValid("123.abc", NOW)).toBe(false);
  });
});
