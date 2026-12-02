CREATE TABLE "recurring_expenses" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"amount" numeric(20, 4) NOT NULL,
	"currency" text NOT NULL,
	"account_id" uuid NOT NULL,
	"category_id" uuid,
	"day_of_month" integer NOT NULL,
	"start_period" text NOT NULL,
	"end_period" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "recurring_expenses_user_id_idx" ON "recurring_expenses" USING btree ("user_id");