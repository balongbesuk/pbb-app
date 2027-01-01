import { getVillageConfig } from "@/app/actions/settings-actions";
import { toTitleCase } from "@/lib/utils";
import { PublicTabs } from "@/components/public/public-tabs";
import { MapPin } from "lucide-react";
import { PublicThemeWrapper } from "@/components/public/public-theme-wrapper";
import { PublicNav } from "@/components/public/public-nav";
import { PublicSelfService } from "@/components/public/public-self-service";
import { PublicGithubIcon } from "@/components/public/public-github-icon";
import { TurnstileWidget } from "@/components/public/turnstile-widget";
import dynamic from "next/dynamic";
import { cookies } from "next/headers";
import { isTurnstileSessionValid, TURNSTILE_SESSION_COOKIE } from "@/lib/turnstile-session";
// Notifikasi sosial (framer-motion) bukan konten utama: muat terpisah
const SocialProofNotification = dynamic(() => import("@/components/public/social-proof-notification").then(m => m.SocialProofNotification));
import "./public.css";

// Enable caching with revalidation every 30 seconds to support BFCache
export const revalidate = 30;

export default async function IndexPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string }>;
}) {
  const resolvedParams = searchParams ? await searchParams : undefined;
  const q = resolvedParams?.q || "";
  const config = await getVillageConfig();
  const rawNamaDesa = config?.namaDesa || "";
  const namaDesa = rawNamaDesa ? toTitleCase(rawNamaDesa) : "";
  const tahunPajak = config?.tahunPajak || new Date().getFullYear();
  const kecamatan = config?.kecamatan ? toTitleCase(config.kecamatan) : "";
  // Dibaca runtime di server (bukan dibekukan saat build) agar artefak copy
  // .next/standalone tetap membawa sitekey yang sama dengan secret di server.
  const turnstileSiteKey =
    process.env.TURNSTILE_SITE_KEY || process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || null;
  const kabupaten = config?.kabupaten ? toTitleCase(config.kabupaten) : "";
  // Sesi Turnstile per kunjungan: sudah terverifikasi -> widget tidak dimuat lagi.
  const turnstileVerified = isTurnstileSessionValid(
    (await cookies()).get(TURNSTILE_SESSION_COOKIE)?.value
  );

  return (
    <PublicThemeWrapper turnstileSiteKey={turnstileSiteKey} turnstileVerified={turnstileVerified} className="relative flex flex-col items-center pt-32 pb-12 px-6 sm:px-10 font-sans">
      <PublicNav 
        namaDesa={namaDesa}
        kecamatan={kecamatan}
        kabupaten={kabupaten}
        logoUrl={config?.logoUrl || null}
        updatedAt={config?.updatedAt}
      />

      <main className="w-full max-w-4xl flex-1 flex flex-col items-center justify-center gap-12 mt-12 sm:mt-20">
        <div className="text-center space-y-4 max-w-2xl px-4 animate-in fade-in slide-in-from-bottom-8 duration-1000 fill-mode-both">
          <TurnstileWidget />
          <h1 className="public-heading text-4xl sm:text-5xl md:text-6xl font-black tracking-tight leading-[1.1]">
            Cek Tagihan &amp; Bayar <span className="public-heading-accent block sm:inline mt-1 sm:mt-0 px-2 bg-clip-text text-transparent pb-2 font-black">PBB</span> Lebih Mudah.
          </h1>
          <p className="public-subtext text-base sm:text-lg font-medium">
            {namaDesa 
              ? `Sistem Informasi Pelayanan Pajak Desa ${namaDesa}, Kecamatan ${kecamatan}, ${kabupaten}.` 
              : "Sistem Informasi Pelayanan Pajak Bumi dan Bangunan (PBB Manager)."} Cukup ketik nama atau NOP Anda.
          </p>
        </div>

        <div className="w-full animate-in fade-in slide-in-from-bottom-12 duration-1000 delay-200 fill-mode-both">
          <PublicTabs 
            tahunPajak={tahunPajak} 
            showNominalPajak={config?.showNominalPajak || false}
            enablePublicGis={config?.enablePublicGis ?? true}
            initialQuery={q}
          />
        </div>

        <PublicSelfService />
      </main>

      <footer className="mt-auto pt-24 text-center pb-8 opacity-60 hover:opacity-100 transition-opacity">
        <p className="public-footer-text text-xs font-bold uppercase tracking-widest mb-1.5">PBB Manager &copy; {new Date().getFullYear()}</p>
        <p className="public-footer-text text-[10px] font-medium mb-3">{namaDesa ? `Pemerintah Desa ${namaDesa}` : "PBB Manager"}</p>
        <div className="flex justify-center mt-3">
          <PublicGithubIcon />
        </div>
      </footer>
      <SocialProofNotification />
    </PublicThemeWrapper>
  );
}
