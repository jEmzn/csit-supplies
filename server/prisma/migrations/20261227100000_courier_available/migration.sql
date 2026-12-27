-- BR-D10: couriers set whether they take new delivery jobs; everyone starts as "not ready".
ALTER TABLE "User" ADD COLUMN "courierAvailable" BOOLEAN NOT NULL DEFAULT false;
