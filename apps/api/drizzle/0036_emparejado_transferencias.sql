ALTER TABLE "users" ADD COLUMN "transfer_match_mode" text DEFAULT 'suggest' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "transfer_match_days" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "transfer_match_description" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "transfer_match_keywords" jsonb DEFAULT '["transferencia","envio de dinero","transf recibida","debin"]'::jsonb NOT NULL;