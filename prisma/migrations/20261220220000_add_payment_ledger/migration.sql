-- Catatan pembayaran (ledger): riwayat perubahan status bayar per WP.
CREATE TABLE "PaymentLedger" (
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
CREATE INDEX "PaymentLedger_taxDataId_createdAt_idx" ON "PaymentLedger"("taxDataId", "createdAt");
CREATE INDEX "PaymentLedger_nop_tahun_createdAt_idx" ON "PaymentLedger"("nop", "tahun", "createdAt");
CREATE INDEX "PaymentLedger_createdAt_idx" ON "PaymentLedger"("createdAt");
CREATE INDEX "PaymentLedger_actorId_createdAt_idx" ON "PaymentLedger"("actorId", "createdAt");
CREATE INDEX "PaymentLedger_source_createdAt_idx" ON "PaymentLedger"("source", "createdAt");
