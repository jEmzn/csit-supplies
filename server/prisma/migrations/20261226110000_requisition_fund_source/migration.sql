-- After the last rebuild of "Requisition" (20261222120000), so every database ends up with the column.
ALTER TABLE "Requisition" ADD COLUMN "fundSource" TEXT;
