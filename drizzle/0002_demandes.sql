CREATE TABLE "opportunities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"title" text NOT NULL,
	"kind" text DEFAULT 'evenement' NOT NULL,
	"organizer" text,
	"city" text,
	"province" text,
	"starts_on" date,
	"ends_on" date,
	"deadline" date,
	"details" text,
	"conditions" text,
	"contact" text,
	"source_url" text,
	"source_name" text,
	"status" text DEFAULT 'nouvelle' NOT NULL,
	"notes" text,
	"origin" text DEFAULT 'recherche' NOT NULL,
	"found_at" timestamp with time zone DEFAULT now() NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "opportunity_source_uq" ON "opportunities" USING btree ("company_id","source_url","title");--> statement-breakpoint
CREATE INDEX "opportunity_status_idx" ON "opportunities" USING btree ("company_id","status");