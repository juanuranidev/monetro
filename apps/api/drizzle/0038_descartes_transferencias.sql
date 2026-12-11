CREATE TABLE "transfer_match_dismissals" (
	"user_id" uuid NOT NULL,
	"income_id" uuid NOT NULL,
	"expense_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transfer_match_dismissals_income_id_expense_id_pk" PRIMARY KEY("income_id","expense_id")
);
