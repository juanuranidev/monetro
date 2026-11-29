ALTER TABLE "imported_emails" ADD COLUMN "excerpt" text;--> statement-breakpoint
CREATE INDEX "imported_emails_transaction_idx" ON "imported_emails" USING btree ("transaction_id");