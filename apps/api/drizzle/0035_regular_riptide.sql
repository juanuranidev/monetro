ALTER TABLE "recurring_expenses" ADD COLUMN "credit_card_id" uuid;--> statement-breakpoint
ALTER TABLE "recurring_expenses" ADD COLUMN "interval_months" integer DEFAULT 1 NOT NULL;