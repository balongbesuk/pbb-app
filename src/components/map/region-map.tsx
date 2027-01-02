"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, useRef, type ReactNode } from "react";
import { Maximize, Plus, Minus, Layers, Map as MapIcon, Pencil, Search, X } from "lucide-react";
import type { WpSearchResult } from "@/lib/wp-search";
import { cn } from "@/lib/utils";
import { useMap } from "react-leaflet";
import type { Feature, FeatureCollection, GeoJsonProperties, Geometry } from "geojson";
import type { GeoJSON as LeafletGeoJSON, Layer } from "leaflet";
import "leaflet/dist/leaflet.css";
import "@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css";
import { RegionUnpaidDialog } from "./region-unpaid-dialog";
import { WpDigitizePanel } from "./wp-digitize-panel";
import { WpReassignPanel } from "./wp-reassign-panel";
import { WpSplitPanel } from "./wp-split-panel";
import { useAppDialog } from "@/components/ui/app-dialog";

// Inisialisasi Geoman sekali di sisi client — mengaugment Leaflet.Map.prototype dengan .pm
// Harus diimport SEBELUM MapContainer dibuat agar addInitHook berjalan.
let geomanLoaded = false;
async function ensureGeoman() {
  if (geomanLoaded || typeof window === "undefined") return;
  const L = await import("leaflet");
  (window as any).L = L.default || L;
  await import("@geoman-io/leaflet-geoman-free");
  geomanLoaded = true;
}
// Pre-load di background agar map.pm sudah siap saat Mode Digitasi pertama kali dibuka
if (typeof window !== "undefined") {
  ensureGeoman().catch((err) => console.error("Gagal inisialisasi Geoman:", err));
}

// CSS khusus untuk desain premium
const mapStyles = `
  .leaflet-interactive:focus {
    outline: none !important;
    box-shadow: none !important;
  }
  .leaflet-container :focus {
    outline: none !important;
    box-shadow: none !important;
  }
  .leaflet-popup-content-wrapper {
    border-radius: 16px !important;
    padding: 6px !important;
    box-shadow: 0 20px 40px rgba(0,0,0,0.15) !important;
    border: 1px solid rgba(255,255,255,1) !important;
    background: rgba(255,255,255,0.95) !important;
    backdrop-blur: 10px !important;
  }
  .leaflet-popup-tip {
    background: rgba(255,255,255,0.95) !important;
  }
  .leaflet-popup-content { margin: 8px !important; }
  .leaflet-popup-pane, .leaflet-tooltip-pane {
    z-index: 3000 !important;
  }
  .leaflet-tooltip {
    border-radius: 12px !important;
    border: none !important;
    box-shadow: 0 10px 20px rgba(0,0,0,0.1) !important;
    padding: 8px 12px !important;
    font-weight: 700 !important;
    color: #1e293b !important;
  }
  .detail-wp-btn {
    width: 100%;
    margin-top: 12px;
    background: #0f172a;
    color: white;
    border: none;
    border-radius: 12px;
    padding: 10px;
    font-size: 11px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    cursor: pointer;
    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
    box-shadow: 0 4px 12px rgba(0,0,0,0.1);
  }
  .detail-wp-btn:hover {
    background: #334155;
    transform: translateY(-2px);
    box-shadow: 0 8px 20px rgba(0,0,0,0.2);
  }
  .detail-wp-btn:active {
    transform: translateY(0);
  }
`;

// Lazy load MapContainer because it needs window
const MapContainer = dynamic(() => import("react-leaflet").then((mod) => mod.MapContainer), { ssr: false });
const TileLayer = dynamic(() => import("react-leaflet").then((mod) => mod.TileLayer), { ssr: false });
const GeoJSON = dynamic(() => import("react-leaflet").then((mod) => mod.GeoJSON), { ssr: false });

type RegionType = "RT" | "RW" | "DUSUN" | "DESA" | "BLOK" | "LAINNYA";

type RegionProperties = GeoJsonProperties & {
  regionType: RegionType;
  rt?: string;
  rw?: string;
  dusun?: string;
  blok?: string;
};

type RegionFeature = Feature<Geometry, RegionProperties>;
type RegionFeatureCollection = FeatureCollection<Geometry, RegionProperties>;

type RegionStat = {
  total: number;
  lunas: number;
  percentage: number;
};

type DialogConfig = {
  type: string;
  rt?: string;
  rw?: string;
  dusun?: string;
  blok?: string;
  title: string;
};

// Komponen pembantu untuk sinkronisasi posisi peta saat prop berubah
function MapWatcher({ center, zoom, onReady }: { center: [number, number], zoom: number, onReady?: (map: any) => void }) {
  const map = useMap();
  useEffect(() => {
    if (typeof window !== "undefined") {
      (window as any).leafletMap = map;
    }
    onReady?.(map);
  }, [map, onReady]);
  useEffect(() => {
    map.setView(center, zoom);
  }, [center, zoom, map]);
  return null;
}

// Komponen Geoman untuk mode digitasi
function GeomanController({
  active,
  selectedNop,
  onCreated,
}: {
  active: boolean;
  selectedNop: any | null;
  onCreated: (geometry: any) => void;
}) {
  const map = useMap();

  useEffect(() => {
    let handler: ((e: any) => void) | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let mounted = true;

    async function setup() {
      // Pastikan Geoman sudah diload
      await ensureGeoman();
      if (!mounted) return;

      // pm mungkin belum tersedia langsung setelah import — coba 3x dengan interval 100ms
      let pm = (map as any).pm;
      for (let i = 0; i < 3 && !pm; i++) {
        await new Promise<void>((resolve) => {
          retryTimer = setTimeout(() => { resolve(); }, 150);
        });
        pm = (map as any).pm;
      }

      if (!pm || !mounted) {
        console.warn("[Geoman] map.pm tidak tersedia.");
        return;
      }

      if (active) {
        pm.addControls({
          position: "topleft",
          drawMarker: false,
          drawCircle: false,
          drawCircleMarker: false,
          drawPolyline: false,
          drawText: false,
          editMode: false,
          dragMode: false,
          cutPolygon: false,
          rotateMode: false,
          removalMode: false,
          drawRectangle: true,
          drawPolygon: true,
        });

        handler = (e: any) => {
          const layer = e.layer;
          const geometry = layer.toGeoJSON().geometry;
          map.removeLayer(layer);
          onCreated(geometry);
        };

        (map as any).on("pm:create", handler);

        // Aktifkan mode gambar polygon secara otomatis jika NOP sudah dipilih
        if (selectedNop) {
          pm.enableDraw("Polygon", {
            snappable: true,
            snapDistance: 20,
            templineStyle: { color: "#f59e0b" },
            hintlineStyle: { color: "#f59e0b", dashArray: [5, 5] },
          });
        } else {
          pm.disableDraw();
        }
      } else {
        pm.disableDraw();
        pm.removeControls?.();
      }
    }

    setup();

    return () => {
      mounted = false;
      if (retryTimer) clearTimeout(retryTimer);
      if (handler) (map as any).off("pm:create", handler);
      (map as any).pm?.disableDraw?.();
      (map as any).pm?.removeControls?.();
    };
  }, [active, selectedNop, map, onCreated]);

  return null;
}

// Komponen Geoman untuk menggambar garis potong pecah bidang
function SplitLineController({
  active,
  onCreated,
}: {
  active: boolean;
  onCreated: (line: [number, number][]) => void;
}) {
  const map = useMap();
  useEffect(() => {
    if (!active) return;
    let handler: ((e: any) => void) | null = null;
    let mounted = true;
    (async () => {
      await ensureGeoman();
      const pm = (map as any).pm;
      if (!pm || !mounted) return;
      handler = (e: any) => {
        const coords = e.layer.toGeoJSON().geometry.coordinates;
        map.removeLayer(e.layer);
        onCreated(coords);
      };
      (map as any).on("pm:create", handler);
      pm.enableDraw("Line", {
        snappable: true,
        snapDistance: 20,
        templineStyle: { color: "#7c3aed" },
        hintlineStyle: { color: "#7c3aed", dashArray: [5, 5] },
      });
    })();
    return () => {
      mounted = false;
      if (handler) (map as any).off("pm:create", handler);
      (map as any).pm?.disableDraw?.();
    };
  }, [active, map, onCreated]);
  return null;
}

// Custom Map Controls (Zoom + Fullscreen + Satellite + Regions)
function MapControls({ 
  showSatellite, setShowSatellite,
  showDesa, setShowDesa,
  showDusun, setShowDusun,
  showRW, setShowRW,
  showRT, setShowRT,
  showBlok, setShowBlok,
  showWp, setShowWp,
  isPublic = false,
  digitizeMode, setDigitizeMode,
}: { 
  showSatellite: boolean; 
  setShowSatellite: (v: boolean) => void;
  showDesa: boolean; setShowDesa: (v: boolean) => void;
  showDusun: boolean; setShowDusun: (v: boolean) => void;
  showRW: boolean; setShowRW: (v: boolean) => void;
  showRT: boolean; setShowRT: (v: boolean) => void;
  showBlok: boolean; setShowBlok: (v: boolean) => void;
  showWp: boolean; setShowWp: (v: boolean) => void;
  isPublic?: boolean;
  digitizeMode: boolean; setDigitizeMode: (v: boolean) => void;
}) {
  const map = useMap();

  return (
    <div className="absolute top-6 left-6 z-[450] flex flex-col gap-3">
        {/* Zoom Controls */}
        <div className="flex flex-col bg-white/95 dark:bg-[#050505]/95 backdrop-blur-3xl rounded-2xl shadow-2xl overflow-hidden">
            <button
                onClick={() => map.zoomIn()}
                className="p-2.5 text-slate-600 dark:text-white hover:bg-slate-50 dark:hover:bg-white/10 transition-colors border-b border-slate-100 dark:border-white/5"
                title="Zoom In"
            >
                <Plus className="w-5 h-5" />
            </button>
            <button
                onClick={() => map.zoomOut()}
                className="p-2.5 text-slate-600 dark:text-white hover:bg-slate-50 dark:hover:bg-white/10 transition-colors"
                title="Zoom Out"
            >
                <Minus className="w-5 h-5" />
            </button>
        </div>

        {/* Fullscreen Toggle */}
        <button
            onClick={() => {
                const el = document.getElementById("map-container-root");
                if (!document.fullscreenElement) {
                    el?.requestFullscreen().catch(err => console.error(err));
                } else {
                    document.exitFullscreen();
                }
            }}
            className="p-3 bg-white/95 dark:bg-[#050505]/95 backdrop-blur-3xl rounded-2xl shadow-2xl text-slate-600 dark:text-white hover:bg-slate-50 dark:hover:bg-white/10 transition-all active:scale-95"
            title="Toggle Fullscreen"
        >
            <Maximize className="w-5 h-5" />
        </button>

        {/* Satellite Toggle */}
        <button
            onClick={() => setShowSatellite(!showSatellite)}
            className={cn(
              "p-3 backdrop-blur-3xl rounded-2xl shadow-2xl transition-all active:scale-95",
              showSatellite
                ? "bg-blue-600 text-white hover:bg-blue-700"
                : "bg-white/95 dark:bg-[#050505]/95 text-slate-600 dark:text-white hover:bg-slate-50 dark:hover:bg-white/10"
            )}
            title={showSatellite ? "Tampilan Peta" : "Tampilan Satelit"}
        >
            <Layers className="w-5 h-5" />
        </button>

        {/* Region Toggles Section (Administrative) */}
        <div className="flex flex-col bg-white/95 dark:bg-[#050505]/95 backdrop-blur-3xl rounded-2xl shadow-2xl overflow-hidden mt-1">
            {[
                { label: "DS", full: "Desa", state: showDesa, setter: setShowDesa },
                { label: "DN", full: "Dusun", state: showDusun, setter: setShowDusun },
                { label: "RW", full: "RW", state: showRW, setter: setShowRW },
                { label: "RT", full: "RT", state: showRT, setter: setShowRT },
            ].map((item, i) => (
                <button
                    key={item.label}
                    onClick={() => {
                        const nextState = !item.state;
                        item.setter(nextState);
                        if (nextState) {
                            // Jika layer administratif aktif, matikan layer Blok & WP
                            setShowBlok(false);
                            setShowWp(false);
                        }
                    }}
                    className={cn(
                        "flex flex-col items-center justify-center p-3 transition-all active:scale-95 group",
                        item.state 
                          ? "bg-blue-600 dark:bg-blue-600 text-white" 
                          : "hover:bg-slate-50 dark:hover:bg-white/10 text-slate-600 dark:text-white",
                        i !== 3 && (item.state ? "border-b border-blue-500/20" : "border-b border-slate-100 dark:border-white/5")
                    )}
                    title={`Toggle ${item.full}`}
                >
                    <span className={cn(
                        "text-[10px] font-black tracking-widest transition-colors",
                    )}>
                        {item.label}
                    </span>
                </button>
            ))}
        </div>
        
        {/* Layer PBB (Blok) - Separated but on the Left */}
        <button
            onClick={() => {
                const nextState = !showBlok;
                setShowBlok(nextState);
                if (nextState) {
                    setShowDesa(false);
                    setShowDusun(false);
                    setShowRW(false);
                    setShowRT(false);
                    setShowWp(false);
                }
            }}
            className={cn(
                "flex flex-col items-center justify-center p-3 backdrop-blur-3xl rounded-2xl shadow-2xl transition-all active:scale-95 group mt-1",
                showBlok 
                  ? "bg-emerald-600 text-white" 
                  : "bg-white/95 dark:bg-[#050505]/95 hover:bg-slate-50 dark:hover:bg-white/10 text-slate-600 dark:text-white"
            )}
            title="Toggle Peta Blok PBB"
        >
            <MapIcon className={cn(
                "w-5 h-5 transition-transform duration-300",
                showBlok ? "scale-110" : "scale-100"
            )} />
        </button>

        {/* Layer PBB (Bidang WP) */}
        {!isPublic && (
          <button
              onClick={() => {
                  const nextState = !showWp;
                  setShowWp(nextState);
                  if (nextState) {
                      setShowDesa(false);
                      setShowDusun(false);
                      setShowRW(false);
                      setShowRT(false);
                      setShowBlok(false);
                  } else {
                      setDigitizeMode(false);
                  }
              }}
              className={cn(
                  "flex flex-col items-center justify-center p-3 backdrop-blur-3xl rounded-2xl shadow-2xl transition-all active:scale-95 group mt-1",
                  showWp 
                    ? "bg-indigo-600 text-white" 
                    : "bg-white/95 dark:bg-[#050505]/95 hover:bg-slate-50 dark:hover:bg-white/10 text-slate-600 dark:text-white"
              )}
              title="Toggle Peta Bidang WP"
          >
              <span className={cn(
                  "text-[10px] font-black tracking-widest transition-colors uppercase",
              )}>WP</span>
          </button>
        )}

        {/* Digitize Mode Button (Admin Only, WP Layer Active) */}
        {!isPublic && showWp && (
          <button
              onClick={() => setDigitizeMode(!digitizeMode)}
              className={cn(
                  "flex flex-col items-center justify-center p-3 backdrop-blur-3xl rounded-2xl shadow-2xl transition-all active:scale-95 group mt-1",
                  digitizeMode
                    ? "bg-amber-500 text-white"
                    : "bg-white/95 dark:bg-[#050505]/95 hover:bg-slate-50 dark:hover:bg-white/10 text-slate-600 dark:text-white"
              )}
              title={digitizeMode ? "Keluar Mode Digitasi" : "Mode Digitasi — Tambah Bidang"}
          >
              <Pencil className="w-4 h-4" />
          </button>
        )}
    </div>
  );
}

function MapLegend({ tahun }: { tahun: number }) {
  return (
    <div className={cn(
        "absolute z-[450] bg-white/95 dark:bg-[#050505]/95 backdrop-blur-3xl p-4 sm:p-5 rounded-[1.5rem] sm:rounded-[2rem] shadow-2xl border border-slate-200 dark:border-white/10 min-w-[120px] sm:min-w-[160px]",
        "top-8 right-8"
    )}>
      <div className="text-[9px] font-black text-slate-500 dark:text-white/40 uppercase tracking-widest mb-3 text-center">Status Bayar {tahun}</div>
      <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
              <span className="text-[9px] font-bold text-slate-700 dark:text-white/60">Sangat Baik</span>
              <div className="w-4 h-1 rounded-full bg-[#10b981]" />
          </div>
          <div className="flex items-center justify-between">
              <span className="text-[9px] font-bold text-slate-700 dark:text-white/60">Cukup</span>
              <div className="w-4 h-1 rounded-full bg-[#eab308]" />
          </div>
          <div className="flex items-center justify-between">
              <span className="text-[9px] font-bold text-slate-700 dark:text-white/60">Buruk</span>
              <div className="w-4 h-1 rounded-full bg-[#ef4444]" />
          </div>
      </div>
    </div>
  );
}

export function RegionMap({ 
  tahun = new Date().getFullYear(), 
  center = [-7.5744, 112.235], 
  zoom = 15,
  isPublic = false,
  showUnpaidDetailsGis = false,
  focusNop = null,
  overlay
}: {
  tahun?: number,
  center?: [number, number],
  zoom?: number,
  isPublic?: boolean,
  showUnpaidDetailsGis?: boolean,
  // NOP dari tautan pin Detail Objek Pajak: layer WP dibuka, bidangnya
  // disorot dan popup-nya dibuka; bila belum terpetakan tampil pesan.
  focusNop?: string | null,
  // Overlay (mis. pemilih tahun) dirender di dalam wadah fullscreen peta,
  // jadi tetap tampil saat fullscreen.
  overlay?: ReactNode
}) {
  const mapRef = useRef<HTMLDivElement>(null);
  const [editingWp, setEditingWp] = useState<{ name: string; fullNop: string; cleanNop: string } | null>(null);
  const [reassignWp, setReassignWp] = useState<{ name: string; fullNop: string; index?: number; geometry?: unknown } | null>(null);
  const [splitWp, setSplitWp] = useState<{ name: string; fullNop: string } | null>(null);
  const [splitLine, setSplitLine] = useState<[number, number][] | null>(null);
  const [splitDrawing, setSplitDrawing] = useState(false);
  // Satu NOP bisa tercatat di lebih dari satu bidang, jadi simpan array.
  // Generasi render dicatat agar layer basi dari tahun/refresh sebelumnya
  // tidak ikut terpakai sesudah GeoJSON dipasang ulang.
  const wpLayersRef = useRef<{ [nop: string]: { gen: string; layers: any[] } }>({});
  const leafletMapRef = useRef<any>(null);
  const wpDataRef = useRef<any | null>(null);
  const [geoData, setGeoData] = useState<RegionFeatureCollection | null>(null);
  const [stats, setStats] = useState<Record<string, RegionStat>>({});
  const [loading, setLoading] = useState(true);
  
  const [openUnpaidDialog, setOpenUnpaidDialog] = useState(false);
  const [dialogConfig, setDialogConfig] = useState<DialogConfig | null>(null);
  const [portalContainer, setPortalContainer] = useState<HTMLElement | null>(null);
  const { dialog: appDialog, confirm: appConfirm, notify: appNotify } = useAppDialog(portalContainer);

  // Monitor fullscreen for portaling
  useEffect(() => {
    const handleFullscreenChange = () => {
      const fsEl = document.fullscreenElement;
      if (fsEl && mapRef.current && (fsEl === mapRef.current || fsEl.contains(mapRef.current))) {
        setPortalContainer(mapRef.current);
      } else {
        setPortalContainer(null); // Back to Body (default Radix portal)
      }
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  // State untuk kontrol layer
  const [showRT, setShowRT] = useState(false);
  const [showRW, setShowRW] = useState(false);
  const [showDusun, setShowDusun] = useState(false);
  const [showBlok, setShowBlok] = useState(false);
  const [showDesa, setShowDesa] = useState(false);
  const [showSatellite, setShowSatellite] = useState(false);
  const [showWp, setShowWp] = useState(false);
  const [wpData, setWpData] = useState<any | null>(null);
  const [wpStatusMap, setWpStatusMap] = useState<Record<string, string>>({});
  const [wpSyncStats, setWpSyncStats] = useState<{ missingFromGis: number; gisOnlyCount: number } | null>(null);
  const [loadingWp, setLoadingWp] = useState(false);
  useEffect(() => { wpDataRef.current = wpData; }, [wpData]);
  const [isMobile, setIsMobile] = useState(false);

  // Digitize mode states
  const [digitizeMode, setDigitizeMode] = useState(false);
  const [pendingGeometry, setPendingGeometry] = useState<any | null>(null);
  const [selectedDigitizeNop, setSelectedDigitizeNop] = useState<any | null>(null);
  const [wpRefreshCount, setWpRefreshCount] = useState(0);
  // Muat ulang layer WP dari server agar hasil edit/tambah/ganti/pecah/hapus
  // langsung tampil tanpa refresh manual halaman.
  const refreshWp = () => {
    setWpData(null);
    setWpRefreshCount((c) => c + 1);
  };

  // Pencarian WP di peta + fokus bidang dari hasil cari / tautan pin detail.
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<WpSearchResult[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [pendingFocus, setPendingFocus] = useState<{ nop: string; nonce: number } | null>(null);
  const [focusBanner, setFocusBanner] = useState<{ kind: "belum" | "ganda"; wp: WpSearchResult } | null>(null);
  const highlightRef = useRef<any[]>([]);

  const aktifkanLayerWp = () => {
    setShowDesa(false);
    setShowDusun(false);
    setShowRW(false);
    setShowRT(false);
    setShowBlok(false);
    setShowWp(true);
  };

  const fokusKeWp = (wp: WpSearchResult) => {
    setSearchOpen(false);
    setFocusBanner(null);
    aktifkanLayerWp();
    if (!wp.terpetakan) {
      setPendingFocus(null);
      setFocusBanner({ kind: "belum", wp });
      return;
    }
    setPendingFocus({ nop: wp.nop.replace(/\D/g, ""), nonce: Date.now() });
    if (wp.jumlahBidang > 1) setFocusBanner({ kind: "ganda", wp });
  };

  // Kotak cari: debounce 300ms, batalkan permintaan lama, maks 15 hasil.
  useEffect(() => {
    if (isPublic) return;
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/peta/wp-search?tahun=${tahun}&q=${encodeURIComponent(q)}`, { signal: controller.signal })
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error("pencarian gagal"))))
        .then((data) => {
          setSearchResults(Array.isArray(data.results) ? data.results : []);
          setSearchOpen(true);
        })
        .catch((err) => {
          if (err?.name !== "AbortError") setSearchResults([]);
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, tahun, isPublic]);

  // Tautan pin Detail Objek Pajak (?nop=): buka layer WP dan fokus ke bidangnya.
  const focusNopRef = useRef<string | null>(null);
  useEffect(() => {
    if (isPublic || !focusNop || focusNopRef.current === focusNop) return;
    focusNopRef.current = focusNop;
    aktifkanLayerWp();
    fetch(`/api/peta/wp-search?tahun=${tahun}&nop=${encodeURIComponent(focusNop)}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("gagal"))))
      .then((data) => {
        const wp: WpSearchResult | undefined = data.results?.[0];
        if (wp) {
          fokusKeWp(wp);
        } else {
          // NOP tidak ada di data tahun ini: tetap coba sorot bidangnya,
          // pesan belum terpetakan ditangani efek fokus bila bidang absen.
          setPendingFocus({ nop: focusNop.replace(/\D/g, ""), nonce: Date.now() });
        }
      })
      .catch(() => setPendingFocus({ nop: focusNop.replace(/\D/g, ""), nonce: Date.now() }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusNop, isPublic]);

  // Terbang ke bidang, sorot, buka popup. Menunggu layer terdaftar bila
  // data WP baru dimuat; NOP ganda: semua bidang disorot dan di-fit.
  useEffect(() => {
    if (!pendingFocus || !showWp || !wpData) return;
    let cancelled = false;
    let tries = 0;
    const gen = `${tahun}-${wpRefreshCount}`;
    const attempt = () => {
      if (cancelled) return;
      const entry = wpLayersRef.current[pendingFocus.nop];
      const layers = entry && entry.gen === gen ? entry.layers : [];
      const map = leafletMapRef.current;
      if (!layers.length || !map) {
        if (++tries < 30) {
          setTimeout(attempt, 150);
        } else {
          setPendingFocus(null);
          setFocusBanner((prev) =>
            prev?.kind === "belum"
              ? prev
              : {
                  kind: "belum",
                  wp: {
                    nop: pendingFocus.nop,
                    namaWp: "Wajib Pajak",
                    alamatObjek: "",
                    dusun: null,
                    rt: null,
                    rw: null,
                    paymentStatus: "",
                    ketetapan: 0,
                    sisaTagihan: 0,
                    penarikNama: null,
                    jumlahBidang: 0,
                    terpetakan: false,
                  },
                },
          );
        }
        return;
      }
      // Kembalikan gaya sorotan sebelumnya.
      highlightRef.current.forEach((l) => {
        try { l.setStyle({ weight: 1, fillOpacity: 0.65 }); } catch {}
      });
      highlightRef.current = layers;
      layers.forEach((l) => {
        try { l.setStyle({ weight: 4, color: "#4f46e5", fillOpacity: 0.9 }); l.bringToFront?.(); } catch {}
      });
      let bounds: any = null;
      layers.forEach((l) => {
        try {
          const b = l.getBounds();
          bounds = bounds ? bounds.extend(b) : b;
        } catch {}
      });
      const openPopup = () => {
        try { layers[0].openPopup(); } catch {}
      };
      if (bounds?.isValid()) {
        map.once("moveend", openPopup);
        map.flyToBounds(bounds, { padding: [40, 40], maxZoom: 19, duration: 0.8 });
        setTimeout(openPopup, 1200);
      } else {
        openPopup();
      }
      setPendingFocus(null);
    };
    attempt();
    return () => { cancelled = true; };
  }, [pendingFocus, showWp, wpData, tahun, wpRefreshCount]);

  const handleCancelEdit = () => {
    if (!editingWp) return;
    const layer = wpLayersRef.current[editingWp.cleanNop]?.layers[0];
    if (layer) {
      layer.pm.disable();
    }
    setEditingWp(null);
    refreshWp(); // revert any unsaved drag changes
  };

  const handleSaveEdit = () => {
    if (!editingWp) return;
    const layer = wpLayersRef.current[editingWp.cleanNop]?.layers[0];
    if (layer) {
      const geometry = layer.toGeoJSON().geometry;
      
      fetch("/api/peta/wp-digitize", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ geometry, fullNop: editingWp.fullNop })
      })
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          appNotify("success", "Batas bidang tanah berhasil diperbarui.");
          layer.pm.disable();
          setEditingWp(null);
          refreshWp();
        } else {
          appNotify("error", "Gagal menyimpan", data.error || "error tidak diketahui");
        }
      })
      .catch(err => {
        console.error(err);
        appNotify("error", "Terjadi kesalahan koneksi.");
      });
    }
  };


  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  // Memuat data spasial Bidang WP dan status tagihan secara asinkron saat diaktifkan
  useEffect(() => {
    let active = true;
    if (showWp && !isPublic) {
      setLoadingWp(true);
      ensureGeoman()
        .then(() => {
          if (!active) return;
          const fetchWpGeoJson = wpData
            ? Promise.resolve(wpData)
            : fetch(`/api/peta/wp`, { cache: "no-cache" }).then((res) => {
                if (!res.ok) throw new Error("Gagal memuat peta bidang");
                return res.json();
              });

          return Promise.all([
            fetchWpGeoJson,
            fetch(`/api/region-unpaid?tahun=${tahun}&allStatus=true`).then((res) => {
              if (!res.ok) throw new Error("Gagal mengambil status tagihan");
              return res.json();
            }),
            fetch(`/api/gis-sync-report?tahun=${tahun}`).then((res) => {
              if (!res.ok) return null;
              return res.json();
            }).catch(() => null),
          ]);
        })
        .then((result) => {
          if (!active || !result) return;
          const [geoJson, statusMap, syncReport] = result;
          if (!wpData) setWpData(geoJson);
          setWpStatusMap(statusMap);
          if (syncReport?.summary) {
            setWpSyncStats({
              missingFromGis: syncReport.summary.missingFromGis,
              gisOnlyCount: syncReport.summary.gisOnlyCount,
            });
          }
        })
        .catch((err) => {
          console.error("Gagal memuat data bidang WP:", err);
        })
        .finally(() => {
          if (active) setLoadingWp(false);
        });
    }
    return () => {
      active = false;
    };
  }, [showWp, tahun, isPublic, wpRefreshCount]);

  const [statusText, setStatusText] = useState("Memuat Peta Desa...");

  useEffect(() => {
    async function fetchData() {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000); // 15s timeout

      setLoading(true);
      try {
        setStatusText("Memuat Batas Wilayah...");
        const geoRes = await fetch(`/maps/village.json?v=${Date.now()}`, { 
          cache: "no-store",
          signal: controller.signal 
        });
        
        if (geoRes.ok) {
            const data = (await geoRes.json()) as RegionFeatureCollection;
            setGeoData(data);

            const features = data?.features || [];
            if (features.some((feature) => feature.properties?.regionType === "RT")) setShowRT(true);
            if (features.some((feature) => feature.properties?.regionType === "RW")) setShowRW(true);
            if (features.some((feature) => feature.properties?.regionType === "DUSUN")) setShowDusun(true);
            if (features.some((feature) => feature.properties?.regionType === "BLOK")) setShowBlok(true);
            if (features.some((feature) => feature.properties?.regionType === "DESA")) setShowDesa(true);
        }

        setStatusText("Memuat Statistik Pembayaran...");
        const statsRes = await fetch(`/api/region-stats?tahun=${tahun}`, { 
          cache: "no-store",
          signal: controller.signal
        });

        if (statsRes.ok) {
          setStats((await statsRes.json()) as Record<string, RegionStat>);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
           console.error("Fetch timeout");
        }
        console.error("Gagal memuat data peta:", err);
      } finally {
        clearTimeout(timeoutId);
        setLoading(false);
      }
    }
    fetchData();
  }, [tahun]);

  const handleRetry = () => {
    setLoading(true);
    setGeoData(null);
    // This will trigger the useEffect because it changes local state if we had a trigger
    window.location.reload();
  };

  // Handle global click for Leaflet buttons
  useEffect(() => {
    const handleMapBtnClick = async (e: MouseEvent) => {
      const target = e.target as HTMLElement;

      const detailBtn = target.closest(".detail-wp-btn") as HTMLElement | null;
      if (detailBtn) {
        const data = detailBtn.dataset;
        setDialogConfig({
          type: data.type || "RT",
          rt: data.rt,
          rw: data.rw,
          dusun: data.dusun,
          blok: data.blok,
          title: data.title || "Detail WP"
        });
        setOpenUnpaidDialog(true);
        return;
      }

      const deleteBtn = target.closest(".delete-wp-btn") as HTMLElement | null;
      if (deleteBtn) {
        const nop = deleteBtn.dataset.nop;
        if (nop && (await appConfirm({ title: "Hapus batas bidang tanah?", description: `NOP ${nop} akan dihapus dari peta. Setelah dihapus, Anda bisa mendigitasinya ulang.`, confirmLabel: "Ya, Hapus", danger: true }))) {
          fetch("/api/peta/wp-digitize", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ fullNop: nop })
          })
          .then(res => res.json())
          .then(data => {
            if (data.success) {
              appNotify("success", "Batas bidang tanah berhasil dihapus dari peta.");
              refreshWp();
            } else {
              appNotify("error", "Gagal menghapus", data.error || "error tidak diketahui");
            }
          })
          .catch(err => {
            console.error(err);
            appNotify("error", "Terjadi kesalahan koneksi.");
          });
        }
        return;
      }

      const reassignBtn = target.closest(".reassign-wp-btn") as HTMLElement | null;
      if (reassignBtn) {
        const nop = reassignBtn.dataset.nop;
        const name = reassignBtn.dataset.name || "Wajib Pajak";
        if (nop) {
          const index = Number(reassignBtn.dataset.index);
          const feature = wpDataRef.current?.features?.[index];
          wpLayersRef.current[nop.replace(/\D/g, "")]?.layers.forEach((l: any) => l.closePopup());
          setReassignWp({ name, fullNop: nop, index, geometry: feature?.geometry });
        }
        return;
      }

      const splitBtn = target.closest(".split-wp-btn") as HTMLElement | null;
      if (splitBtn) {
        const nop = splitBtn.dataset.nop;
        const name = splitBtn.dataset.name || "Wajib Pajak";
        if (nop) {
          wpLayersRef.current[nop.replace(/\D/g, "")]?.layers.forEach((l: any) => l.closePopup());
          setSplitLine(null);
          setSplitDrawing(false);
          setSplitWp({ name, fullNop: nop });
        }
        return;
      }

      const editBtn = target.closest(".edit-wp-btn") as HTMLElement | null;
      if (editBtn) {
        const nop = editBtn.dataset.nop;
        const name = editBtn.dataset.name || "Wajib Pajak";
        if (nop) {
          const cleanNop = nop.replace(/\D/g, "");
          const layer = wpLayersRef.current[cleanNop]?.layers[0];
          if (layer) {
            layer.closePopup();
            layer.pm.enable({ snappable: true, snapDistance: 20 });
            setEditingWp({ name, fullNop: nop, cleanNop });
          } else {
            appNotify("error", "Batas bidang tanah tidak ditemukan.");
          }
        }
        return;
      }
    };

    document.addEventListener("click", handleMapBtnClick);
    return () => document.removeEventListener("click", handleMapBtnClick);
  }, [appConfirm, appNotify]);

  const getColor = (percent: number) => {
    if (percent === 0) return "#94a3b8";
    if (percent >= 90) return "#10b981";
    if (percent >= 75) return "#84cc16";
    if (percent >= 50) return "#eab308";
    if (percent >= 25) return "#f97316";
    return "#ef4444";
  };

  const getStatsKey = (props: RegionProperties) => {
    if (props.regionType === "RT") return `RT_${parseInt(props.rt ?? "0")}RW_${parseInt(props.rw ?? "0")}`;
    if (props.regionType === "RW") return `RW_${parseInt(props.rw ?? "0")}`;
    if (props.regionType === "DUSUN") return `DUSUN_${(props.dusun ?? "").toUpperCase()}`;
    if (props.regionType === "BLOK") return `BLOK_${props.blok ?? ""}`;
    if (props.regionType === "DESA") return `DESA_TOTAL`; 
    return "";
  };

  // Gaya dinamis berdasarkan level mana yang "paling detail" yang sedang aktif
  const getLayerStyle = (feature?: RegionFeature) => {
    const props = feature?.properties;
    if (!props) {
      return {
        fillColor: "transparent",
        fillOpacity: 0,
        weight: 1,
        color: "#94a3b8",
        dashArray: "3",
        interactive: false,
      };
    }
    const type = props.regionType;
    
    // Hirarki prioritas warna: RT > RW > Dusun > Desa
    const isPrimaryFill = 
      (type === "RT" && showRT) ||
      (type === "RW" && showRW && !showRT) ||
      (type === "BLOK" && showBlok && !showRW && !showRT) ||
      (type === "DUSUN" && showDusun && !showBlok && !showRW && !showRT) ||
      (type === "DESA" && showDesa && !showDusun && !showBlok && !showRW && !showRT);

    const sKey = getStatsKey(props);
    const s = stats[sKey] || { total: 0, lunas: 0, percentage: 0 };
    
    return {
      fillColor: isPrimaryFill ? getColor(s.percentage) : "transparent",
      fillOpacity: isPrimaryFill ? 0.7 : 0,
      weight: type === "DESA" ? 4 : type === "DUSUN" ? 2.5 : type === "RW" ? 1.5 : 1,
      color: type === "DESA" ? "#000" : type === "DUSUN" ? "#475569" : "#94a3b8",
      dashArray: type === "DESA" ? "" : "3",
      interactive: isPrimaryFill // Hanya yang sedang jadi "Heatmap Utama" yang bisa di-hover
    };
  };

  const onEachFeatureGeneric = (feature: RegionFeature, layer: Layer) => {
    const props = feature.properties;
    if (!props) return;
    const key = getStatsKey(props);
    const s = stats[key] || { total: 0, lunas: 0, percentage: 0 };
    const regionLayer = layer as LeafletGeoJSON;
    
    // Keamanan Frontend (Sanitasi String)
    const escapeHtml = (unsafe: string) => {
        return String(unsafe || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
    };

    let title = "";
    if (props.regionType === "RT") {
      title = `RT ${escapeHtml(props.rt ?? "")} RW ${escapeHtml(props.rw ?? "")}${props.dusun ? ` (${escapeHtml(props.dusun)})` : ""}`;
    }
    else if (props.regionType === "RW") title = `RW ${escapeHtml(props.rw ?? "")}`;
    else if (props.regionType === "DUSUN") title = `Dusun ${escapeHtml(props.dusun ?? "")}`;
    else if (props.regionType === "BLOK") title = `Blok ${escapeHtml(props.blok ?? "")}`;
    else if (props.regionType === "DESA") title = `Batas Desa`;

    const color = s.percentage >= 90 ? '#10b981' : s.percentage >= 75 ? '#84cc16' : s.percentage >= 50 ? '#eab308' : '#ef4444';

    // Jika bukan publik, selalu tampil. Jika publik, tampil hanya jika diizinkan di pengaturan.
    const detailButton = (!isPublic || showUnpaidDetailsGis) ? `
        <button 
          class="detail-wp-btn" 
          data-type="${props.regionType}"
          data-rt="${props.rt || ""}"
          data-rw="${props.rw || ""}"
          data-dusun="${props.dusun || ""}"
          data-blok="${props.blok || ""}"
          data-title="${escapeHtml(title)}"
        >
          Detail WP Belum Bayar
        </button>
    ` : "";

    const label = `
      <div style="min-width: 180px; font-family: sans-serif;">
        <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 12px;">
          <div style="background: ${color}20; color: ${color}; width: 24px; height: 24px; border-radius: 6px; display: flex; align-items: center; justify-center; font-size: 14px;">📍</div>
          <span style="font-size: 14px; font-weight: 800; color: #0f172a; letter-spacing: -0.02em; overflow-wrap: anywhere;">${title}</span>
          <span style="margin-left: auto; font-size: 10px; font-weight: 800; color: #64748b; background: #f1f5f9; border-radius: 999px; padding: 2px 8px;">${tahun}</span>
        </div>
        
        <div style="background: #f8fafc; border-radius: 12px; padding: 10px; border: 1px solid #f1f5f9;">
          <div style="display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 8px;">
            <span style="font-size: 20px; font-weight: 900; color: #0f172a;">${Math.round(s.percentage)}%</span>
            <span style="font-size: 10px; font-weight: 700; color: ${color}; text-transform: uppercase;">Lunas</span>
          </div>
          
          <div style="width: 100%; height: 6px; background: #e2e8f0; border-radius: 10px; overflow: hidden; margin-bottom: 8px;">
            <div style="width: ${s.percentage}%; height: 100%; background: ${color}; border-radius: 10px;"></div>
          </div>
          
          <div style="display: flex; justify-content: space-between; font-size: 10px; font-weight: 600; color: #64748b;">
            <span>${s.lunas} Terbayar</span>
            <span>${s.total} Objek</span>
          </div>
        </div>
        ${detailButton}
      </div>
    `;

    if (!isMobile) {
        regionLayer.bindTooltip(label, { sticky: true, className: 'custom-tooltip' });
    }
    regionLayer.bindPopup(label, { closeButton: false, minWidth: isMobile ? 220 : 250 });
    
    regionLayer.on({
      mouseover: (event: { target: LeafletGeoJSON }) => { 
        if (regionLayer.options.interactive) event.target.setStyle({ fillOpacity: 0.9, weight: 2 }); 
      },
      mouseout: (event: { target: LeafletGeoJSON }) => { 
        if (regionLayer.options.interactive) event.target.setStyle({ fillOpacity: 0.7, weight: 1 }); 
      },
      click: (event: { originalEvent?: MouseEvent }) => {
        // Hilangkan efek 'outline' fokus saat diklik agar tidak muncul kotak putih
        if (event.originalEvent) event.originalEvent.preventDefault();
        regionLayer.openPopup();
      }
    });
  };

  const getWpStyle = (feature?: any) => {
    const props = feature?.properties;
    if (!props) return { fillColor: "transparent", weight: 0.5, color: "#cbd5e1", fillOpacity: 0 };
    
    const cleanNop = props.fullNop.replace(/\D/g, "");
    const item = wpStatusMap[cleanNop] as { status?: string; namaWp?: string } | string | undefined;
    const status = typeof item === "object" ? item?.status : item;
    
    let fillColor = "#94a3b8"; // Default abu-abu (Tidak ada di database)
    let borderColor = "#cbd5e1";
    
    if (status === "BELUM_LUNAS") {
      fillColor = "#ef4444"; // Merah
      borderColor = "#f87171";
    } else if (status === "LUNAS") {
      fillColor = "#10b981"; // Hijau
      borderColor = "#34d399";
    }
    
    return {
      fillColor,
      fillOpacity: 0.65,
      weight: 1,
      color: borderColor,
      dashArray: "",
      interactive: true
    };
  };

  const onEachFeatureWp = (feature: any, layer: Layer) => {
    const props = feature.properties;
    if (!props) return;
    const featureIndex = wpData?.features?.indexOf(feature) ?? -1;
    
    const cleanNop = props.fullNop.replace(/\D/g, "");
    const item = wpStatusMap[cleanNop] as { status?: string; namaWp?: string } | string | undefined;
    const status = typeof item === "object" ? item?.status : item;
    const dbNamaWp = typeof item === "object" ? item?.namaWp : undefined;
    const displayName = dbNamaWp || props.name || "TIDAK DIKETAHUI";
    
    let statusText = "TIDAK ADA DATA";
    let statusColor = "#94a3b8";
    
    if (status === "BELUM_LUNAS") {
      statusText = "BELUM LUNAS";
      statusColor = "#ef4444";
    } else if (status === "LUNAS") {
      statusText = "LUNAS";
      statusColor = "#10b981";
    }
    
    const escapeHtml = (unsafe: string) => {
        return String(unsafe || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
    };

    const editButton = (!isPublic) ? `
        <button 
          class="edit-wp-btn" 
          data-nop="${escapeHtml(props.fullNop)}"
          data-name="${escapeHtml(displayName)}"
          style="display: flex; align-items: center; justify-content: center; gap: 6px; width: 100%; background: #f0fdf4; border: 1px solid #dcfce7; color: #16a34a; border-radius: 10px; padding: 10px; font-weight: 800; font-size: 11.5px; cursor: pointer; transition: all 0.2s;"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="pointer-events: none;"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
          Edit Batas Peta
        </button>
    ` : "";

    const reassignButton = (!isPublic) ? `
        <button 
          class="reassign-wp-btn"
          data-index="${featureIndex}"
          data-nop="${escapeHtml(props.fullNop)}"
          data-name="${escapeHtml(displayName)}"
          style="display: flex; align-items: center; justify-content: center; gap: 6px; width: 100%; background: #fffbeb; border: 1px solid #fde68a; color: #b45309; border-radius: 10px; padding: 10px; font-weight: 800; font-size: 11.5px; cursor: pointer; transition: all 0.2s;"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="pointer-events: none;"><path d="M2 21a8 8 0 0 1 13.292-6"/><circle cx="10" cy="8" r="5"/><path d="m16 19 2 2 4-4"/></svg>
          Ganti Pemilik / NOP
        </button>
    ` : "";

    const splitButton = (!isPublic) ? `
        <button
          class="split-wp-btn"
          data-nop="${escapeHtml(props.fullNop)}"
          data-name="${escapeHtml(displayName)}"
          style="display: flex; align-items: center; justify-content: center; gap: 6px; width: 100%; background: #f5f3ff; border: 1px solid #ddd6fe; color: #6d28d9; border-radius: 10px; padding: 10px; font-weight: 800; font-size: 11.5px; cursor: pointer; transition: all 0.2s;"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="pointer-events: none;"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>
          Pecah Bidang
        </button>
    ` : "";

    const deleteButton = (!isPublic) ? `
        <button 
          class="delete-wp-btn" 
          data-nop="${escapeHtml(props.fullNop)}"
          style="display: flex; align-items: center; justify-content: center; gap: 6px; width: 100%; background: #fef2f2; border: 1px solid #fee2e2; color: #dc2626; border-radius: 10px; padding: 10px; font-weight: 800; font-size: 11.5px; cursor: pointer; transition: all 0.2s;"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="pointer-events: none;"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
          Hapus Batas Peta
        </button>
    ` : "";

    const label = `
      <div style="width: 260px; font-family: sans-serif;">
        <!-- Header -->
        <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 12px;">
          <div style="background: ${statusColor}15; color: ${statusColor}; width: 32px; height: 32px; border-radius: 8px; display: flex; align-items: center; justify-content: center;">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
          </div>
          <span style="font-size: 14px; font-weight: 800; color: #0f172a; letter-spacing: -0.02em; overflow-wrap: anywhere;">${escapeHtml(displayName)}</span>
        </div>
        
        <!-- Info Card -->
        <div style="background: #f8fafc; border: 1px solid #f1f5f9; border-radius: 12px; padding: 10px 12px; margin-bottom: 10px; font-size: 11px; display: flex; flex-direction: column; gap: 6px; color: #475569;">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="color: #64748b; font-weight: 600;">NOP</span>
            <strong style="color: #0f172a; font-family: monospace; font-size: 11px;">${escapeHtml(props.fullNop)}</strong>
          </div>
          <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid #f1f5f9; padding-top: 5px; margin-top: 2px;">
            <span style="color: #64748b; font-weight: 600;">Blok</span>
            <strong style="color: #0f172a;">${escapeHtml(props.blok)}</strong>
          </div>
          <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid #f1f5f9; padding-top: 5px; margin-top: 2px;">
            <span style="color: #64748b; font-weight: 600;">Status</span>
            <span style="background: ${statusColor}15; color: ${statusColor}; padding: 2px 8px; border-radius: 6px; font-weight: 800; font-size: 9px; letter-spacing: 0.02em;">${statusText}</span>
          </div>
        </div>

        <!-- Action Buttons -->
        <div style="display: flex; flex-direction: column; gap: 8px;">
          <a href="/data-pajak?q=${cleanNop}&tahun=${tahun}" target="_blank" style="display: flex; align-items: center; justify-content: center; gap: 6px; background: #2563eb; color: white; border-radius: 10px; padding: 10px; font-weight: 700; font-size: 11px; text-decoration: none; text-align: center; box-shadow: 0 2px 4px rgba(37,99,235,0.15);">
            Detail Data Pajak
            <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
          </a>
          ${editButton}
          ${reassignButton}
          ${splitButton}
          ${deleteButton}
        </div>
      </div>
    `;
    
    const regionLayer = layer as LeafletGeoJSON;
    const gen = `${tahun}-${wpRefreshCount}`;
    const entry = wpLayersRef.current[cleanNop];
    if (!entry || entry.gen !== gen) wpLayersRef.current[cleanNop] = { gen, layers: [regionLayer] };
    else if (!entry.layers.includes(regionLayer)) entry.layers.push(regionLayer);
    if (typeof window !== "undefined") {
      if (!(window as any).wpLayers) (window as any).wpLayers = {};
      (window as any).wpLayers[cleanNop] = regionLayer;
    }

    if (!isMobile) {
      regionLayer.bindTooltip(() => label, { sticky: true });
    }
    regionLayer.bindPopup(() => label, { closeButton: false, maxWidth: 300 });
    
    regionLayer.on({
      mouseover: (event: any) => { 
        event.target.setStyle({ fillOpacity: 0.9, weight: 2 }); 
      },
      mouseout: (event: any) => { 
        event.target.setStyle({ fillOpacity: 0.65, weight: 1 }); 
      },
      click: (event: any) => {
        if (event.originalEvent) event.originalEvent.preventDefault();
        regionLayer.openPopup();
      }
    });
  };

  if (loading) return (
    <div className="h-[500px] flex flex-col items-center justify-center bg-slate-50/50 backdrop-blur-sm rounded-3xl border border-dashed border-slate-300">
      <div className="w-12 h-12 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mb-6"></div>
      <p className="text-slate-600 font-bold tracking-tight text-lg mb-2">{statusText}</p>
      <p className="text-slate-400 text-xs uppercase tracking-widest font-black">Mohon Tunggu Sebentar...</p>
      
      {/* Tombol bantuan jika terlalu lama */}
      <button 
        onClick={handleRetry}
        className="mt-8 px-6 py-2 bg-slate-200 hover:bg-slate-300 text-slate-600 rounded-full text-[10px] font-black uppercase tracking-widest transition-all"
      >
        Muat Ulang Paksa
      </button>
    </div>
  );

  if (!geoData) return (
    <div className="h-[500px] flex flex-col items-center justify-center bg-rose-50 rounded-3xl border border-dashed border-rose-200 px-10 text-center">
      <div className="w-16 h-16 bg-rose-100 rounded-full items-center justify-center flex mb-4">
        <span className="text-2xl">🗺️</span>
      </div>
      <p className="text-rose-600 font-bold mb-2">Batas wilayah tidak ditemukan.</p>
      <p className="text-slate-500 text-xs mb-6 max-w-xs leading-relaxed">Server mungkin sedang sibuk atau data peta belum terkonfigurasi untuk tahun ini.</p>
      <button 
        onClick={handleRetry}
        className="px-8 py-3 bg-rose-500 text-white rounded-2xl text-xs font-black uppercase tracking-widest shadow-lg shadow-rose-200"
      >
        Coba Hubungkan Kembali
      </button>
    </div>
  );

  // Filter fitur berdasarkan tipe untuk dirender di layer terpisah
  const rtFeatures = geoData.features.filter((feature) => feature.properties?.regionType === "RT");
  const rwFeatures = geoData.features.filter((feature) => feature.properties?.regionType === "RW");
  const dusunFeatures = geoData.features.filter((feature) => feature.properties?.regionType === "DUSUN");
  const blokFeatures = geoData.features.filter((feature) => feature.properties?.regionType === "BLOK");
  const desaFeatures = geoData.features.filter((feature) => feature.properties?.regionType === "DESA");

  return (
    <div className="relative w-full h-full group">
      <style dangerouslySetInnerHTML={{ __html: mapStyles }} />
      {/* Peta Tanpa Batas */}
      <div id="map-container-root" ref={mapRef} className="absolute inset-0 z-0 bg-[#f1f5f9]">
        <MapContainer center={center} zoom={zoom} minZoom={14} maxZoom={21} scrollWheelZoom={true} preferCanvas={true} style={{ height: "100%", width: "100%", background: "#f1f5f9" }} zoomControl={false}>
          {showSatellite ? (
            <TileLayer 
              attribution='&copy; Google Maps'
              url="https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}" 
              maxZoom={21}
              maxNativeZoom={21}
            />
          ) : (
            <TileLayer 
              attribution='&copy; Google Maps' 
              url="https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&apistyle=s.t%3A0%7Cs.e%3Al%7Cp.v%3Aoff%2Cs.t%3A2%7Cp.v%3Aoff" 
              maxZoom={21}
              maxNativeZoom={21}
            />
          )}

          <MapWatcher center={center} zoom={zoom} onReady={(map) => { leafletMapRef.current = map; }} />
          <GeomanController
            active={digitizeMode}
            selectedNop={selectedDigitizeNop}
            onCreated={(geometry) => {
              setPendingGeometry(geometry);
            }}
          />
          <SplitLineController
            active={splitDrawing}
            onCreated={(line) => {
              setSplitLine(line);
              setSplitDrawing(false);
            }}
          />
          <MapControls 
            showSatellite={showSatellite} setShowSatellite={setShowSatellite} 
            showDesa={showDesa} setShowDesa={setShowDesa}
            showDusun={showDusun} setShowDusun={setShowDusun}
            showRW={showRW} setShowRW={setShowRW}
            showRT={showRT} setShowRT={setShowRT}
            showBlok={showBlok} setShowBlok={setShowBlok}
            showWp={showWp} setShowWp={setShowWp}
            isPublic={isPublic}
            digitizeMode={digitizeMode} setDigitizeMode={setDigitizeMode}
          />
          
          {showDesa && <GeoJSON key={`desa-${showDesa}-${tahun}-${Object.keys(stats).length}`} data={{ type: "FeatureCollection", features: desaFeatures } as RegionFeatureCollection} style={getLayerStyle} onEachFeature={onEachFeatureGeneric} />}
          {showDusun && <GeoJSON key={`dusun-${showDusun}-${tahun}-${Object.keys(stats).length}`} data={{ type: "FeatureCollection", features: dusunFeatures } as RegionFeatureCollection} style={getLayerStyle} onEachFeature={onEachFeatureGeneric} />}
          {showBlok && <GeoJSON key={`blok-${showBlok}-${tahun}-${Object.keys(stats).length}`} data={{ type: "FeatureCollection", features: blokFeatures } as RegionFeatureCollection} style={getLayerStyle} onEachFeature={onEachFeatureGeneric} />}
          {showRW && <GeoJSON key={`rw-${showRW}-${tahun}-${Object.keys(stats).length}`} data={{ type: "FeatureCollection", features: rwFeatures } as RegionFeatureCollection} style={getLayerStyle} onEachFeature={onEachFeatureGeneric} />}
          {showRT && <GeoJSON key={`rt-${showRT}-${tahun}-${Object.keys(stats).length}`} data={{ type: "FeatureCollection", features: rtFeatures } as RegionFeatureCollection} style={getLayerStyle} onEachFeature={onEachFeatureGeneric} />}
          {showWp && wpData && <GeoJSON key={`wp-${showWp}-${tahun}-${wpRefreshCount}`} data={wpData} style={getWpStyle} onEachFeature={onEachFeatureWp} />}
          <MapLegend tahun={tahun} />
        </MapContainer>

        {overlay}

        {/* Pencarian WP (petugas): di dalam wadah peta agar tetap tampil
            saat fullscreen; hasil bisa ditutup/dibersihkan. */}
        {!isPublic && (
          <div className="absolute left-3 right-3 top-40 z-[1000] sm:left-1/2 sm:right-auto sm:top-[5.5rem] sm:w-[22rem] sm:-translate-x-1/2 lg:w-[26rem]">
            <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white/95 px-3 py-2 shadow-2xl backdrop-blur-md dark:border-white/10 dark:bg-[#050505]/95">
              <Search className="h-4 w-4 shrink-0 text-indigo-600" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setSearchOpen(true); }}
                onFocus={() => { if (searchResults.length) setSearchOpen(true); }}
                onKeyDown={(e) => { if (e.key === "Escape") setSearchOpen(false); }}
                placeholder={`Cari WP ${tahun}: nama, NOP, alamat, penarik…`}
                aria-label="Cari wajib pajak di peta"
                className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-slate-800 outline-none placeholder:font-medium placeholder:text-slate-400 dark:text-white"
              />
              {searching && <div className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />}
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Bersihkan pencarian"
                  onClick={() => { setSearchQuery(""); setSearchResults([]); setSearchOpen(false); }}
                  className="shrink-0 rounded-full p-1 text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            {searchOpen && searchQuery.trim().length >= 2 && !searching && (
              <div className="mt-2 max-h-[45vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white/98 shadow-2xl backdrop-blur-md dark:border-white/10 dark:bg-zinc-950/98">
                {searchResults.length === 0 ? (
                  <p className="px-4 py-3 text-xs font-semibold text-slate-500 dark:text-zinc-400">
                    Tidak ada WP tahun {tahun} yang cocok.
                  </p>
                ) : (
                  searchResults.map((wp) => (
                    <button
                      key={`${wp.nop}-${wp.namaWp}`}
                      type="button"
                      onClick={() => fokusKeWp(wp)}
                      className="block w-full border-b border-slate-100 px-4 py-2.5 text-left last:border-b-0 hover:bg-indigo-50 dark:border-white/5 dark:hover:bg-white/5"
                    >
                      <span className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-sm font-bold text-slate-800 dark:text-white">{wp.namaWp}</span>
                        <span className={cn(
                          "shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide",
                          wp.paymentStatus === "LUNAS" ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700",
                        )}>
                          {wp.paymentStatus === "LUNAS" ? "Lunas" : "Belum Lunas"}
                        </span>
                        {!wp.terpetakan && (
                          <span className="shrink-0 rounded-md bg-amber-100 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide text-amber-700">
                            Belum terpetakan
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                        {wp.nop} • {wp.alamatObjek || wp.dusun || "-"}
                        {wp.rt || wp.rw ? ` RT ${wp.rt || "-"} / RW ${wp.rw || "-"}` : ""}
                      </span>
                      <span className="mt-0.5 block text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                        Rp {(wp.paymentStatus === "LUNAS" ? wp.ketetapan : wp.sisaTagihan || wp.ketetapan).toLocaleString("id-ID")}
                        {wp.penarikNama ? ` • Penarik: ${wp.penarikNama}` : " • Penarik: -"}
                        {wp.jumlahBidang > 1 ? ` • ${wp.jumlahBidang} bidang` : ""}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {/* Pesan fokus: belum terpetakan / NOP tercatat di banyak bidang */}
        {focusBanner && !isPublic && (
          <div className="absolute bottom-36 left-1/2 z-[1000] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-2xl border border-amber-200 bg-amber-50/98 px-4 py-3 shadow-2xl backdrop-blur-md dark:border-amber-900 dark:bg-amber-950/98" role="status">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-black text-amber-800 dark:text-amber-200">
                  {focusBanner.kind === "belum" ? "Bidang WP ini belum terpetakan" : `NOP ini tercatat di ${focusBanner.wp.jumlahBidang} bidang`}
                </p>
                <p className="mt-0.5 truncate text-xs font-bold text-amber-700 dark:text-amber-300">
                  {focusBanner.wp.namaWp} • {focusBanner.wp.nop}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-amber-700/90 dark:text-amber-300/90">
                  {focusBanner.kind === "belum"
                    ? `Data WP tahun ${tahun} tetap ada${focusBanner.wp.alamatObjek ? ` (${focusBanner.wp.alamatObjek})` : ""}, tetapi polygon bidangnya belum digambar di peta.`
                    : "Semua bidang dengan NOP ini disorot di peta."}
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup pesan"
                onClick={() => setFocusBanner(null)}
                className="shrink-0 rounded-full p-1 text-amber-700 hover:bg-amber-100 dark:text-amber-300 dark:hover:bg-amber-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Digitize Panel */}
        {digitizeMode && !isPublic && (
          <WpDigitizePanel
            tahun={tahun}
            onSelectNop={(nop) => {
              setSelectedDigitizeNop(nop);
              setPendingGeometry(null);
            }}
            selectedNop={selectedDigitizeNop}
            onSaved={() => {
              refreshWp();
              setPendingGeometry(null);
              setSelectedDigitizeNop(null);
            }}
            pendingGeometry={pendingGeometry}
            onClose={() => {
              setDigitizeMode(false);
              setPendingGeometry(null);
              setSelectedDigitizeNop(null);
            }}
            refreshCount={wpRefreshCount}
          />
        )}

        {reassignWp && !isPublic && (
          <WpReassignPanel
            container={portalContainer}
            tahun={tahun}
            current={reassignWp}
            onClose={() => setReassignWp(null)}
            onSaved={() => {
              setReassignWp(null);
              refreshWp();
              appNotify("success", "Pemilik bidang berhasil diganti", "Batas bidang tetap.");
            }}
          />
        )}

        {splitWp && !isPublic && (
          <WpSplitPanel
            container={portalContainer}
            tahun={tahun}
            current={splitWp}
            line={splitLine}
            drawing={splitDrawing}
            onDrawLine={() => setSplitDrawing(true)}
            onClose={() => {
              setSplitWp(null);
              setSplitLine(null);
              setSplitDrawing(false);
            }}
            onSaved={() => {
              setSplitWp(null);
              setSplitLine(null);
              setSplitDrawing(false);
              refreshWp();
              appNotify("success", "Bidang berhasil dipecah jadi dua NOP.");
            }}
          />
        )}

        {loadingWp && (
          <div className="absolute top-6 right-6 z-[500] bg-white/95 dark:bg-[#050505]/95 backdrop-blur-3xl px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-2 border border-slate-200 dark:border-white/10 transition-all duration-300">
            <div className="w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
            <span className="text-[10px] font-bold tracking-tight text-slate-600 dark:text-white">Memuat Bidang WP...</span>
          </div>
        )}

        {/* Panel GIS Sync Notification */}
        {showWp && !loadingWp && wpSyncStats && !isPublic && (
          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-[500] max-w-sm w-[calc(100%-3rem)] bg-white/95 dark:bg-zinc-900/95 backdrop-blur-xl rounded-2xl shadow-2xl border border-slate-200 dark:border-white/10 overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 dark:bg-zinc-800 border-b border-slate-100 dark:border-zinc-700 flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse"></div>
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-300">Info Sinkronisasi GIS</span>
            </div>
            <div className="px-4 py-3 flex gap-4">
              {wpSyncStats.missingFromGis > 0 && (
                <div className="flex-1">
                  <div className="text-rose-600 font-black text-lg leading-none">{wpSyncStats.missingFromGis}</div>
                  <div className="text-[9px] font-bold text-rose-500 uppercase tracking-wider mt-0.5">NOP belum terpetakan</div>
                </div>
              )}
              {wpSyncStats.gisOnlyCount > 0 && (
                <div className="flex-1">
                  <div className="text-slate-500 font-black text-lg leading-none">{wpSyncStats.gisOnlyCount}</div>
                  <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">Bidang tanpa data (abu-abu)</div>
                </div>
              )}
            </div>
            {wpSyncStats.missingFromGis > 0 && (
              <div className="px-4 pb-3">
                <a
                  href={`/laporan-gis?tahun=${tahun}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full text-center bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-black uppercase tracking-widest py-2 rounded-xl transition-colors"
                >
                  Lihat Laporan GIS →
                </a>
              </div>
            )}
          </div>
        )}

        {editingWp && (
          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-[1000] bg-white dark:bg-zinc-950 border-2 border-indigo-500 shadow-2xl rounded-2xl p-4 flex items-center gap-4 animate-in fade-in slide-in-from-bottom-5 w-[calc(100%-3rem)] max-w-md">
            <div className="flex-1 flex flex-col min-w-0">
              <span className="text-[10px] font-black text-indigo-500 uppercase tracking-wider">Mode Edit Batas</span>
              <span className="text-sm font-bold truncate">{editingWp.name}</span>
              <span className="text-[10px] text-zinc-500 font-mono truncate">{editingWp.fullNop}</span>
            </div>
            <div className="flex gap-2 shrink-0">
              <button
                onClick={handleCancelEdit}
                className="px-3 py-1.5 text-xs font-bold text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 border border-zinc-200 dark:border-zinc-800 rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={handleSaveEdit}
                className="px-4 py-1.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors shadow-md hover:shadow-indigo-500/10 cursor-pointer"
              >
                Simpan
              </button>
            </div>
          </div>
        )}
      </div>

      {appDialog}
      {(!isPublic || showUnpaidDetailsGis) && dialogConfig && (
        <RegionUnpaidDialog
          open={openUnpaidDialog}
          onOpenChange={setOpenUnpaidDialog}
          tahun={tahun}
          type={dialogConfig.type}
          rt={dialogConfig.rt}
          rw={dialogConfig.rw}
          dusun={dialogConfig.dusun}
          blok={dialogConfig.blok}
          title={dialogConfig.title}
          container={portalContainer}
        />
      )}
    </div>
  );
}
