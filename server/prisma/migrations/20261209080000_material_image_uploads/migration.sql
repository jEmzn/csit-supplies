CREATE TABLE "MaterialImage" (
    "materialId" INTEGER NOT NULL PRIMARY KEY,
    "content" BLOB NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "MaterialImage_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
