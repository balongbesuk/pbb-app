import fs from "fs";
import path from "path";
import crypto from "crypto";
import AdmZip from "adm-zip";
import Database from "better-sqlite3";
import { prisma } from "@/lib/prisma";
import { resolveSafeChildPath } from "@/lib/file-security";
import {
  BACKUP_FOLDER_SECTIONS,
  FULL_BACKUP_FORMAT,
  FULL_BACKUP_VERSION,
  resolveBackupPaths,
  writeFullBackupToFile,
  type BackupManifest,
  type BackupPaths,
} from "@/lib/full-backup";

/**
 * Restore backup utuh (v2, dengan manifest+checksum) dan backup lama
 * (v1: dev.db + uploads/ saja).
 *
 * Urutan aman:
 *  1. Validasi ZIP, manifest, sha256 tiap file, dan database
 *     (magic header, PRAGMA integrity_check, tabel inti) di staging.
 *     Belum ada file aktif yang disentuh pada tahap ini.
 *  2. Backup pengaman keadaan sekarang -> backups/pre-restore-<waktu>.zip.
 *     Gagal membuat backup pengaman = restore dibatalkan.
 *  3. Swap per bagian (folder dulu, database terakhir): yang lama
 *     digeser ke sibling `.rollback-*`, yang baru dipasang lewat
 *     salin-ke-sibling-lalu-rename.
 *  4. Verifikasi database hasil swap. Gagal di tahap mana pun setelah
 *     swap mulai -> rollback mengembalikan keadaan semula.
 *
 * Bagian folder yang tidak ada di backup (present=false / format lama)
 * tidak disentuh. Bagian yang present diganti utuh, bukan digabung.
 * env.template tidak pernah ditulis menjadi .env.
 */

export const MAX_RESTORE_ZIP_SIZE = 512 * 1024 * 1024;
const MAX_RESTORE_UNCOMPRESSED_SIZE = 1024 * 1024 * 1024;
const MAX_RESTORE_ENTRIES = 20000;
const SQLITE_MAGIC_HEADER = "SQLite format 3\0";
const CORE_TABLES = ["User", "TaxData", "VillageConfig", "AuditLog"];
const PRE_RESTORE_KEEP = 3;

// Jaga sinkron dengan prisma/migrations/*_add_payment_ledger.
const PAYMENT_LEDGER_DDL = `
CREATE TABLE IF NOT EXISTS "PaymentLedger" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taxDataId" INTEGER,
    "nop" TEXT NOT NULL,
    "tahun" INTEGER NOT NULL,
    "namaWp" TEXT,
    "fromStatus" TEXT,
    "toStatus" TEXT NOT NULL,
    "amountBefore" REAL NOT NULL DEFAULT 0,
    "amountAfter" REAL NOT NULL DEFAULT 0,
    "sisaBefore" REAL NOT NULL DEFAULT 0,
    "sisaAfter" REAL NOT NULL DEFAULT 0,
    "tanggalBayar" DATETIME,
    "tempatBayar" TEXT,
    "source" TEXT NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT,
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PaymentLedger_taxDataId_fkey" FOREIGN KEY ("taxDataId") REFERENCES "TaxData" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PaymentLedger_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "PaymentLedger_taxDataId_createdAt_idx" ON "PaymentLedger"("taxDataId", "createdAt");
CREATE INDEX IF NOT EXISTS "PaymentLedger_nop_tahun_createdAt_idx" ON "PaymentLedger"("nop", "tahun", "createdAt");
CREATE INDEX IF NOT EXISTS "PaymentLedger_createdAt_idx" ON "PaymentLedger"("createdAt");
CREATE INDEX IF NOT EXISTS "PaymentLedger_actorId_createdAt_idx" ON "PaymentLedger"("actorId", "createdAt");
CREATE INDEX IF NOT EXISTS "PaymentLedger_source_createdAt_idx" ON "PaymentLedger"("source", "createdAt");
`;

// Jaga sinkron dengan prisma/migrations/*_add_mobile_sync_operation.
const MOBILE_SYNC_OPERATION_DDL = `
CREATE TABLE IF NOT EXISTS "MobileSyncOperation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientOpId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "taxId" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MobileSyncOperation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MobileSyncOperation_taxId_fkey" FOREIGN KEY ("taxId") REFERENCES "TaxData" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "MobileSyncOperation_clientOpId_key" ON "MobileSyncOperation"("clientOpId");
CREATE INDEX IF NOT EXISTS "MobileSyncOperation_taxId_createdAt_idx" ON "MobileSyncOperation"("taxId", "createdAt");
CREATE INDEX IF NOT EXISTS "MobileSyncOperation_userId_createdAt_idx" ON "MobileSyncOperation"("userId", "createdAt");
`;

export interface RestoreResult {
  success: boolean;
  message: string;
  preRestoreBackup?: string;
  restoredSections?: string[];
}

export interface RestoreOptions {
  paths?: Partial<BackupPaths>;
  /** Untuk pengujian; default memutus koneksi Prisma. */
  disconnect?: () => Promise<void>;
  /** Untuk pengujian; default menulis backup utuh keadaan sekarang. */
  createPreRestoreBackup?: (destPath: string, paths: BackupPaths) => Promise<void>;
  hooks?: {
    /** Untuk pengujian rollback: dipanggil sebelum tiap bagian dipasang. */
    beforePlace?: (section: string) => void;
  };
}

let restoreInProgress = false;

function ensureDir(dir: string) {
  fs.mkdirSync(dir, { recursive: true });
}

function sha256(buffer: Buffer): string {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function isAllowedEntry(entryName: string): boolean {
  if (entryName === "dev.db" || entryName === "manifest.json" || entryName === "env.template") {
    return true;
  }
  return BACKUP_FOLDER_SECTIONS.some(
    (section) =>
      entryName === `${section.zipPrefix}/` || entryName.startsWith(`${section.zipPrefix}/`)
  );
}

function assertSafeEntryName(entryName: string) {
  if (
    !entryName ||
    entryName.includes("\\") ||
    entryName.startsWith("/") ||
    /^[a-zA-Z]:/.test(entryName) ||
    entryName.split("/").some((part) => part === ".." || part === ".")
  ) {
    throw new Error(`ZIP restore mengandung path tidak aman: ${entryName}`);
  }
}

function validateDatabaseFile(dbFile: string, opts: { ensureLedger: boolean }): boolean {
  const header = Buffer.alloc(16);
  const fd = fs.openSync(dbFile, "r");
  try {
    fs.readSync(fd, header, 0, 16, 0);
  } finally {
    fs.closeSync(fd);
  }
  if (header.toString("utf8") !== SQLITE_MAGIC_HEADER) {
    throw new Error("File dev.db di dalam ZIP bukan database SQLite yang valid.");
  }

  const db = new Database(dbFile, opts.ensureLedger ? {} : { readonly: true });
  let ledgerCreated = false;
  try {
    const integrity = db.pragma("integrity_check", { simple: true }) as string;
    if (integrity !== "ok") {
      throw new Error(`Database di dalam ZIP rusak (integrity_check: ${integrity}).`);
    }
    const tables = new Set(
      (
        db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as Array<{
          name: string;
        }>
      ).map((row) => row.name)
    );
    const missing = CORE_TABLES.filter((table) => !tables.has(table));
    if (missing.length > 0) {
      throw new Error(
        `Database di dalam ZIP bukan database PBB (tabel hilang: ${missing.join(", ")}).`
      );
    }
    const taxColumns = new Set(
      (db.prepare("PRAGMA table_info(TaxData)").all() as Array<{ name: string }>).map(
        (row) => row.name
      )
    );
    for (const column of ["nop", "tahun", "paymentStatus", "pembayaran"]) {
      if (!taxColumns.has(column)) {
        throw new Error(`Database di dalam ZIP tidak cocok (kolom TaxData.${column} hilang).`);
      }
    }

    if (opts.ensureLedger && !tables.has("PaymentLedger")) {
      // Backup lama (sebelum ledger ada): buat tabelnya di salinan staging
      // agar aplikasi langsung bisa mencatat pembayaran setelah restore.
      db.exec(PAYMENT_LEDGER_DDL);
      ledgerCreated = true;
    }
    if (opts.ensureLedger && !tables.has("MobileSyncOperation")) {
      // Backup lama (sebelum antrean offline ada): buat tabel idempotensi
      // sinkron petugas agar endpoint status tidak gagal setelah restore.
      db.exec(MOBILE_SYNC_OPERATION_DDL);
      ledgerCreated = true;
    }
    if (opts.ensureLedger) {
      db.pragma("wal_checkpoint(TRUNCATE)");
    }
  } finally {
    db.close();
  }
  if (opts.ensureLedger) {
    for (const suffix of ["-wal", "-shm", "-journal"]) {
      try {
        fs.unlinkSync(dbFile + suffix);
      } catch {
        // tidak ada sidecar, abaikan
      }
    }
  }
  return ledgerCreated;
}

interface SwapRecord {
  label: string;
  target: string;
  rollbackPath: string | null;
}

function moveAside(target: string, suffix: string): string | null {
  if (!fs.existsSync(target)) return null;
  const rollbackPath = `${target}.rollback-${suffix}`;
  fs.renameSync(target, rollbackPath);
  return rollbackPath;
}

function placeDirectory(stagedDir: string, targetDir: string, suffix: string) {
  ensureDir(path.dirname(targetDir));
  const tmpTarget = `${targetDir}.tmp-${suffix}`;
  fs.rmSync(tmpTarget, { recursive: true, force: true });
  fs.cpSync(stagedDir, tmpTarget, { recursive: true });
  fs.renameSync(tmpTarget, targetDir);
}

function placeFile(stagedFile: string, targetFile: string, suffix: string) {
  ensureDir(path.dirname(targetFile));
  const tmpTarget = `${targetFile}.tmp-${suffix}`;
  fs.copyFileSync(stagedFile, tmpTarget);
  fs.renameSync(tmpTarget, targetFile);
}

function rollbackSwaps(
  records: SwapRecord[],
  dbSidecars: Array<{ target: string; rollbackPath: string | null }>
): string[] {
  const failures: string[] = [];
  for (const record of [...records].reverse()) {
    try {
      fs.rmSync(record.target, { recursive: true, force: true });
      if (record.rollbackPath && fs.existsSync(record.rollbackPath)) {
        fs.renameSync(record.rollbackPath, record.target);
      }
    } catch {
      failures.push(record.rollbackPath ?? record.target);
    }
  }
  for (const sidecar of dbSidecars) {
    try {
      fs.rmSync(sidecar.target, { force: true });
      if (sidecar.rollbackPath && fs.existsSync(sidecar.rollbackPath)) {
        fs.renameSync(sidecar.rollbackPath, sidecar.target);
      }
    } catch {
      failures.push(sidecar.rollbackPath ?? sidecar.target);
    }
  }
  return failures;
}

function prunePreRestoreBackups(backupDir: string, keepFile: string) {
  try {
    const files = fs
      .readdirSync(backupDir)
      .filter((name) => name.startsWith("pre-restore-") && name.endsWith(".zip"))
      .map((name) => ({ name, time: fs.statSync(path.join(backupDir, name)).mtimeMs }))
      .sort((a, b) => b.time - a.time);
    for (const file of files.slice(PRE_RESTORE_KEEP)) {
      if (path.join(backupDir, file.name) !== keepFile) {
        fs.unlinkSync(path.join(backupDir, file.name));
      }
    }
  } catch {
    // pembersihan gagal tidak menggagalkan restore
  }
}

export async function restoreDatabaseFromZip(
  zipBuffer: Buffer,
  options: RestoreOptions = {}
): Promise<RestoreResult> {
  if (restoreInProgress) {
    return { success: false, message: "Restore lain sedang berjalan. Tunggu sampai selesai." };
  }
  restoreInProgress = true;

  const paths = resolveBackupPaths(options.paths);
  const suffix = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  const stagingDir = path.join(paths.tmpDir, `restore-staging-${suffix}`);
  const swaps: SwapRecord[] = [];
  const dbSidecars: Array<{ target: string; rollbackPath: string | null }> = [];
  let swapStarted = false;
  let preRestoreBackupPath: string | null = null;

  try {
    if (zipBuffer.length === 0) throw new Error("File backup kosong.");
    if (zipBuffer.length > MAX_RESTORE_ZIP_SIZE) {
      throw new Error(
        `Ukuran file backup terlalu besar. Maksimal ${MAX_RESTORE_ZIP_SIZE / 1024 / 1024}MB.`
      );
    }

    let zip: AdmZip;
    try {
      zip = new AdmZip(zipBuffer);
    } catch {
      throw new Error("Format ZIP tidak valid.");
    }

    const entries = zip.getEntries();
    if (entries.length === 0) throw new Error("ZIP restore kosong.");
    if (entries.length > MAX_RESTORE_ENTRIES) {
      throw new Error("ZIP restore berisi terlalu banyak file.");
    }

    const fileEntries = entries.filter((entry) => !entry.isDirectory);
    const seen = new Set<string>();
    let totalUncompressed = 0;
    for (const entry of entries) {
      assertSafeEntryName(entry.entryName);
      if (!isAllowedEntry(entry.entryName)) {
        throw new Error(`ZIP restore mengandung file tidak diizinkan: ${entry.entryName}`);
      }
      if (!entry.isDirectory) {
        if (seen.has(entry.entryName)) {
          throw new Error(`ZIP restore mengandung file ganda: ${entry.entryName}`);
        }
        seen.add(entry.entryName);
        totalUncompressed += Math.max(0, entry.header?.size || 0);
      }
    }
    if (totalUncompressed > MAX_RESTORE_UNCOMPRESSED_SIZE) {
      throw new Error("Ukuran hasil ekstraksi ZIP melebihi batas aman (maksimal 1GB).");
    }
    if (!seen.has("dev.db")) {
      throw new Error("Backup harus berisi tepat satu file database bernama dev.db di root ZIP.");
    }

    // Manifest (v2): cocokkan daftar file + checksum. Tanpa manifest = v1.
    let manifest: BackupManifest | null = null;
    const manifestEntry = fileEntries.find((entry) => entry.entryName === "manifest.json");
    if (manifestEntry) {
      try {
        manifest = JSON.parse(manifestEntry.getData().toString("utf-8")) as BackupManifest;
      } catch {
        throw new Error("manifest.json di dalam ZIP tidak valid.");
      }
      if (manifest.format !== FULL_BACKUP_FORMAT || manifest.version > FULL_BACKUP_VERSION) {
        throw new Error("Format backup tidak dikenal atau berasal dari versi aplikasi lebih baru.");
      }
      if (!Array.isArray(manifest.files)) {
        throw new Error("manifest.json tidak berisi daftar file.");
      }
      const manifestPaths = new Set(manifest.files.map((file) => file.path));
      for (const entry of fileEntries) {
        if (entry.entryName !== "manifest.json" && !manifestPaths.has(entry.entryName)) {
          throw new Error(`File ${entry.entryName} tidak tercatat di manifest backup.`);
        }
      }
      for (const file of manifest.files) {
        if (!seen.has(file.path)) {
          throw new Error(`File ${file.path} tercatat di manifest tetapi tidak ada di ZIP.`);
        }
      }
    }
    const manifestByPath = new Map((manifest?.files ?? []).map((file) => [file.path, file]));

    // Bagian folder yang diganti: v2 mengikuti manifest, v1 mengikuti isi ZIP.
    const sectionsToRestore = BACKUP_FOLDER_SECTIONS.filter((section) => {
      if (manifest) return manifest.sections?.[section.zipPrefix]?.present === true;
      return fileEntries.some((entry) => entry.entryName.startsWith(`${section.zipPrefix}/`));
    });

    // Ekstrak ke staging + verifikasi checksum.
    ensureDir(stagingDir);
    let extractedBytes = 0;
    for (const entry of fileEntries) {
      if (entry.entryName === "manifest.json" || entry.entryName === "env.template") continue;
      const data = entry.getData();
      extractedBytes += data.length;
      if (extractedBytes > MAX_RESTORE_UNCOMPRESSED_SIZE) {
        throw new Error("Ukuran hasil ekstraksi ZIP melebihi batas aman (maksimal 1GB).");
      }
      const expected = manifestByPath.get(entry.entryName);
      if (expected && (expected.size !== data.length || expected.sha256 !== sha256(data))) {
        throw new Error(
          `Checksum ${entry.entryName} tidak cocok — file backup rusak atau diubah. Restore dibatalkan.`
        );
      }
      const target = resolveSafeChildPath(stagingDir, entry.entryName);
      ensureDir(path.dirname(target));
      fs.writeFileSync(target, data);
    }
    for (const section of sectionsToRestore) {
      ensureDir(path.join(stagingDir, section.zipPrefix));
    }

    const stagedDbPath = path.join(stagingDir, "dev.db");
    const ledgerCreated = validateDatabaseFile(stagedDbPath, { ensureLedger: true });

    // Backup pengaman keadaan sekarang; gagal = batal sebelum menyentuh apa pun.
    ensureDir(paths.backupDir);
    if (fs.existsSync(paths.dbPath)) {
      preRestoreBackupPath = path.join(paths.backupDir, `pre-restore-${suffix}.zip`);
      if (options.createPreRestoreBackup) {
        await options.createPreRestoreBackup(preRestoreBackupPath, paths);
      } else {
        await writeFullBackupToFile(preRestoreBackupPath, { paths });
      }
      if (!fs.existsSync(preRestoreBackupPath)) {
        throw new Error("Gagal membuat backup pengaman sebelum restore. Restore dibatalkan.");
      }
    }

    await (options.disconnect ?? (() => prisma.$disconnect()))();

    // Swap folder dulu, database terakhir.
    swapStarted = true;
    for (const section of sectionsToRestore) {
      const target = paths[section.pathKey];
      const rollbackPath = moveAside(target, suffix);
      swaps.push({ label: section.label, target, rollbackPath });
      options.hooks?.beforePlace?.(section.zipPrefix);
      placeDirectory(path.join(stagingDir, section.zipPrefix), target, suffix);
    }

    const dbRollbackPath = moveAside(paths.dbPath, suffix);
    swaps.push({ label: "database", target: paths.dbPath, rollbackPath: dbRollbackPath });
    for (const sidecarSuffix of ["-wal", "-shm", "-journal"]) {
      const sidecarTarget = paths.dbPath + sidecarSuffix;
      dbSidecars.push({ target: sidecarTarget, rollbackPath: moveAside(sidecarTarget, suffix) });
    }
    options.hooks?.beforePlace?.("dev.db");
    placeFile(stagedDbPath, paths.dbPath, suffix);

    // Verifikasi hasil swap sebelum menyatakan berhasil.
    validateDatabaseFile(paths.dbPath, { ensureLedger: false });

    // Berhasil: buang salinan rollback, rapikan backup pengaman lama.
    for (const record of swaps) {
      if (record.rollbackPath) {
        fs.rmSync(record.rollbackPath, { recursive: true, force: true });
      }
    }
    for (const sidecar of dbSidecars) {
      if (sidecar.rollbackPath) fs.rmSync(sidecar.rollbackPath, { force: true });
    }
    if (preRestoreBackupPath) prunePreRestoreBackups(paths.backupDir, preRestoreBackupPath);

    const restoredSections = ["database", ...sectionsToRestore.map((s) => s.label)];
    const parts = [
      `Restore berhasil: ${restoredSections.join(", ")} diganti dari backup.`,
      preRestoreBackupPath
        ? `Keadaan sebelum restore tersimpan di backups/${path.basename(preRestoreBackupPath)}.`
        : "Tidak ada database lama, jadi backup pengaman tidak dibuat.",
      ledgerCreated ? "Tabel catatan pembayaran dibuat karena backup berasal dari versi lama." : "",
      "Sebaiknya restart aplikasi agar semua koneksi memakai data baru.",
    ].filter(Boolean);

    return {
      success: true,
      message: parts.join(" "),
      preRestoreBackup: preRestoreBackupPath ? path.basename(preRestoreBackupPath) : undefined,
      restoredSections,
    };
  } catch (error) {
    console.error("Restore failed:", error);
    const message = error instanceof Error ? error.message : "Gagal memulihkan database.";
    if (swapStarted) {
      const failures = rollbackSwaps(swaps, dbSidecars);
      if (failures.length === 0) {
        return {
          success: false,
          message: `${message} Data lama sudah dipulihkan (rollback)${
            preRestoreBackupPath
              ? `; backup pengaman ada di backups/${path.basename(preRestoreBackupPath)}`
              : ""
          }.`,
          preRestoreBackup: preRestoreBackupPath ? path.basename(preRestoreBackupPath) : undefined,
        };
      }
      return {
        success: false,
        message: `${message} Rollback tidak tuntas; salinan data lama tertinggal di: ${failures.join(", ")}. Pulihkan manual dari backup pengaman${
          preRestoreBackupPath ? ` backups/${path.basename(preRestoreBackupPath)}` : ""
        }.`,
        preRestoreBackup: preRestoreBackupPath ? path.basename(preRestoreBackupPath) : undefined,
      };
    }
    return { success: false, message };
  } finally {
    restoreInProgress = false;
    fs.rmSync(stagingDir, { recursive: true, force: true });
  }
}
