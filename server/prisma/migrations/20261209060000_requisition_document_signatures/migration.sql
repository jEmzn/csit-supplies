ALTER TABLE "User" ADD COLUMN "requisitionSignature" BLOB;

CREATE TABLE "RequisitionApprover" (
    "id" INTEGER NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "signatureImage" BLOB NOT NULL
);

CREATE TABLE "RequisitionDocumentSignatures" (
    "requisitionId" INTEGER NOT NULL PRIMARY KEY,
    "approverName" TEXT NOT NULL,
    "approverSignatureImage" BLOB NOT NULL,
    "officerName" TEXT NOT NULL,
    "officerSignatureImage" BLOB NOT NULL,
    CONSTRAINT "RequisitionDocumentSignatures_requisitionId_fkey" FOREIGN KEY ("requisitionId") REFERENCES "Requisition" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
