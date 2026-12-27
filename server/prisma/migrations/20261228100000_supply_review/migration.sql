-- BR-R1: the officer and the requester each confirm a pickup; RECEIVED once both have.
-- Only nullable columns are added, so the Requisition table is not rebuilt and no row changes.
-- (Enum values are plain TEXT in SQLite: RECEIVED and the new notification types need no DDL.)
ALTER TABLE "Requisition" ADD COLUMN "officerConfirmedAt" DATETIME;
ALTER TABLE "Requisition" ADD COLUMN "officerConfirmedById" INTEGER REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Requisition" ADD COLUMN "requesterConfirmedAt" DATETIME;
ALTER TABLE "Requisition" ADD COLUMN "receivedAt" DATETIME;

-- รีวิววัสดุ: one review per requester per material.
CREATE TABLE "SupplyReview" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "reviewerId" INTEGER NOT NULL,
    "materialId" INTEGER NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SupplyReview_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "SupplyReview_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "SupplyReview_materialId_idx" ON "SupplyReview"("materialId");
CREATE UNIQUE INDEX "SupplyReview_reviewerId_materialId_key" ON "SupplyReview"("reviewerId", "materialId");
