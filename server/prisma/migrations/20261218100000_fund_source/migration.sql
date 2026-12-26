-- Requisition.fundSource is added in 20261226110000: later delivery migrations rebuild "Requisition"
-- and would drop the column if it were added here.

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Budget" (
    "fiscalYear" INTEGER NOT NULL,
    "fundSource" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    "updatedById" INTEGER NOT NULL,

    PRIMARY KEY ("fiscalYear", "fundSource"),
    CONSTRAINT "Budget_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
-- งบเดิม (ก่อนแยกแหล่งเงิน) ถือเป็นงบประมาณแผ่นดิน
INSERT INTO "new_Budget" ("amount", "fiscalYear", "fundSource", "updatedAt", "updatedById") SELECT "amount", "fiscalYear", 'STATE_BUDGET', "updatedAt", "updatedById" FROM "Budget";
DROP TABLE "Budget";
ALTER TABLE "new_Budget" RENAME TO "Budget";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
