// Restore manual dari ZIP backup (v2 utuh maupun v1 dev.db+uploads).
// Jalankan saat aplikasi BERHENTI. Logika sama dengan src/lib/restore.ts:
// validasi manifest/checksum/database -> backup pengaman -> swap -> rollback
// bila gagal. env.template tidak pernah ditulis menjadi .env.
import fs from "fs";
import path from "path";
import crypto from "crypto";
import AdmZip from "adm-zip";
import Database from "better-sqlite3";

const MAX_ZIP_SIZE = 512 * 1024 * 1024;
const MAX_UNCOMPRESSED = 1024 * 1024 * 1024;
const MAX_ENTRIES = 20000;
const CORE_TABLES = ["User", "TaxData", "VillageConfig", "AuditLog"];

function fail(message) {
  console.error(`ERROR: ${message}`);
  process.exit(1);
}
function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}
function sha256(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

const cwd = process.cwd();
const storageRoot = process.env.STORAGE_ROOT
  ? path.isAbsolute(process.env.STORAGE_ROOT)
    ? process.env.STORAGE_ROOT
    : path.join(cwd, process.env.STORAGE_ROOT)
  : path.join(cwd, "storage");

function resolveDbPath() {
  const url = process.env.DATABASE_URL;
  if (!url) return path.join(cwd, "dev.db");
  if (!url.startsWith("file:")) fail("Script restore manual hanya mendukung DATABASE_URL SQLite (file:...)");
  const raw = url.slice("file:".length);
  return path.isAbsolute(raw) ? raw : path.join(cwd, raw);
}

const SECTIONS = [
  { zipPrefix: "uploads", target: path.join(cwd, "public", "uploads") },
  { zipPrefix: "arsip-pbb", target: path.join(storageRoot, "arsip-pbb") },
  { zipPrefix: "maps", target: path.join(cwd, "public", "maps") },
  { zipPrefix: "storage-maps", target: path.join(storageRoot, "maps") },
];
const dbPath = resolveDbPath();
const backupDir = path.join(cwd, "backups");
const suffix = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
const stagingDir = path.join(cwd, "tmp", `restore-staging-${suffix}`);

const zipArg = process.argv[2];
if (!zipArg) fail("Gunakan: node scripts/restore-database-from-backup.mjs <path-to-backup.zip>");
const zipPath = path.resolve(cwd, zipArg);
if (!fs.existsSync(zipPath)) fail(`File backup tidak ditemukan: ${zipPath}`);
if (fs.statSync(zipPath).size > MAX_ZIP_SIZE) fail("Ukuran file backup terlalu besar. Maksimal 512MB.");

let zip;
try {
  zip = new AdmZip(zipPath);
} catch {
  fail("Format ZIP tidak valid.");
}
const entries = zip.getEntries();
if (entries.length === 0 || entries.length > MAX_ENTRIES) fail("ZIP restore kosong atau berisi terlalu banyak file.");
const fileEntries = entries.filter((e) => !e.isDirectory);
const seen = new Set();
let total = 0;
for (const entry of entries) {
  const name = entry.entryName;
  const allowed =
    ["dev.db", "manifest.json", "env.template"].includes(name) ||
    SECTIONS.some((s) => name === `${s.zipPrefix}/` || name.startsWith(`${s.zipPrefix}/`));
  if (
    !allowed ||
    name.includes("\\") ||
    name.startsWith("/") ||
    name.split("/").some((part) => part === ".." || part === ".")
  ) {
    fail(`ZIP restore mengandung file tidak diizinkan: ${name}`);
  }
  if (!entry.isDirectory) {
    if (seen.has(name)) fail(`ZIP restore mengandung file ganda: ${name}`);
    seen.add(name);
    total += Math.max(0, entry.header?.size || 0);
  }
}
if (total > MAX_UNCOMPRESSED) fail("Ukuran hasil ekstraksi ZIP melebihi batas aman (maksimal 1GB).");
if (!seen.has("dev.db")) fail("Backup harus berisi dev.db di root ZIP.");

let manifest = null;
const manifestEntry = fileEntries.find((e) => e.entryName === "manifest.json");
if (manifestEntry) {
  try {
    manifest = JSON.parse(manifestEntry.getData().toString("utf-8"));
  } catch {
    fail("manifest.json di dalam ZIP tidak valid.");
  }
  if (manifest.format !== "pbb-full-backup" || manifest.version > 2 || !Array.isArray(manifest.files)) {
    fail("Format backup tidak dikenal atau dari versi aplikasi lebih baru.");
  }
  const listed = new Set(manifest.files.map((f) => f.path));
  for (const entry of fileEntries) {
    if (entry.entryName !== "manifest.json" && !listed.has(entry.entryName)) {
      fail(`File ${entry.entryName} tidak tercatat di manifest backup.`);
    }
  }
  for (const file of manifest.files) {
    if (!seen.has(file.path)) fail(`File ${file.path} tercatat di manifest tetapi tidak ada di ZIP.`);
  }
}
const manifestByPath = new Map((manifest?.files ?? []).map((f) => [f.path, f]));
const sectionsToRestore = SECTIONS.filter((s) =>
  manifest
    ? manifest.sections?.[s.zipPrefix]?.present === true
    : fileEntries.some((e) => e.entryName.startsWith(`${s.zipPrefix}/`))
);

// Ekstrak ke staging + checksum.
ensureDir(stagingDir);
for (const entry of fileEntries) {
  if (entry.entryName === "manifest.json" || entry.entryName === "env.template") continue;
  const data = entry.getData();
  const expected = manifestByPath.get(entry.entryName);
  if (expected && (expected.size !== data.length || expected.sha256 !== sha256(data))) {
    fs.rmSync(stagingDir, { recursive: true, force: true });
    fail(`Checksum ${entry.entryName} tidak cocok — file backup rusak atau diubah.`);
  }
  const target = path.resolve(stagingDir, entry.entryName);
  if (!target.startsWith(path.resolve(stagingDir) + path.sep)) fail(`Path tidak aman: ${entry.entryName}`);
  ensureDir(path.dirname(target));
  fs.writeFileSync(target, data);
}
for (const section of sectionsToRestore) ensureDir(path.join(stagingDir, section.zipPrefix));

// Validasi database staging; buat tabel ledger + sinkron offline bila backup versi lama.
const stagedDb = path.join(stagingDir, "dev.db");
try {
  const db = new Database(stagedDb);
  try {
    if (db.pragma("integrity_check", { simple: true }) !== "ok") throw new Error("integrity_check gagal");
    const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((r) => r.name));
    const missing = CORE_TABLES.filter((t) => !tables.has(t));
    if (missing.length) throw new Error(`bukan database PBB (tabel hilang: ${missing.join(", ")})`);
    if (!tables.has("PaymentLedger")) {
      db.exec(`CREATE TABLE IF NOT EXISTS "PaymentLedger" ("id" TEXT NOT NULL PRIMARY KEY, "taxDataId" INTEGER, "nop" TEXT NOT NULL, "tahun" INTEGER NOT NULL, "namaWp" TEXT, "fromStatus" TEXT, "toStatus" TEXT NOT NULL, "amountBefore" REAL NOT NULL DEFAULT 0, "amountAfter" REAL NOT NULL DEFAULT 0, "sisaBefore" REAL NOT NULL DEFAULT 0, "sisaAfter" REAL NOT NULL DEFAULT 0, "tanggalBayar" DATETIME, "tempatBayar" TEXT, "source" TEXT NOT NULL, "actorId" TEXT, "actorName" TEXT, "note" TEXT, "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "PaymentLedger_taxDataId_fkey" FOREIGN KEY ("taxDataId") REFERENCES "TaxData" ("id") ON DELETE SET NULL ON UPDATE CASCADE, CONSTRAINT "PaymentLedger_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE);
CREATE INDEX IF NOT EXISTS "PaymentLedger_taxDataId_createdAt_idx" ON "PaymentLedger"("taxDataId", "createdAt");
CREATE INDEX IF NOT EXISTS "PaymentLedger_nop_tahun_createdAt_idx" ON "PaymentLedger"("nop", "tahun", "createdAt");
CREATE INDEX IF NOT EXISTS "PaymentLedger_createdAt_idx" ON "PaymentLedger"("createdAt");
CREATE INDEX IF NOT EXISTS "PaymentLedger_actorId_createdAt_idx" ON "PaymentLedger"("actorId", "createdAt");
CREATE INDEX IF NOT EXISTS "PaymentLedger_source_createdAt_idx" ON "PaymentLedger"("source", "createdAt");`);
    }
    if (!tables.has("MobileSyncOperation")) {
      db.exec(`CREATE TABLE IF NOT EXISTS "MobileSyncOperation" ("id" TEXT NOT NULL PRIMARY KEY, "clientOpId" TEXT NOT NULL, "userId" TEXT NOT NULL, "taxId" INTEGER NOT NULL, "status" TEXT NOT NULL, "outcome" TEXT NOT NULL, "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "MobileSyncOperation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE, CONSTRAINT "MobileSyncOperation_taxId_fkey" FOREIGN KEY ("taxId") REFERENCES "TaxData" ("id") ON DELETE CASCADE ON UPDATE CASCADE);
CREATE UNIQUE INDEX IF NOT EXISTS "MobileSyncOperation_clientOpId_key" ON "MobileSyncOperation"("clientOpId");
CREATE INDEX IF NOT EXISTS "MobileSyncOperation_taxId_createdAt_idx" ON "MobileSyncOperation"("taxId", "createdAt");
CREATE INDEX IF NOT EXISTS "MobileSyncOperation_userId_createdAt_idx" ON "MobileSyncOperation"("userId", "createdAt");`);
    }
    db.pragma("wal_checkpoint(TRUNCATE)");
  } finally {
    db.close();
  }
} catch (error) {
  fs.rmSync(stagingDir, { recursive: true, force: true });
  fail(`Database di dalam ZIP tidak valid: ${error.message}`);
}
for (const s of ["-wal", "-shm", "-journal"]) fs.rmSync(stagedDb + s, { force: true });

// Backup pengaman keadaan sekarang (aplikasi harus berhenti).
ensureDir(backupDir);
let preRestorePath = null;
if (fs.existsSync(dbPath)) {
  preRestorePath = path.join(backupDir, `pre-restore-${suffix}.zip`);
  const pre = new AdmZip();
  pre.addFile("dev.db", fs.readFileSync(dbPath));
  for (const section of SECTIONS) {
    if (fs.existsSync(section.target)) pre.addLocalFolder(section.target, section.zipPrefix);
  }
  pre.writeZip(preRestorePath);
  console.log(`Backup pengaman dibuat: ${preRestorePath}`);
}

// Swap dengan rollback.
const swaps = [];
function moveAside(target) {
  if (!fs.existsSync(target)) return null;
  const rollbackPath = `${target}.rollback-${suffix}`;
  fs.renameSync(target, rollbackPath);
  return rollbackPath;
}
try {
  for (const section of sectionsToRestore) {
    const rollbackPath = moveAside(section.target);
    swaps.push({ target: section.target, rollbackPath });
    ensureDir(path.dirname(section.target));
    const tmpTarget = `${section.target}.tmp-${suffix}`;
    fs.cpSync(path.join(stagingDir, section.zipPrefix), tmpTarget, { recursive: true });
    fs.renameSync(tmpTarget, section.target);
  }
  const dbRollback = moveAside(dbPath);
  swaps.push({ target: dbPath, rollbackPath: dbRollback });
  for (const s of ["-wal", "-shm", "-journal"]) {
    swaps.push({ target: dbPath + s, rollbackPath: moveAside(dbPath + s) });
  }
  ensureDir(path.dirname(dbPath));
  const tmpDb = `${dbPath}.tmp-${suffix}`;
  fs.copyFileSync(stagedDb, tmpDb);
  fs.renameSync(tmpDb, dbPath);

  const check = new Database(dbPath, { readonly: true });
  const ok = check.pragma("integrity_check", { simple: true }) === "ok";
  check.close();
  if (!ok) throw new Error("Verifikasi database hasil restore gagal.");

  for (const swap of swaps) {
    if (swap.rollbackPath) fs.rmSync(swap.rollbackPath, { recursive: true, force: true });
  }
  console.log(`Restore selesai: database${sectionsToRestore.length ? ", " + sectionsToRestore.map((s) => s.zipPrefix).join(", ") : ""}.`);
  console.log("Jalankan kembali aplikasi; secret .env tidak berubah (env.template hanya contoh).");
} catch (error) {
  console.error("Restore gagal, rollback...", error);
  for (const swap of [...swaps].reverse()) {
    try {
      fs.rmSync(swap.target, { recursive: true, force: true });
      if (swap.rollbackPath && fs.existsSync(swap.rollbackPath)) fs.renameSync(swap.rollbackPath, swap.target);
    } catch (rollbackError) {
      console.error(`Rollback ${swap.target} gagal, salinan lama di ${swap.rollbackPath}:`, rollbackError);
    }
  }
  fail(error instanceof Error ? error.message : "Gagal memulihkan database.");
} finally {
  fs.rmSync(stagingDir, { recursive: true, force: true });
}
