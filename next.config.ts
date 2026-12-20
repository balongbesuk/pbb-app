import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Paket jadi: hasil build mandiri (.next/standalone) untuk install/update
  // tanpa npm ci/build di server tujuan. Lihat .github/workflows/release.yml.
  output: "standalone",
  // Binding native better-sqlite3 wajib ikut ter-trace ke paket standalone;
  // tanpa ini /api/health 500 di folder bersih (terbukti di uji 2026-12-20).
  outputFileTracingIncludes: {
    "/**": ["./node_modules/better-sqlite3/build/**/*"],
  },
  poweredByHeader: false,
  compress: true,
  // Allow local images to use query strings for cache busting
  // Configured specifically for the /uploads directory where Logos are stored
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 86400,
    localPatterns: [
      {
        pathname: "/uploads/**",
        search: "?*",
      },
      {
        pathname: "/favicon.ico",
        search: "?*",
      },
    ],
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "recharts", "date-fns", "framer-motion"],
    serverActions: {
      bodySizeLimit: "25mb",
    },
  },
  // Lib berat khusus server: jangan dibundel, muat dari node_modules saat dipakai
  serverExternalPackages: [
    "@prisma/client",
    "@prisma/adapter-better-sqlite3",
    "better-sqlite3",
    "exceljs",
    "unzipper",
    "cheerio",
    "axios",
    "docx",
    "pdf-lib",
    "pdf-parse",
    "pdfjs-dist",
    "adm-zip",
    "busboy",
    "expo-server-sdk",
    "web-push",
    "bcryptjs",
    "@jspawn/ghostscript-wasm",
    "togeojson",
    "@xmldom/xmldom",
  ],
  async headers() {
    return [
      {
        source: "/(favicon.ico|push-icon.png|robots.txt)",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400" }],
      },
      {
        source: "/:path*",
        headers: [
          {
            key: "X-Robots-Tag",
            value: "noindex, nofollow, noarchive, nosnippet",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
