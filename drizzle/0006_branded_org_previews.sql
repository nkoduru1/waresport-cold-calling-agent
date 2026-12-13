CREATE TABLE "prospect_preview_views" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"day" text NOT NULL,
	"viewers" text[] NOT NULL,
	"last_viewed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "prospect_previews" (
	"org_id" uuid PRIMARY KEY NOT NULL,
	"token" uuid NOT NULL,
	"published" boolean DEFAULT false NOT NULL,
	"accent" text DEFAULT '#174C42' NOT NULL,
	"logo" text,
	CONSTRAINT "prospect_previews_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "prospect_preview_views" ADD CONSTRAINT "prospect_preview_views_org_id_prospect_orgs_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."prospect_orgs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prospect_previews" ADD CONSTRAINT "prospect_previews_org_id_prospect_orgs_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."prospect_orgs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "prospect_preview_views_org_day" ON "prospect_preview_views" USING btree ("org_id","day");