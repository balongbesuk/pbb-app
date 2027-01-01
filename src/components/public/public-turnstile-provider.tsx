"use client";

import { createContext, useContext, useEffect, useRef, useState, useCallback } from "react";
import Script from "next/script";
import { usePublicThemeContext } from "./public-theme-provider";

export type TurnstileStatus = "loading" | "success" | "error" | "expired" | "idle";

interface PublicTurnstileContextValue {
  siteKey: string | null;
  turnstileToken: string | null;
  resetTurnstile: () => void;
  turnstileContainerRef: React.RefObject<HTMLDivElement | null>;
  turnstileStatus: TurnstileStatus;
  /** Sudah lolos Turnstile sekali; cookie sesi server berlaku 30 menit. */
  sessionVerified: boolean;
  markSessionVerified: () => void;
  expireSession: () => void;
}

const PublicTurnstileContext = createContext<PublicTurnstileContextValue>({
  siteKey: null,
  turnstileToken: null,
  resetTurnstile: () => {},
  turnstileContainerRef: { current: null },
  turnstileStatus: "idle",
  sessionVerified: false,
  markSessionVerified: () => {},
  expireSession: () => {},
});

export function PublicTurnstileProvider({ children, siteKey, initialVerified = false }: { children: React.ReactNode; siteKey?: string | null; initialVerified?: boolean }) {
  // Sitekey dibaca server saat runtime lalu diteruskan ke sini. JANGAN andalkan
  // NEXT_PUBLIC_* di client: nilai itu dibekukan saat build, jadi artefak hasil
  // build di luar server (copy .next/standalone) bisa tidak membawanya sementara
  // TURNSTILE_SECRET_KEY di server tetap menuntut token -> widget hilang,
  // pencarian selalu ditolak "Verifikasi Turnstile diperlukan".
  const turnstileSiteKey = siteKey?.trim() || null;
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [sessionVerified, setSessionVerified] = useState(initialVerified);
  const [turnstileStatus, setTurnstileStatus] = useState<TurnstileStatus>(
    initialVerified ? "success" : turnstileSiteKey ? "loading" : "idle"
  );
  const turnstileContainerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const { theme } = usePublicThemeContext();
  const isDark = theme === "dark";

  const initTurnstile = useCallback(() => {
    if (sessionVerified) return;
    if (
      typeof window !== "undefined" &&
      (window as any).turnstile &&
      turnstileContainerRef.current &&
      turnstileSiteKey
    ) {
      try {
        // Hapus widget lama jika sudah ada
        if (widgetIdRef.current) {
          try {
            (window as any).turnstile.remove(widgetIdRef.current);
          } catch (e) {
            // Abaikan jika sudah di-remove
          }
          widgetIdRef.current = null;
        }

        turnstileContainerRef.current.innerHTML = "";
        
        console.log("[Turnstile Provider] Rendering widget, theme:", isDark ? "dark" : "light");
        setTurnstileStatus("loading");
        
        const id = (window as any).turnstile.render(turnstileContainerRef.current, {
          sitekey: turnstileSiteKey,
          appearance: "always", // Selalu tampil: warga harus melihat verifikasinya, bukan widget gaib
          callback: (token: string) => {
            console.log("[Turnstile Provider] Token received successfully.");
            setTurnstileToken(token);
            setTurnstileStatus("success");
          },
          "expired-callback": () => {
            console.log("[Turnstile Provider] Token expired.");
            setTurnstileToken(null);
            setTurnstileStatus("expired");
          },
          "error-callback": (err: any) => {
            console.error("[Turnstile Provider] Error callback:", err);
            setTurnstileToken(null);
            setTurnstileStatus("error");
          },
          theme: isDark ? "dark" : "light",
        });
        widgetIdRef.current = id;
      } catch (e) {
        console.error("Turnstile render error:", e);
        setTurnstileStatus("error");
      }
    } else if (!turnstileSiteKey) {
      setTurnstileStatus("idle");
    }
  }, [isDark, turnstileSiteKey, sessionVerified]);

  const resetTurnstile = useCallback(() => {
    if (typeof window !== "undefined" && (window as any).turnstile && widgetIdRef.current) {
      console.log("[Turnstile Provider] Resetting turnstile widget.");
      try {
        setTurnstileToken(null);
        setTurnstileStatus("loading");
        (window as any).turnstile.reset(widgetIdRef.current);
      } catch (e) {
        console.error("Turnstile reset error:", e);
        initTurnstile();
      }
    } else {
      initTurnstile();
    }
  }, [initTurnstile]);

  useEffect(() => {
    if (!turnstileSiteKey || turnstileToken || sessionVerified) return;
    const timer = setTimeout(() => {
      setTurnstileStatus((s) => (s === "success" ? s : "error"));
    }, 20000);
    return () => clearTimeout(timer);
  }, [turnstileSiteKey, turnstileToken, turnstileStatus, sessionVerified]);

  // Render ulang jika script sudah ter-load dan ref/theme berubah
  useEffect(() => {
    if (typeof window !== "undefined" && (window as any).turnstile) {
      initTurnstile();
    }
  }, [initTurnstile]);

  const markSessionVerified = useCallback(() => {
    setSessionVerified(true);
    setTurnstileToken(null);
    setTurnstileStatus("success");
    if (typeof window !== "undefined" && (window as any).turnstile && widgetIdRef.current) {
      try { (window as any).turnstile.remove(widgetIdRef.current); } catch {}
      widgetIdRef.current = null;
    }
  }, []);

  const expireSession = useCallback(() => {
    setSessionVerified(false);
    setTurnstileToken(null);
    setTurnstileStatus(turnstileSiteKey ? "loading" : "idle");
  }, [turnstileSiteKey]);

  return (
    <PublicTurnstileContext.Provider value={{ siteKey: turnstileSiteKey, turnstileToken, resetTurnstile, turnstileContainerRef, turnstileStatus, sessionVerified, markSessionVerified, expireSession }}>
      {children}
      {turnstileSiteKey && !sessionVerified && (
        <>
          {/* Script dimuat secara terpusat */}
          <Script
            src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
            strategy="afterInteractive"
            onLoad={initTurnstile}
            onError={() => setTurnstileStatus("error")}
          />
        </>
      )}
    </PublicTurnstileContext.Provider>
  );
}

export function usePublicTurnstile() {
  return useContext(PublicTurnstileContext);
}
