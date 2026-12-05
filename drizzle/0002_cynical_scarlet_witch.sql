ALTER TABLE "landers" ADD COLUMN "origin" "origin" DEFAULT 'seed' NOT NULL;--> statement-breakpoint
UPDATE "landers" SET "origin" = 'synthetic' WHERE "slug" LIKE 't9-%';
