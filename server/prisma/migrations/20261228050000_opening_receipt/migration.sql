ALTER TABLE "OpeningStock" ADD COLUMN "stockReceiptId" INTEGER REFERENCES "StockReceipt"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE UNIQUE INDEX "OpeningStock_stockReceiptId_key" ON "OpeningStock"("stockReceiptId");
