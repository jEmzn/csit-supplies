-- CreateTable
CREATE TABLE "DeliveryPhoto" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "requisitionId" INTEGER NOT NULL,
    "content" BLOB NOT NULL,
    "mimeType" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DeliveryPhoto_requisitionId_fkey" FOREIGN KEY ("requisitionId") REFERENCES "Requisition" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Requisition" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "number" TEXT NOT NULL,
    "requesterId" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "roomId" INTEGER,
    "otherLocation" TEXT,
    "officialTask" TEXT,
    "purpose" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "requestedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acknowledgedAt" DATETIME,
    "acknowledgedById" INTEGER,
    "preparedAt" DATETIME,
    "preparedById" INTEGER,
    "cancelledAt" DATETIME,
    "fulfillmentMethod" TEXT NOT NULL DEFAULT 'PICKUP',
    "deliveryRoomId" INTEGER,
    "deliveryOtherLocation" TEXT,
    "deliveryDate" TEXT,
    "deliverySlot" TEXT,
    "handoverPreference" TEXT,
    "deliveryNote" TEXT,
    "courierId" INTEGER,
    "assignedAt" DATETIME,
    "outForDeliveryAt" DATETIME,
    "deliveredAt" DATETIME,
    "handoverResult" TEXT,
    "dropSpot" TEXT,
    "deliveryResultNote" TEXT,
    CONSTRAINT "Requisition_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Requisition_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Requisition_acknowledgedById_fkey" FOREIGN KEY ("acknowledgedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Requisition_preparedById_fkey" FOREIGN KEY ("preparedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Requisition_deliveryRoomId_fkey" FOREIGN KEY ("deliveryRoomId") REFERENCES "Room" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Requisition_courierId_fkey" FOREIGN KEY ("courierId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Requisition" ("acknowledgedAt", "acknowledgedById", "cancelledAt", "id", "number", "officialTask", "otherLocation", "preparedAt", "preparedById", "purpose", "requestedAt", "requesterId", "roomId", "status", "type") SELECT "acknowledgedAt", "acknowledgedById", "cancelledAt", "id", "number", "officialTask", "otherLocation", "preparedAt", "preparedById", "purpose", "requestedAt", "requesterId", "roomId", "status", "type" FROM "Requisition";
DROP TABLE "Requisition";
ALTER TABLE "new_Requisition" RENAME TO "Requisition";
CREATE UNIQUE INDEX "Requisition_number_key" ON "Requisition"("number");
CREATE INDEX "Requisition_requesterId_idx" ON "Requisition"("requesterId");
CREATE INDEX "Requisition_status_idx" ON "Requisition"("status");
CREATE INDEX "Requisition_courierId_idx" ON "Requisition"("courierId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "DeliveryPhoto_requisitionId_idx" ON "DeliveryPhoto"("requisitionId");
