import { createHmac, timingSafeEqual } from "crypto";

/**
 * Sesi terverifikasi Turnstile: token Turnstile hanya sekali pakai, jadi
 * setelah satu verifikasi berhasil server menerbitkan cookie bertanda tangan
 * (HMAC) berumur pendek. Pencarian berikutnya dalam masa itu tidak perlu
 * memuat ulang widget. Rate limit pencarian tetap berlaku seperti biasa.
 */
export const TURNSTILE_SESSION_COOKIE = "pbb_turnstile_verified";
export const TURNSTILE_SESSION_MAX_AGE = 30 * 60; // 30 menit

function sessionSecret(): string | null {
  const secret = process.env.NEXTAUTH_SECRET || process.env.TURNSTILE_SECRET_KEY;
  return secret ? secret.replace(/['"]/g, "").trim() || null : null;
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createTurnstileSession(now = Date.now()): string | null {
  const secret = sessionSecret();
  if (!secret) return null;
  const exp = String(now + TURNSTILE_SESSION_MAX_AGE * 1000);
  return `${exp}.${sign(exp, secret)}`;
}

export function isTurnstileSessionValid(value: string | undefined | null, now = Date.now()): boolean {
  const secret = sessionSecret();
  if (!secret || !value) return false;
  const [exp, sig] = value.split(".");
  if (!exp || !sig || !/^\d+$/.test(exp)) return false;
  if (Number(exp) <= now) return false;
  const expected = Buffer.from(sign(exp, secret));
  const actual = Buffer.from(sig);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
