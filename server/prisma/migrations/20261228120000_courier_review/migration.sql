-- รีวิวผู้จัดส่ง: only a new table; no existing row changes.
-- The reviewer and the courier are the requisition's requester and courier, so they are not copied.
CREATE TABLE "CourierReview" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "requisitionId" INTEGER NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CourierReview_requisitionId_fkey" FOREIGN KEY ("requisitionId") REFERENCES "Requisition" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "CourierReview_requisitionId_key" ON "CourierReview"("requisitionId");
