CREATE TABLE "sumup_state" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"establishment_id" uuid NOT NULL,
	"merchant_code" text,
	"last_sync_at" timestamp with time zone,
	"last_ok_at" timestamp with time zone,
	"last_error" text,
	"last_count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "sumup_state_establishment_id_unique" UNIQUE("establishment_id")
);
--> statement-breakpoint
CREATE TABLE "sumup_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"establishment_id" uuid NOT NULL,
	"sumup_id" text NOT NULL,
	"transaction_code" text,
	"amount" numeric(14, 4) NOT NULL,
	"refunded_amount" numeric(14, 4) DEFAULT '0' NOT NULL,
	"net_amount" numeric(14, 4) NOT NULL,
	"currency" text DEFAULT 'EUR' NOT NULL,
	"status" text NOT NULL,
	"type" text DEFAULT 'PAYMENT' NOT NULL,
	"payment_type" text,
	"entry_mode" text,
	"card_type" text,
	"summary" text,
	"paid_at" timestamp with time zone NOT NULL,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sumup_transactions_sumup_id_unique" UNIQUE("sumup_id")
);
--> statement-breakpoint
ALTER TABLE "sumup_state" ADD CONSTRAINT "sumup_state_establishment_id_establishments_id_fk" FOREIGN KEY ("establishment_id") REFERENCES "public"."establishments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sumup_transactions" ADD CONSTRAINT "sumup_transactions_establishment_id_establishments_id_fk" FOREIGN KEY ("establishment_id") REFERENCES "public"."establishments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sumup_tx_paid_idx" ON "sumup_transactions" USING btree ("establishment_id","paid_at");