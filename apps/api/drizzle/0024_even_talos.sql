CREATE TABLE "mercadopago_connections" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"mp_user_id" text NOT NULL,
	"token_sealed" text NOT NULL,
	"pending_balance" text,
	"enabled" boolean DEFAULT true NOT NULL,
	"last_sync_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "mercadopago_payments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"payment_id" text NOT NULL,
	"status" text NOT NULL,
	"detail" text,
	"transaction_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "mercadopago_connections_user_key" ON "mercadopago_connections" USING btree ("user_id") WHERE "mercadopago_connections"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "mercadopago_payments_user_payment_key" ON "mercadopago_payments" USING btree ("user_id","payment_id");