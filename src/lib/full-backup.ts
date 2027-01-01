import fs from "fs";
import path from "path";
import crypto from "crypto";
import AdmZip from "adm-zip";
import { resolveSqliteDatabasePath } from "@/lib/database-path";
import { getArchivePath, getStorageRoot } from "@/lib/storage";
import { prisma } from "@/lib/prisma";

/**
 * Backup aplikasi utuh (format v2):
 *
 *   manifest.json   daftar file + sha256 + ringkasan per bagian
 *   dev.db          snapshot SQLite konsisten (VACUUM INTO, aman WAL)
 *   uploads/        public/uploads (avatar, logo, tanda tangan)
 *   arsip-pbb/      arsip digital SPPT (STORAGE_ROOT/arsip-pbb)
 *   maps/           public/maps (peta wilayah)
 *   storage-maps/   STORAGE_ROOT/maps (wp.json poligon WP, di luar public)
 *   env.template    contoh .env TANPA rahasia — .env asli tidak pernah
 *                   ikut backup; secret wajib diisi ulang saat pindah server.
 *
 * Catatan: ZIP dibangun di memori (AdmZip), sama seperti backup lama.
 * Untuk arsip sangat besar (>~500MB) proses ini butuh RAM sebanding.
 */

export const FULL_BACKUP_FORMAT = "pbb-full-backup";
export const FULL_BACKUP_VERSION = 2;

export interface BackupPaths {
  cwd: string;
  dbPath: string;
  uploadsPath: string;
  archivePath: string;
  mapsPath: string;
  storageMapsPath: string;
  backupDir: string;
  tmpDir: string;
}

/** Bagian folder dalam ZIP: prefix ZIP -> kunci path target. */
export const BACKUP_FOLDER_SECTIONS = [
  { zipPrefix: "uploads", pathKey: "uploadsPath", label: "uploads" },
  { zipPrefix: "arsip-pbb", pathKey: "archivePath", label: "arsip digital" },
  { zipPrefix: "maps", pathKey: "mapsPath", label: "peta" },
  { zipPrefix: "storage-maps", pathKey: "storageMapsPath", label: "peta WP (storage)" },
] as const;

export type BackupFolderSection = (typeof BACKUP_FOLDER_SECTIONS)[number];

export function resolveBackupPaths(overrides: Partial<BackupPaths> = {}): BackupPaths {
  const cwd = overrides.cwd ?? process.cwd();
  return {
    cwd,
    dbPath: overrides.dbPath ?? resolveSqliteDatabasePath(),
    uploadsPath:
      overrides.uploadsPath ?? path.join(/* turbopackIgnore: true */ cwd, "public", "uploads"),
    archivePath: overrides.archivePath ?? getArchivePath(),
    mapsPath: overrides.mapsPath ?? path.join(/* turbopackIgnore: true */ cwd, "public", "maps"),
    storageMapsPath: overrides.storageMapsPath ?? path.join(getStorageRoot(), "maps"),
    backupDir: overrides.backupDir ?? path.join(/* turbopackIgnore: true */ cwd, "backups"),
    tmpDir: overrides.tmpDir ?? path.join(/* turbopackIgnore: true */ cwd, "tmp"),
  };
}

export interface BackupManifestFile {
  path: string;
  size: number;
  sha256: string;
}

export interface BackupManifest {
  format: string;
  version: number;
  createdAt: string;
  appVersion: string;
  database: string;
  sections: Record<string, { present: boolean; fileCount: number; totalBytes: number }>;
  files: BackupManifestFile[];
  notes: string[];
}

function sha256(buffer: Buffer): string {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function readAppVersion(cwd: string): string {
  try {
    const pkg = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ path.join(cwd, "package.json"), "utf-8")) as {
      version?: string;
    };
    return pkg.version ?? "unknown";
  } catch {
    return "unknown";
  }
}

const SECRET_KEY_PATTERN = /(SECRET|PASSWORD|PRIVATE|TOKEN|_KEY$)/i;

/**
 * Ubah isi .env.example menjadi template aman: nilai kunci rahasia
 * diganti placeholder. .env asli tidak pernah dibaca di sini.
 */
export function buildEnvTemplate(exampleContent: string | null): string {
  const header = [
    "# Template .env dari backup PBB — TANPA rahasia.",
    "# Salin menjadi .env lalu isi ulang semua secret (NEXTAUTH_SECRET,",
    "# ADMIN_PASSWORD, CRON_SECRET, VAPID, Turnstile) dengan nilai baru.",
    "",
  ].join("\n");

  if (!exampleContent) {
    return (
      header +
      [
        'NODE_ENV="production"',
        'DATABASE_URL="file:./dev.db"',
        'NEXTAUTH_URL="http://localhost:3000"',
        'NEXTAUTH_SECRET="ganti-dengan-secret-baru"',
        'ADMIN_PASSWORD="ganti-dengan-password-kuat"',
        'STORAGE_ROOT=""',
        "",
      ].join("\n")
    );
  }

  const scrubbed = exampleContent
    .split(/\r?\n/)
    .map((line) => {
      const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
      if (!match) return line;
      const [, key] = match;
      if (SECRET_KEY_PATTERN.test(key)) {
        return `${key}="ganti-dengan-nilai-baru"`;
      }
      return line;
    })
    .join("\n");

  return header + scrubbed + (scrubbed.endsWith("\n") ? "" : "\n");
}

function walkFiles(rootDir: string): string[] {
  const results: string[] = [];
  const stack = [rootDir];
  while (stack.length > 0) {
    const dir = stack.pop() as string;
    for (const entry of fs.readdirSync(/*turbopackIgnore: true*/ dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) continue; // jangan ikuti symlink keluar folder
      if (entry.isDirectory()) stack.push(full);
      else if (entry.isFile()) results.push(full);
    }
  }
  return results.sort();
}

export interface BuildFullBackupOptions {
  paths?: Partial<BackupPaths>;
  /** Path snapshot DB yang sudah dibuat; bila kosong dibuat via VACUUM INTO. */
  snapshotDbPath?: string;
  createdAt?: Date;
}

export async function buildFullBackupZip(
  options: BuildFullBackupOptions = {}
): Promise<{ buffer: Buffer; manifest: BackupManifest }> {
  const paths = resolveBackupPaths(options.paths);
  const createdAt = options.createdAt ?? new Date();

  if (!fs.existsSync(paths.dbPath) && !options.snapshotDbPath) {
    throw new Error("Database file not found");
  }

  let snapshotPath = options.snapshotDbPath ?? null;
  let ownSnapshot = false;
  try {
    if (!snapshotPath) {
      fs.mkdirSync(paths.tmpDir, { recursive: true });
      snapshotPath = path.join(
        paths.tmpDir,
        `backup-snapshot-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.db`
      );
      // Snapshot konsisten walau DB live dalam mode WAL.
      await prisma.$executeRawUnsafe(`VACUUM INTO '${snapshotPath.replace(/'/g, "''")}';`);
      ownSnapshot = true;
    }

    const zip = new AdmZip();
    const files: BackupManifestFile[] = [];
    const sections: BackupManifest["sections"] = {};

    const addEntry = (zipPath: string, buffer: Buffer) => {
      zip.addFile(zipPath, buffer);
      files.push({ path: zipPath, size: buffer.length, sha256: sha256(buffer) });
    };

    addEntry("dev.db", fs.readFileSync(/*turbopackIgnore: true*/ snapshotPath));
    sections.database = { present: true, fileCount: 1, totalBytes: files[0].size };

    for (const section of BACKUP_FOLDER_SECTIONS) {
      const sourceDir = paths[section.pathKey];
      const present = fs.existsSync(sourceDir) && fs.statSync(/*turbopackIgnore: true*/ sourceDir).isDirectory();
      let fileCount = 0;
      let totalBytes = 0;
      if (present) {
        for (const filePath of walkFiles(sourceDir)) {
          const rel = path.relative(sourceDir, filePath).split(path.sep).join("/");
          const buffer = fs.readFileSync(/*turbopackIgnore: true*/ filePath);
          addEntry(`${section.zipPrefix}/${rel}`, buffer);
          fileCount += 1;
          totalBytes += buffer.length;
        }
      }
      sections[section.zipPrefix] = { present, fileCount, totalBytes };
    }

    const examplePath = path.join(paths.cwd, ".env.example");
    const exampleContent = fs.existsSync(examplePath)
      ? fs.readFileSync(/*turbopackIgnore: true*/ examplePath, "utf-8")
      : null;
    addEntry("env.template", Buffer.from(buildEnvTemplate(exampleContent), "utf-8"));

    const manifest: BackupManifest = {
      format: FULL_BACKUP_FORMAT,
      version: FULL_BACKUP_VERSION,
      createdAt: createdAt.toISOString(),
      appVersion: readAppVersion(paths.cwd),
      database: "dev.db",
      sections,
      files,
      notes: [
        "env.template tidak berisi rahasia; .env asli tidak ikut backup.",
        "Restore mengganti database dan setiap bagian folder yang present=true.",
        "Simpan file ini di tempat aman: database berisi data WP dan hash password pengguna.",
      ],
    };
    zip.addFile("manifest.json", Buffer.from(JSON.stringify(manifest, null, 2), "utf-8"));

    return { buffer: zip.toBuffer(), manifest };
  } finally {
    if (ownSnapshot && snapshotPath && fs.existsSync(snapshotPath)) {
      try {
        fs.unlinkSync(snapshotPath);
      } catch {
        // abaikan
      }
    }
  }
}

/** Tulis backup utuh ke file (dipakai backup pengaman sebelum restore). */
export async function writeFullBackupToFile(
  destPath: string,
  options: BuildFullBackupOptions = {}
): Promise<BackupManifest> {
  return streamFullBackupToFile(destPath, options);
}

/* ------------------------------------------------------------------ */
/* Backup streaming ke file: ZIP ditulis bertahap ke disk (metode     */
/* store, tanpa kompresi) agar arsip besar tidak memenuhi RAM VPS     */
/* kecil dan tidak memblokir event loop. Format isi sama persis       */
/* dengan buildFullBackupZip (manifest + checksum sha256).            */
/* ------------------------------------------------------------------ */

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32Update(crc: number, buf: Buffer): number {
  let c = crc ^ -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return c ^ -1;
}

interface ZipEntryMeta {
  name: string;
  size: number;
  crc: number;
  offset: number;
}

async function hashAndCrcFile(filePath: string): Promise<{ size: number; sha256: string; crc: number }> {
  const hash = crypto.createHash("sha256");
  let size = 0;
  let crc = 0;
  for await (const chunk of fs.createReadStream(/*turbopackIgnore: true*/ filePath)) {
    const buf = chunk as Buffer;
    hash.update(buf);
    crc = crc32Update(crc, buf);
    size += buf.length;
  }
  return { size, sha256: hash.digest("hex"), crc: crc >>> 0 };
}

function dosDateTime(date: Date): { time: number; day: number } {
  const time =
    (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const day =
    ((Math.max(1980, date.getFullYear()) - 1980) << 9) |
    ((date.getMonth() + 1) << 5) |
    date.getDate();
  return { time, day };
}

export async function streamFullBackupToFile(
  destPath: string,
  options: BuildFullBackupOptions = {}
): Promise<BackupManifest> {
  const paths = resolveBackupPaths(options.paths);
  const createdAt = options.createdAt ?? new Date();
  if (!fs.existsSync(paths.dbPath) && !options.snapshotDbPath) {
    throw new Error("Database file not found");
  }

  let snapshotPath = options.snapshotDbPath ?? null;
  let ownSnapshot = false;
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const tmpPath = `${destPath}.tmp-${crypto.randomBytes(4).toString("hex")}`;
  const out = fs.createWriteStream(/*turbopackIgnore: true*/ tmpPath);
  let offset = 0;
  const write = async (buf: Buffer) => {
    offset += buf.length;
    if (!out.write(buf)) await new Promise<void>((r) => out.once("drain", r));
  };
  const entries: ZipEntryMeta[] = [];
  const { time, day } = dosDateTime(createdAt);

  const writeEntryHeader = async (name: string, size: number, crc: number) => {
    const nameBuf = Buffer.from(name, "utf-8");
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0x0800, 6); // UTF-8
    header.writeUInt16LE(0, 8); // store
    header.writeUInt16LE(time, 10);
    header.writeUInt16LE(day, 12);
    header.writeUInt32LE(crc, 14);
    header.writeUInt32LE(size, 18);
    header.writeUInt32LE(size, 22);
    header.writeUInt16LE(nameBuf.length, 26);
    header.writeUInt16LE(0, 28);
    entries.push({ name, size, crc, offset });
    await write(header);
    await write(nameBuf);
  };

  try {
    if (!snapshotPath) {
      fs.mkdirSync(paths.tmpDir, { recursive: true });
      snapshotPath = path.join(
        paths.tmpDir,
        `backup-snapshot-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.db`
      );
      await prisma.$executeRawUnsafe(`VACUUM INTO '${snapshotPath.replace(/'/g, "''")}';`);
      ownSnapshot = true;
    }

    const files: BackupManifestFile[] = [];
    const sections: BackupManifest["sections"] = {};

    const addFileEntry = async (zipPath: string, filePath: string) => {
      const meta = await hashAndCrcFile(filePath);
      await writeEntryHeader(zipPath, meta.size, meta.crc);
      for await (const chunk of fs.createReadStream(/*turbopackIgnore: true*/ filePath)) {
        await write(chunk as Buffer);
      }
      files.push({ path: zipPath, size: meta.size, sha256: meta.sha256 });
      return meta.size;
    };

    const dbSize = await addFileEntry("dev.db", snapshotPath);
    sections.database = { present: true, fileCount: 1, totalBytes: dbSize };

    for (const section of BACKUP_FOLDER_SECTIONS) {
      const sourceDir = paths[section.pathKey];
      const present =
        fs.existsSync(sourceDir) && fs.statSync(/*turbopackIgnore: true*/ sourceDir).isDirectory();
      let fileCount = 0;
      let totalBytes = 0;
      if (present) {
        for (const filePath of walkFiles(sourceDir)) {
          const rel = path.relative(sourceDir, filePath).split(path.sep).join("/");
          totalBytes += await addFileEntry(`${section.zipPrefix}/${rel}`, filePath);
          fileCount += 1;
        }
      }
      sections[section.zipPrefix] = { present, fileCount, totalBytes };
    }

    const examplePath = path.join(paths.cwd, ".env.example");
    const exampleContent = fs.existsSync(examplePath)
      ? fs.readFileSync(/*turbopackIgnore: true*/ examplePath, "utf-8")
      : null;
    const envBuf = Buffer.from(buildEnvTemplate(exampleContent), "utf-8");
    await writeEntryHeader("env.template", envBuf.length, crc32Update(0, envBuf) >>> 0);
    await write(envBuf);
    files.push({ path: "env.template", size: envBuf.length, sha256: sha256(envBuf) });

    const manifest: BackupManifest = {
      format: FULL_BACKUP_FORMAT,
      version: FULL_BACKUP_VERSION,
      createdAt: createdAt.toISOString(),
      appVersion: readAppVersion(paths.cwd),
      database: "dev.db",
      sections,
      files,
      notes: [
        "env.template tidak berisi rahasia; .env asli tidak ikut backup.",
        "Restore mengganti database dan setiap bagian folder yang present=true.",
        "Simpan file ini di tempat aman: database berisi data WP dan hash password pengguna.",
      ],
    };
    const manifestBuf = Buffer.from(JSON.stringify(manifest, null, 2), "utf-8");
    await writeEntryHeader(
      "manifest.json",
      manifestBuf.length,
      crc32Update(0, manifestBuf) >>> 0
    );
    await write(manifestBuf);

    const cdStart = offset;
    for (const entry of entries) {
      const nameBuf = Buffer.from(entry.name, "utf-8");
      const cd = Buffer.alloc(46);
      cd.writeUInt32LE(0x02014b50, 0);
      cd.writeUInt16LE(20, 4);
      cd.writeUInt16LE(20, 6);
      cd.writeUInt16LE(0x0800, 8);
      cd.writeUInt16LE(0, 10);
      cd.writeUInt16LE(time, 12);
      cd.writeUInt16LE(day, 14);
      cd.writeUInt32LE(entry.crc, 16);
      cd.writeUInt32LE(entry.size, 20);
      cd.writeUInt32LE(entry.size, 24);
      cd.writeUInt16LE(nameBuf.length, 28);
      cd.writeUInt32LE(entry.offset, 42);
      await write(cd);
      await write(nameBuf);
    }
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(entries.length, 8);
    end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(offset - cdStart, 12);
    end.writeUInt32LE(cdStart, 16);
    await write(end);

    await new Promise<void>((resolve, reject) => {
      out.end(() => resolve());
      out.once("error", reject);
    });
    fs.renameSync(tmpPath, destPath);
    return manifest;
  } catch (error) {
    out.destroy();
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // abaikan
    }
    throw error;
  } finally {
    if (ownSnapshot && snapshotPath && fs.existsSync(snapshotPath)) {
      try {
        fs.unlinkSync(snapshotPath);
      } catch {
        // abaikan
      }
    }
  }
}
