-- BR-P4: requisitions that exist now were created before the points system, so they keep `false`;
-- the API writes `true` on every requisition it creates from here on.
-- Columns are only added, so the Requisition table is not rebuilt and no row changes.
-- (Enum values are plain TEXT in SQLite: new enums and notification types need no DDL.)
ALTER TABLE "Requisition" ADD COLUMN "pointsEligible" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Requisition" ADD COLUMN "pickupPointsResult" TEXT;

-- ของขวัญ. The CHECKs back up the conditional updates in the API.
CREATE TABLE "Reward" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "pointCost" INTEGER NOT NULL CHECK ("pointCost" > 0),
    "stock" INTEGER NOT NULL CHECK ("stock" >= 0),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

CREATE TABLE "RewardRedemption" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "rewardId" INTEGER NOT NULL,
    "rewardName" TEXT NOT NULL,
    "pointsSpent" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "handedOverAt" DATETIME,
    "handedOverById" INTEGER,
    "cancelledAt" DATETIME,
    "cancelledById" INTEGER,
    CONSTRAINT "RewardRedemption_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "RewardRedemption_rewardId_fkey" FOREIGN KEY ("rewardId") REFERENCES "Reward" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "RewardRedemption_handedOverById_fkey" FOREIGN KEY ("handedOverById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "RewardRedemption_cancelledById_fkey" FOREIGN KEY ("cancelledById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "RewardRedemption_userId_idx" ON "RewardRedemption"("userId");
CREATE INDEX "RewardRedemption_status_idx" ON "RewardRedemption"("status");

-- รายการเดินแต้ม. The unique indexes allow one award per requisition and per review, one paid
-- pickup per user and day, and one charge + one refund per redemption.
CREATE TABLE "PointTransaction" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "pickupDay" TEXT,
    "requisitionId" INTEGER,
    "supplyReviewId" INTEGER,
    "redemptionId" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PointTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PointTransaction_requisitionId_fkey" FOREIGN KEY ("requisitionId") REFERENCES "Requisition" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PointTransaction_supplyReviewId_fkey" FOREIGN KEY ("supplyReviewId") REFERENCES "SupplyReview" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PointTransaction_redemptionId_fkey" FOREIGN KEY ("redemptionId") REFERENCES "RewardRedemption" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PointTransaction_requisitionId_key" ON "PointTransaction"("requisitionId");
CREATE UNIQUE INDEX "PointTransaction_supplyReviewId_key" ON "PointTransaction"("supplyReviewId");
CREATE INDEX "PointTransaction_userId_createdAt_idx" ON "PointTransaction"("userId", "createdAt");
CREATE UNIQUE INDEX "PointTransaction_userId_pickupDay_key" ON "PointTransaction"("userId", "pickupDay");
CREATE UNIQUE INDEX "PointTransaction_redemptionId_type_key" ON "PointTransaction"("redemptionId", "type");

-- BR-P3: a review written before this migration can only be edited from now on, which earns
-- nothing, so it gets its 5 points here.
INSERT INTO "PointTransaction" ("userId", "type", "amount", "supplyReviewId", "createdAt")
SELECT "reviewerId", 'SUPPLY_REVIEW', 5, "id", "createdAt" FROM "SupplyReview";
