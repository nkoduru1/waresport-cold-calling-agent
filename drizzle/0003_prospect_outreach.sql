CREATE TABLE "outreach_touches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"owner_id" uuid,
	"contact_id" uuid,
	"campaign_id" uuid,
	"email_id" uuid,
	"channel" text NOT NULL,
	"status" text NOT NULL,
	"outcome" text,
	"destination" text NOT NULL,
	"score" integer,
	"bucket" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "outreach_touches_email_id_unique" UNIQUE("email_id")
);
--> statement-breakpoint
CREATE TABLE "prospect_orgs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"identity" text NOT NULL,
	"name" text NOT NULL,
	"sport" text,
	"season_start" text,
	"teams" integer,
	"players" integer,
	"tools" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"signal_source" text,
	"timezone" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "prospect_orgs_identity_unique" UNIQUE("identity")
);
--> statement-breakpoint
CREATE TABLE "prospect_suppressions" (
	"key" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "prospect_org_id" uuid;--> statement-breakpoint
ALTER TABLE "outreach_touches" ADD CONSTRAINT "outreach_touches_org_id_prospect_orgs_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."prospect_orgs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outreach_touches" ADD CONSTRAINT "outreach_touches_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outreach_touches" ADD CONSTRAINT "outreach_touches_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outreach_touches" ADD CONSTRAINT "outreach_touches_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outreach_touches" ADD CONSTRAINT "outreach_touches_email_id_emails_id_fk" FOREIGN KEY ("email_id") REFERENCES "public"."emails"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "outreach_touches_active_call" ON "outreach_touches" USING btree ("org_id") WHERE "outreach_touches"."channel" = 'call' AND "outreach_touches"."status" = 'reserved';--> statement-breakpoint
CREATE INDEX "outreach_touches_org_created" ON "outreach_touches" USING btree ("org_id","created_at");--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_prospect_org_id_prospect_orgs_id_fk" FOREIGN KEY ("prospect_org_id") REFERENCES "public"."prospect_orgs"("id") ON DELETE set null ON UPDATE no action;