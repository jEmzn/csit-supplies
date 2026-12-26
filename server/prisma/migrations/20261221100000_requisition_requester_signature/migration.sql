CREATE TABLE "RequisitionRequesterSignature" (
    "requisitionId" INTEGER NOT NULL PRIMARY KEY,
    "image" BLOB NOT NULL,
    CONSTRAINT "RequisitionRequesterSignature_requisitionId_fkey" FOREIGN KEY ("requisitionId") REFERENCES "Requisition" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
