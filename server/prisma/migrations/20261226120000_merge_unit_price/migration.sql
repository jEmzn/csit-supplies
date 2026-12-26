-- One price per material: keep "unitPriceSatang" (integer satang, NULL = not set) and drop the REAL baht column.
UPDATE "Material"
SET "unitPriceSatang" = CAST(ROUND("unitPrice" * 100) AS INTEGER)
WHERE "unitPriceSatang" IS NULL AND "unitPrice" > 0;

ALTER TABLE "Material" DROP COLUMN "unitPrice";
