import { describe, it, expect, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import AdmZip from "adm-zip";
import { streamFullBackupToFile, type BackupPaths } from "../full-backup";

describe("streamFullBackupToFile", () => {
  let root = "";
  afterEach(() => {
    if (root) fs.rmSync(root, { recursive: true, force: true });
  });

  it("menulis ZIP valid streaming dengan manifest checksum cocok", async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "pbb-stream-backup-"));
    const paths: BackupPaths = {
      cwd: root,
      dbPath: path.join(root, "dev.db"),
      uploadsPath: path.join(root, "public", "uploads"),
      archivePath: path.join(root, "storage", "arsip-pbb"),
      mapsPath: path.join(root, "public", "maps"),
      storageMapsPath: path.join(root, "storage", "maps"),
      backupDir: path.join(root, "backups"),
      tmpDir: path.join(root, "tmp"),
    };
    fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({ version: "10.6.12" }));
    fs.mkdirSync(paths.archivePath, { recursive: true });
    const big = crypto.randomBytes(2 * 1024 * 1024);
    fs.writeFileSync(path.join(paths.archivePath, "sppt-besar.pdf"), big);
    const snapshot = path.join(root, "snapshot.db");
    fs.writeFileSync(snapshot, "db-palsu");

    const dest = path.join(paths.backupDir, "backup.zip");
    const manifest = await streamFullBackupToFile(dest, { paths, snapshotDbPath: snapshot });

    const zip = new AdmZip(dest);
    const names = zip.getEntries().map((e) => e.entryName);
    expect(names).toContain("dev.db");
    expect(names).toContain("arsip-pbb/sppt-besar.pdf");
    expect(names).toContain("manifest.json");
    expect(zip.readFile("arsip-pbb/sppt-besar.pdf")?.equals(big)).toBe(true);
    const entry = manifest.files.find((f) => f.path === "arsip-pbb/sppt-besar.pdf");
    expect(entry?.sha256).toBe(crypto.createHash("sha256").update(big).digest("hex"));
    expect(manifest.sections["arsip-pbb"].totalBytes).toBe(big.length);
  });
});
