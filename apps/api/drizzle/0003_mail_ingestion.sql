CREATE TABLE "imported_emails" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"mailbox_id" uuid NOT NULL,
	"message_id" text NOT NULL,
	"from" text NOT NULL,
	"subject" text NOT NULL,
	"received_at" timestamp with time zone NOT NULL,
	"status" text NOT NULL,
	"detail" text,
	"transaction_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mailboxes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"email" text NOT NULL,
	"password_sealed" text NOT NULL,
	"default_account_id" uuid NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"last_sync_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "import_mode" text DEFAULT 'pending_review' NOT NULL;--> statement-breakpoint
ALTER TABLE "imported_emails" ADD CONSTRAINT "imported_emails_mailbox_id_mailboxes_id_fk" FOREIGN KEY ("mailbox_id") REFERENCES "public"."mailboxes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "imported_emails_user_message_key" ON "imported_emails" USING btree ("user_id","message_id");--> statement-breakpoint
CREATE INDEX "imported_emails_user_created_idx" ON "imported_emails" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "mailboxes_user_email_key" ON "mailboxes" USING btree ("user_id","email") WHERE "mailboxes"."deleted_at" is null;