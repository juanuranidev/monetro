CREATE TABLE "banks" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid,
	"slug" text,
	"name" text NOT NULL,
	"emoji" text NOT NULL,
	"status" text NOT NULL,
	"mail_import" boolean DEFAULT false NOT NULL,
	"fixed_deposit_import" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "bank_id" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "banks_slug_uidx" ON "banks" USING btree ("slug") WHERE "banks"."slug" is not null;--> statement-breakpoint
CREATE INDEX "banks_user_id_idx" ON "banks" USING btree ("user_id");