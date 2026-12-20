import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import AdmZip from "adm-zip";
import Database from "better-sqlite3";
import { buildFullBackupZip, buildEnvTemplate, type BackupPaths } from "../full-backup";
import { restoreDatabaseFromZip } from "../restore";

function makeDb(dbPath: string, marker: string) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new Database(dbPath);
  db.exec(`
    CREATE TABLE "User" ("id" TEXT PRIMARY KEY, "username" TEXT, "password" TEXT);
    CREATE TABLE "TaxData" ("id" INTEGER PRIMARY KEY, "nop" TEXT, "tahun" INTEGER,
      "paymentStatus" TEXT, "pembayaran" REAL, "namaWp" TEXT);
    CREATE TABLE "VillageConfig" ("id" INTEGER PRIMARY KEY, "namaDesa" TEXT);
    CREATE TABLE "AuditLog" ("id" TEXT PRIMARY KEY, "action" TEXT);
    INSERT INTO "VillageConfig" VALUES (1, '${marker}');
  `);
  db.close();
}

function readMarker(dbPath: string): string {
  const db = new Database(dbPath, { readonly: true });
  const row = db.prepare('SELECT "namaDesa" AS v FROM "VillageConfig" WHERE id=1').get() as {
    v: string;
  };
  db.close();
  return row.v;
}

describe("full backup + restore", () => {
  let root: string;
  let paths: BackupPaths;
  let sourceDb: string;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "pbb-backup-test-"));
    paths = {
      cwd: root,
      dbPath: path.join(root, "dev.db"),
      uploadsPath: path.join(root, "public", "uploads"),
      archivePath: path.join(root, "storage", "arsip-pbb"),
      mapsPath: path.join(root, "public", "maps"),
      storageMapsPath: path.join(root, "storage", "maps"),
      backupDir: path.join(root, "backups"),
      tmpDir: path.join(root, "tmp"),
    };
    sourceDb = path.join(root, "source.db");
    fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({ version: "10.5.5" }));
    fs.writeFileSync(
      path.join(root, ".env.example"),
      'DATABASE_URL="file:./dev.db"\nNEXTAUTH_SECRET="rahasia-asli"\nADMIN_PASSWORD="rahasia"\n'
    );
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  function writeFile(file: string, content: string) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }

  /** Keadaan "sumber backup": DB baru + semua folder terisi. */
  async function buildSourceBackup(): Promise<Buffer> {
    makeDb(sourceDb, "DESA-BARU");
    writeFile(path.join(paths.uploadsPath, "logos", "logo.png"), "logo-baru");
    writeFile(path.join(paths.archivePath, "2026", "sppt.pdf"), "pdf-baru");
    writeFile(path.join(paths.mapsPath, "village.json"), '{"baru":true}');
    writeFile(path.join(paths.storageMapsPath, "wp.json"), '{"wp":"baru"}');
    const { buffer, manifest } = await buildFullBackupZip({
      paths,
      snapshotDbPath: sourceDb,
    });
    expect(manifest.format).toBe("pbb-full-backup");
    expect(manifest.sections["arsip-pbb"].present).toBe(true);
    expect(manifest.sections["storage-maps"].fileCount).toBe(1);
    const zip = new AdmZip(buffer);
    const names = zip.getEntries().map((e) => e.entryName);
    expect(names).toContain("manifest.json");
    expect(names).toContain("dev.db");
    expect(names).toContain("uploads/logos/logo.png");
    expect(names).toContain("arsip-pbb/2026/sppt.pdf");
    expect(names).toContain("maps/village.json");
    expect(names).toContain("storage-maps/wp.json");
    const envTemplate = zip.getEntry("env.template")?.getData().toString("utf-8") ?? "";
    expect(envTemplate).not.toContain("rahasia-asli");
    expect(envTemplate).toContain("NEXTAUTH_SECRET=");
    return buffer;
  }

  /** Keadaan aktif sebelum restore: data lama + file ekstra. */
  function seedCurrentState() {
    // Sumber backup memakai folder yang sama; bersihkan dulu agar
    // keadaan "lama" benar-benar hanya berisi file lama.
    for (const dir of [
      paths.uploadsPath,
      paths.archivePath,
      paths.mapsPath,
      paths.storageMapsPath,
    ]) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    makeDb(paths.dbPath, "DESA-LAMA");
    writeFile(path.join(paths.uploadsPath, "logos", "logo.png"), "logo-lama");
    writeFile(path.join(paths.uploadsPath, "ekstra.txt"), "harus-hilang");
    writeFile(path.join(paths.archivePath, "2025", "lama.pdf"), "pdf-lama");
    writeFile(path.join(paths.mapsPath, "village.json"), '{"lama":true}');
    writeFile(path.join(paths.storageMapsPath, "wp.json"), '{"wp":"lama"}');
  }

  const restoreOpts = () => ({
    paths,
    disconnect: async () => {},
    createPreRestoreBackup: async (dest: string, p: BackupPaths) => {
      const { buffer } = await buildFullBackupZip({ paths: p, snapshotDbPath: p.dbPath });
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, buffer);
    },
  });

  it("restores db+uploads+arsip+maps, drops stale files, keeps pre-restore backup", async () => {
    const buffer = await buildSourceBackup();
    seedCurrentState();

    const result = await restoreDatabaseFromZip(buffer, restoreOpts());
    expect(result.success).toBe(true);
    expect(result.restoredSections).toContain("arsip digital");
    expect(readMarker(paths.dbPath)).toBe("DESA-BARU");
    expect(fs.readFileSync(path.join(paths.uploadsPath, "logos", "logo.png"), "utf-8")).toBe(
      "logo-baru"
    );
    expect(fs.existsSync(path.join(paths.uploadsPath, "ekstra.txt"))).toBe(false);
    expect(fs.existsSync(path.join(paths.archivePath, "2026", "sppt.pdf"))).toBe(true);
    expect(fs.existsSync(path.join(paths.archivePath, "2025", "lama.pdf"))).toBe(false);
    expect(fs.readFileSync(path.join(paths.storageMapsPath, "wp.json"), "utf-8")).toContain("baru");

    // Backup pengaman berisi keadaan lama.
    expect(result.preRestoreBackup).toBeTruthy();
    const preZip = new AdmZip(path.join(paths.backupDir, result.preRestoreBackup as string));
    expect(preZip.getEntry("uploads/ekstra.txt")?.getData().toString("utf-8")).toBe("harus-hilang");

    // DB sumber belum punya tabel ledger -> dibuat saat restore.
    const db = new Database(paths.dbPath, { readonly: true });
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='PaymentLedger'")
      .all();
    db.close();
    expect(tables).toHaveLength(1);
  });

  it("rejects tampered file (checksum mismatch) without touching current data", async () => {
    const buffer = await buildSourceBackup();
    const zip = new AdmZip(buffer);
    zip.updateFile("uploads/logos/logo.png", Buffer.from("logo-diubah"));
    seedCurrentState();

    const result = await restoreDatabaseFromZip(zip.toBuffer(), restoreOpts());
    expect(result.success).toBe(false);
    expect(result.message).toContain("Checksum");
    expect(readMarker(paths.dbPath)).toBe("DESA-LAMA");
    expect(fs.existsSync(path.join(paths.uploadsPath, "ekstra.txt"))).toBe(true);
  });

  it("rolls back folders and database when swap fails midway", async () => {
    const buffer = await buildSourceBackup();
    seedCurrentState();

    const result = await restoreDatabaseFromZip(buffer, {
      ...restoreOpts(),
      hooks: {
        beforePlace: (section) => {
          if (section === "dev.db") throw new Error("simulasi gagal swap");
        },
      },
    });
    expect(result.success).toBe(false);
    expect(result.message).toContain("rollback");
    expect(readMarker(paths.dbPath)).toBe("DESA-LAMA");
    expect(fs.readFileSync(path.join(paths.uploadsPath, "logos", "logo.png"), "utf-8")).toBe(
      "logo-lama"
    );
    expect(fs.existsSync(path.join(paths.archivePath, "2025", "lama.pdf"))).toBe(true);
    expect(fs.existsSync(path.join(paths.archivePath, "2026", "sppt.pdf"))).toBe(false);
  });

  it("still restores legacy v1 zip (dev.db + uploads) and leaves arsip untouched", async () => {
    makeDb(sourceDb, "DESA-V1");
    const zip = new AdmZip();
    zip.addFile("dev.db", fs.readFileSync(sourceDb));
    zip.addFile("uploads/logos/logo.png", Buffer.from("logo-v1"));
    seedCurrentState();

    const result = await restoreDatabaseFromZip(zip.toBuffer(), restoreOpts());
    expect(result.success).toBe(true);
    expect(readMarker(paths.dbPath)).toBe("DESA-V1");
    expect(fs.existsSync(path.join(paths.archivePath, "2025", "lama.pdf"))).toBe(true);
  });

  it("rejects a database that is not a PBB database", async () => {
    const foreignDb = path.join(root, "foreign.db");
    const db = new Database(foreignDb);
    db.exec('CREATE TABLE "Lain" ("id" INTEGER)');
    db.close();
    const zip = new AdmZip();
    zip.addFile("dev.db", fs.readFileSync(foreignDb));
    seedCurrentState();

    const result = await restoreDatabaseFromZip(zip.toBuffer(), restoreOpts());
    expect(result.success).toBe(false);
    expect(result.message).toContain("bukan database PBB");
    expect(readMarker(paths.dbPath)).toBe("DESA-LAMA");
  });
});

describe("buildEnvTemplate", () => {
  it("scrubs secret values but keeps keys and non-secret values", () => {
    const out = buildEnvTemplate(
      'NEXTAUTH_URL="https://desa.example"\nCRON_SECRET="abc123"\nVAPID_PRIVATE_KEY="xyz"\n'
    );
    expect(out).toContain('NEXTAUTH_URL="https://desa.example"');
    expect(out).not.toContain("abc123");
    expect(out).not.toContain("xyz");
    expect(out).toContain("CRON_SECRET=");
  });
});
