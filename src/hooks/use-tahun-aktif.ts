"use client";

import { useEffect, useState } from "react";

let cached: number | null = null;

/** Tahun pajak aktif dari konfigurasi desa untuk bawaan tampilan klien. */
export function useTahunAktif(): number {
  const [tahunAktif, setTahunAktif] = useState<number>(cached ?? new Date().getFullYear());
  useEffect(() => {
    if (cached !== null) return;
    fetch("/api/village-config")
      .then((r) => r.json())
      .then((d) => {
        if (d.tahunPajak) {
          cached = d.tahunPajak;
          setTahunAktif(d.tahunPajak);
        }
      })
      .catch(() => {});
  }, []);
  return tahunAktif;
}
