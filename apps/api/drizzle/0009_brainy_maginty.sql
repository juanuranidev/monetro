CREATE TABLE "fixed_deposits" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"currency" text NOT NULL,
	"label" text,
	"principal" numeric(20, 4) NOT NULL,
	"tna" numeric(10, 4) NOT NULL,
	"start_date" date NOT NULL,
	"maturity_date" date NOT NULL,
	"fingerprint" text NOT NULL,
	"outflow_transaction_id" uuid NOT NULL,
	"inflow_transaction_id" uuid,
	"settled_amount" numeric(20, 4),
	"settled_at" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "fixed_deposits_user_id_idx" ON "fixed_deposits" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "fixed_deposits_user_fingerprint_uidx" ON "fixed_deposits" USING btree ("user_id","fingerprint") WHERE "fixed_deposits"."deleted_at" is null;