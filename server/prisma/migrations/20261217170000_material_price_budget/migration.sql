-- AlterTable
ALTER TABLE "Material" ADD COLUMN "unitPrice" REAL NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "Budget" (
    "fiscalYear" INTEGER NOT NULL PRIMARY KEY,
    "amount" REAL NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    "updatedById" INTEGER NOT NULL,
    CONSTRAINT "Budget_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
