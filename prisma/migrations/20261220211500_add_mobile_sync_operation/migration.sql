-- Kunci idempotensi sinkron antrean offline petugas Android.
CREATE TABLE "MobileSyncOperation" (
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

CREATE UNIQUE INDEX "MobileSyncOperation_clientOpId_key" ON "MobileSyncOperation"("clientOpId");
CREATE INDEX "MobileSyncOperation_taxId_createdAt_idx" ON "MobileSyncOperation"("taxId", "createdAt");
CREATE INDEX "MobileSyncOperation_userId_createdAt_idx" ON "MobileSyncOperation"("userId", "createdAt");
