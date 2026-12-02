CREATE TABLE "recurring_occurrences" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"recurring_expense_id" uuid NOT NULL,
	"period" text NOT NULL,
	"due_date" text NOT NULL,
	"expected_amount" numeric(20, 4) NOT NULL,
	"currency" text NOT NULL,
	"transaction_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "recurring_expenses" ADD COLUMN "match_hint" text;--> statement-breakpoint
ALTER TABLE "recurring_occurrences" ADD CONSTRAINT "recurring_occurrences_recurring_expense_id_recurring_expenses_id_fk" FOREIGN KEY ("recurring_expense_id") REFERENCES "public"."recurring_expenses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "recurring_occurrences_expense_period_uidx" ON "recurring_occurrences" USING btree ("recurring_expense_id","period");--> statement-breakpoint
CREATE INDEX "recurring_occurrences_user_period_idx" ON "recurring_occurrences" USING btree ("user_id","period");--> statement-breakpoint
CREATE UNIQUE INDEX "recurring_occurrences_transaction_uidx" ON "recurring_occurrences" USING btree ("transaction_id") WHERE "recurring_occurrences"."transaction_id" is not null;