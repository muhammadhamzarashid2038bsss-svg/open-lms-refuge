-- A correction is a new attendance row. These columns remember which row it
-- corrects, and the order the server accepted rows. Both are written only
-- when a row is inserted.
--
-- Existing rows stay NULL. The append-only trigger rejects UPDATE, so this
-- migration does not backfill them and does not delete them. A nullable
-- column with no default does not rewrite those rows. The receipt default is
-- attached afterwards, so only a later insert receives a number.
--
-- correctsRecordId is not a foreign key. A foreign key would have to change
-- or block rows when a demo reset deletes attendance, and the append-only
-- trigger rejects that change.

CREATE SEQUENCE "attendance_records_receipt_order_seq" AS BIGINT;

ALTER TABLE "attendance_records" ADD COLUMN "correctsRecordId" UUID;
ALTER TABLE "attendance_records" ADD COLUMN "receiptOrder" BIGINT;

ALTER TABLE "attendance_records" ALTER COLUMN "receiptOrder" SET DEFAULT nextval('attendance_records_receipt_order_seq'::regclass);
ALTER SEQUENCE "attendance_records_receipt_order_seq" OWNED BY "attendance_records"."receiptOrder";

CREATE INDEX "attendance_records_correctsRecordId_idx" ON "attendance_records"("correctsRecordId");
