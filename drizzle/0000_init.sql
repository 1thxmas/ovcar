CREATE TYPE "public"."market_status" AS ENUM('draft', 'live');--> statement-breakpoint
CREATE TYPE "public"."origin" AS ENUM('seed', 'synthetic', 'real');--> statement-breakpoint
CREATE TABLE "ad_instances" (
	"ad_id" text PRIMARY KEY NOT NULL,
	"campaign_id" text NOT NULL,
	"adset_id" text NOT NULL,
	"market_code" text NOT NULL,
	"name" text NOT NULL,
	"creative_key" text,
	"parsed" jsonb,
	"parse_status" text NOT NULL,
	"effective_status" text NOT NULL,
	"created_time" timestamp with time zone NOT NULL,
	"origin" "origin" NOT NULL,
	"sim_run_id" text
);
--> statement-breakpoint
CREATE TABLE "ad_name_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ad_id" text NOT NULL,
	"name" text NOT NULL,
	"seen_at" timestamp with time zone NOT NULL,
	"origin" "origin" NOT NULL,
	"sim_run_id" text
);
--> statement-breakpoint
CREATE TABLE "audit_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"market_code" text NOT NULL,
	"scope" text NOT NULL,
	"passed" boolean NOT NULL,
	"results" jsonb NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "audit_runs_id_passed" UNIQUE("id","passed")
);
--> statement-breakpoint
CREATE TABLE "breeds" (
	"code" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"names" jsonb NOT NULL,
	"size" text NOT NULL,
	CONSTRAINT "breeds_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "clicks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"visitor_id" uuid NOT NULL,
	"ts" timestamp with time zone NOT NULL,
	"market_code" text NOT NULL,
	"funnel_slug" text,
	"slot_version_id" uuid,
	"lander_id" uuid,
	"fbclid" text,
	"gclid" text,
	"gbraid" text,
	"wbraid" text,
	"ttclid" text,
	"msclkid" text,
	"utm_source" text,
	"utm_medium" text,
	"utm_campaign" text,
	"utm_content" text,
	"utm_term" text,
	"sub1" text,
	"sub2" text,
	"sub3" text,
	"sub4" text,
	"sub5" text,
	"fbc" text,
	"fbp" text,
	"landing_url" text NOT NULL,
	"referrer_host" text,
	"ua_family" text,
	"capture_at" text NOT NULL,
	"origin" "origin" NOT NULL,
	"sim_run_id" text
);
--> statement-breakpoint
CREATE TABLE "copy_blocks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lander_id" uuid NOT NULL,
	"key" text NOT NULL,
	"text" text NOT NULL,
	"content_hash" text NOT NULL,
	"source" text NOT NULL,
	"prompt_version" text NOT NULL,
	"lint_status" text NOT NULL,
	CONSTRAINT "copy_blocks_lander_key" UNIQUE("lander_id","key")
);
--> statement-breakpoint
CREATE TABLE "customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email_norm" text NOT NULL,
	"paid_orders_count" integer DEFAULT 0 NOT NULL,
	"first_order_at" timestamp with time zone,
	"status" text DEFAULT 'prospect' NOT NULL,
	"origin" "origin" NOT NULL,
	CONSTRAINT "customers_email_norm_unique" UNIQUE("email_norm")
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"ts" timestamp with time zone NOT NULL,
	"type" text NOT NULL,
	"visitor_id" uuid,
	"payload" jsonb NOT NULL,
	"origin" "origin" NOT NULL,
	"sim_run_id" text
);
--> statement-breakpoint
CREATE TABLE "flags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"subject" text NOT NULL,
	"detail" jsonb NOT NULL,
	"raised_at" timestamp with time zone NOT NULL,
	"origin" "origin" NOT NULL,
	"sim_run_id" text
);
--> statement-breakpoint
CREATE TABLE "funnels" (
	"slug" text PRIMARY KEY NOT NULL,
	"market_code" text NOT NULL,
	"product_code" text,
	"job_id" uuid,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_steps" (
	"job_id" uuid NOT NULL,
	"key" text NOT NULL,
	"ord" integer NOT NULL,
	"status" text NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"log" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"output" jsonb,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "job_steps_job_id_key_pk" PRIMARY KEY("job_id","key")
);
--> statement-breakpoint
CREATE TABLE "jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"input" jsonb NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "landers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"market_code" text NOT NULL,
	"product_code" text NOT NULL,
	"type" text NOT NULL,
	"breed_code" text,
	"slug" text NOT NULL,
	"source_lander_id" uuid,
	"job_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "landers_market_slug" UNIQUE("market_code","slug")
);
--> statement-breakpoint
CREATE TABLE "markets" (
	"code" text PRIMARY KEY NOT NULL,
	"status" "market_status" DEFAULT 'draft' NOT NULL,
	"locale" text NOT NULL,
	"currency" text NOT NULL,
	"hosts" text[] NOT NULL,
	"path_prefix" text NOT NULL,
	"vat_rate_bp" integer NOT NULL,
	"shipping_minor" integer NOT NULL,
	"meta_pixel_id" text NOT NULL,
	"meta_dataset_id" text NOT NULL,
	"klaviyo_list_id" text NOT NULL,
	"legal" jsonb NOT NULL,
	"derives_copy_from" text,
	"launch_scope" jsonb NOT NULL,
	"live_audit_run_id" uuid,
	"live_audit_passed" boolean,
	CONSTRAINT "markets_path_prefix_unique" UNIQUE("path_prefix"),
	CONSTRAINT "markets_live_needs_passing_audit" CHECK ("markets"."status" <> 'live' OR ("markets"."live_audit_run_id" IS NOT NULL AND "markets"."live_audit_passed" = true))
);
--> statement-breakpoint
CREATE TABLE "meta" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"market_code" text NOT NULL,
	"currency" text NOT NULL,
	"product_code" text NOT NULL,
	"pack" integer NOT NULL,
	"subtotal_minor" integer NOT NULL,
	"discount_minor" integer DEFAULT 0 NOT NULL,
	"vat_minor" integer NOT NULL,
	"shipping_minor" integer NOT NULL,
	"total_minor" integer NOT NULL,
	"coupon" text,
	"status" text NOT NULL,
	"customer_id" uuid,
	"visitor_id" uuid,
	"attributed_click_id" uuid,
	"attribution_reason" text NOT NULL,
	"attribution_level" text NOT NULL,
	"event_id" uuid NOT NULL,
	"payment_ref" text NOT NULL,
	"idempotency_key" text,
	"created_at" timestamp with time zone NOT NULL,
	"origin" "origin" NOT NULL,
	"sim_run_id" text,
	CONSTRAINT "orders_event_id_unique" UNIQUE("event_id"),
	CONSTRAINT "orders_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "prices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"market_code" text NOT NULL,
	"product_code" text NOT NULL,
	"pack" integer NOT NULL,
	"amount_minor" integer NOT NULL,
	"valid_from" timestamp with time zone NOT NULL,
	"origin" "origin" DEFAULT 'seed' NOT NULL,
	CONSTRAINT "prices_version" UNIQUE("market_code","product_code","pack","valid_from"),
	CONSTRAINT "prices_positive" CHECK ("prices"."amount_minor" > 0)
);
--> statement-breakpoint
CREATE TABLE "products" (
	"code" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"claim_area" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shortlinks" (
	"code" text PRIMARY KEY NOT NULL,
	"target" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "slot_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"stream_id" uuid NOT NULL,
	"slot_no" integer NOT NULL,
	"version" integer NOT NULL,
	"lander_id" uuid,
	"target_path" text,
	"valid_from" timestamp with time zone NOT NULL,
	"valid_to" timestamp with time zone,
	CONSTRAINT "slot_versions_version" UNIQUE("stream_id","slot_no","version"),
	CONSTRAINT "slot_versions_one_target" CHECK (("slot_versions"."lander_id" IS NULL) <> ("slot_versions"."target_path" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "streams" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"funnel_slug" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "streams_funnel_slug_unique" UNIQUE("funnel_slug")
);
--> statement-breakpoint
CREATE TABLE "trap_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trap_no" integer NOT NULL,
	"sim_run_id" text NOT NULL,
	"result" jsonb NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "trap_runs_sim_run_id_unique" UNIQUE("sim_run_id")
);
--> statement-breakpoint
CREATE TABLE "visitors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"origin" "origin" NOT NULL,
	"sim_run_id" text,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "clicks" ADD CONSTRAINT "clicks_visitor_id_visitors_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."visitors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "copy_blocks" ADD CONSTRAINT "copy_blocks_lander_id_landers_id_fk" FOREIGN KEY ("lander_id") REFERENCES "public"."landers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "funnels" ADD CONSTRAINT "funnels_market_code_markets_code_fk" FOREIGN KEY ("market_code") REFERENCES "public"."markets"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "funnels" ADD CONSTRAINT "funnels_product_code_products_code_fk" FOREIGN KEY ("product_code") REFERENCES "public"."products"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_steps" ADD CONSTRAINT "job_steps_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "landers" ADD CONSTRAINT "landers_market_code_markets_code_fk" FOREIGN KEY ("market_code") REFERENCES "public"."markets"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "landers" ADD CONSTRAINT "landers_product_code_products_code_fk" FOREIGN KEY ("product_code") REFERENCES "public"."products"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "landers" ADD CONSTRAINT "landers_breed_code_breeds_code_fk" FOREIGN KEY ("breed_code") REFERENCES "public"."breeds"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "markets" ADD CONSTRAINT "markets_live_audit_fk" FOREIGN KEY ("live_audit_run_id","live_audit_passed") REFERENCES "public"."audit_runs"("id","passed") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prices" ADD CONSTRAINT "prices_market_code_markets_code_fk" FOREIGN KEY ("market_code") REFERENCES "public"."markets"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prices" ADD CONSTRAINT "prices_product_code_products_code_fk" FOREIGN KEY ("product_code") REFERENCES "public"."products"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slot_versions" ADD CONSTRAINT "slot_versions_stream_id_streams_id_fk" FOREIGN KEY ("stream_id") REFERENCES "public"."streams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slot_versions" ADD CONSTRAINT "slot_versions_lander_id_landers_id_fk" FOREIGN KEY ("lander_id") REFERENCES "public"."landers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "streams" ADD CONSTRAINT "streams_funnel_slug_funnels_slug_fk" FOREIGN KEY ("funnel_slug") REFERENCES "public"."funnels"("slug") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "clicks_visitor_ts" ON "clicks" USING btree ("visitor_id","ts");--> statement-breakpoint
CREATE INDEX "clicks_origin_ts" ON "clicks" USING btree ("origin","ts");--> statement-breakpoint
CREATE INDEX "clicks_slot_version" ON "clicks" USING btree ("slot_version_id");--> statement-breakpoint
CREATE INDEX "events_visitor_ts" ON "events" USING btree ("visitor_id","ts");--> statement-breakpoint
CREATE INDEX "events_type_ts" ON "events" USING btree ("type","ts");--> statement-breakpoint
CREATE UNIQUE INDEX "flags_dedup" ON "flags" USING btree ("kind","subject","origin","sim_run_id");--> statement-breakpoint
CREATE INDEX "orders_origin_created" ON "orders" USING btree ("origin","created_at");