CREATE TABLE "carts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"market_code" text NOT NULL,
	"product_code" text NOT NULL,
	"pack" integer NOT NULL,
	"email_norm" text,
	"coupon" text,
	"created_at" timestamp with time zone NOT NULL,
	"origin" "origin" NOT NULL,
	"sim_run_id" text
);
--> statement-breakpoint
CREATE TABLE "coupon_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"email_norm" text NOT NULL,
	"customer_status" text NOT NULL,
	"accepted" boolean NOT NULL,
	"reason" text NOT NULL,
	"discount_minor" integer NOT NULL,
	"currency" text NOT NULL,
	"cart_id" uuid,
	"order_id" uuid,
	"attempted_at" timestamp with time zone NOT NULL,
	"origin" "origin" NOT NULL,
	"sim_run_id" text
);
--> statement-breakpoint
CREATE TABLE "coupons" (
	"code" text PRIMARY KEY NOT NULL,
	"rule" text NOT NULL,
	"type" text NOT NULL,
	"value_bp" integer,
	"value_minor" integer,
	"valid_from" timestamp with time zone NOT NULL,
	"valid_to" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "insights_snapshots" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "insights_snapshots_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"level" text NOT NULL,
	"object_id" text NOT NULL,
	"date" text NOT NULL,
	"fetched_at" timestamp with time zone NOT NULL,
	"request" jsonb NOT NULL,
	"payload" jsonb NOT NULL,
	"origin" "origin" NOT NULL,
	"sim_run_id" text
);
--> statement-breakpoint
CREATE TABLE "mock_vendor" (
	"vendor" text NOT NULL,
	"kind" text NOT NULL,
	"key" text NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "mock_vendor_vendor_kind_key_pk" PRIMARY KEY("vendor","kind","key")
);
--> statement-breakpoint
CREATE TABLE "outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"destination" text NOT NULL,
	"kind" text NOT NULL,
	"payload" jsonb NOT NULL,
	"dedup_key" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"response" jsonb,
	"created_at" timestamp with time zone NOT NULL,
	"sent_at" timestamp with time zone,
	"origin" "origin" NOT NULL,
	"sim_run_id" text,
	CONSTRAINT "outbox_dedup_key_unique" UNIQUE("dedup_key")
);
--> statement-breakpoint
CREATE INDEX "coupon_attempts_code_attempted" ON "coupon_attempts" USING btree ("code","attempted_at");--> statement-breakpoint
CREATE INDEX "insights_snapshots_obj_date" ON "insights_snapshots" USING btree ("object_id","date","fetched_at");--> statement-breakpoint
CREATE INDEX "outbox_status_created" ON "outbox" USING btree ("status","created_at");