CREATE TABLE "exchange_rates" (
	"id" uuid PRIMARY KEY NOT NULL,
	"date" date NOT NULL,
	"casa" text NOT NULL,
	"buy" numeric(20, 4) NOT NULL,
	"sell" numeric(20, 4) NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "exchange_rates_date_casa_uidx" ON "exchange_rates" USING btree ("date","casa");--> statement-breakpoint
CREATE INDEX "exchange_rates_casa_date_idx" ON "exchange_rates" USING btree ("casa","date");