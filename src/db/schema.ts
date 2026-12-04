import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const id = () => uuid("id").primaryKey().defaultRandom();

export const originEnum = pgEnum("origin", ["seed", "synthetic", "real"]);
export const marketStatusEnum = pgEnum("market_status", ["draft", "live"]);

// ---------- audit (declared first: markets reference it) ----------

export const auditRuns = pgTable(
  "audit_runs",
  {
    id: id(),
    marketCode: text("market_code").notNull(),
    scope: text("scope").notNull(), // "market" | "lander:<id>" | "job:<id>"
    passed: boolean("passed").notNull(),
    results: jsonb("results").notNull(), // AuditResult[]
    createdAt: ts("created_at").notNull(),
  },
  (t) => [unique("audit_runs_id_passed").on(t.id, t.passed)],
);

// ---------- catalogue ----------

export const markets = pgTable(
  "markets",
  {
    code: text("code").primaryKey(),
    status: marketStatusEnum("status").notNull().default("draft"),
    locale: text("locale").notNull(),
    currency: text("currency").notNull(),
    hosts: text("hosts").array().notNull(),
    pathPrefix: text("path_prefix").notNull().unique(),
    vatRateBp: integer("vat_rate_bp").notNull(),
    shippingMinor: integer("shipping_minor").notNull(),
    metaPixelId: text("meta_pixel_id").notNull(),
    metaDatasetId: text("meta_dataset_id").notNull(),
    klaviyoListId: text("klaviyo_list_id").notNull(),
    legal: jsonb("legal").notNull(),
    derivesCopyFrom: text("derives_copy_from"),
    launchScope: jsonb("launch_scope").notNull(),
    liveAuditRunId: uuid("live_audit_run_id"),
    liveAuditPassed: boolean("live_audit_passed"),
  },
  (t) => [
    // A market is live only through a passing audit run (brief §6, PLAN D5).
    foreignKey({
      name: "markets_live_audit_fk",
      columns: [t.liveAuditRunId, t.liveAuditPassed],
      foreignColumns: [auditRuns.id, auditRuns.passed],
    }),
    check(
      "markets_live_needs_passing_audit",
      sql`${t.status} <> 'live' OR (${t.liveAuditRunId} IS NOT NULL AND ${t.liveAuditPassed} = true)`,
    ),
  ],
);

export const products = pgTable("products", {
  code: text("code").primaryKey(), // JF | RU | SV
  name: text("name").notNull(),
  claimArea: text("claim_area").notNull(),
});

export const prices = pgTable(
  "prices",
  {
    id: id(),
    marketCode: text("market_code").notNull().references(() => markets.code),
    productCode: text("product_code").notNull().references(() => products.code),
    pack: integer("pack").notNull(),
    amountMinor: integer("amount_minor").notNull(),
    validFrom: ts("valid_from").notNull(),
    origin: originEnum("origin").notNull().default("seed"),
  },
  (t) => [
    unique("prices_version").on(t.marketCode, t.productCode, t.pack, t.validFrom),
    check("prices_positive", sql`${t.amountMinor} > 0`),
  ],
);

export const breeds = pgTable("breeds", {
  code: text("code").primaryKey(), // three letters, used in ad names
  slug: text("slug").notNull().unique(),
  names: jsonb("names").notNull(), // locale -> breed name
  size: text("size").notNull(),
});

export const landers = pgTable(
  "landers",
  {
    id: id(),
    marketCode: text("market_code").notNull().references(() => markets.code),
    productCode: text("product_code").notNull().references(() => products.code),
    type: text("type").notNull(), // TSL
    breedCode: text("breed_code").references(() => breeds.code),
    slug: text("slug").notNull(),
    sourceLanderId: uuid("source_lander_id"),
    jobId: uuid("job_id"),
    createdAt: ts("created_at").notNull(),
    updatedAt: ts("updated_at").notNull(),
  },
  (t) => [unique("landers_market_slug").on(t.marketCode, t.slug)],
);

export const copyBlocks = pgTable(
  "copy_blocks",
  {
    id: id(),
    landerId: uuid("lander_id").notNull().references(() => landers.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    text: text("text").notNull(),
    contentHash: text("content_hash").notNull(),
    source: text("source").notNull(), // fixture | live
    promptVersion: text("prompt_version").notNull(),
    lintStatus: text("lint_status").notNull(), // pass | fail
  },
  (t) => [unique("copy_blocks_lander_key").on(t.landerId, t.key)],
);

// ---------- routing ----------

export const funnels = pgTable("funnels", {
  slug: text("slug").primaryKey(),
  marketCode: text("market_code").notNull().references(() => markets.code),
  productCode: text("product_code").references(() => products.code),
  jobId: uuid("job_id"),
  createdAt: ts("created_at").notNull(),
});

export const streams = pgTable("streams", {
  id: id(),
  funnelSlug: text("funnel_slug").notNull().references(() => funnels.slug, { onDelete: "cascade" }).unique(),
  createdAt: ts("created_at").notNull(),
});

// Immutable: a swap inserts a new version and closes the old one (valid_to). Never UPDATE lander_id.
export const slotVersions = pgTable(
  "slot_versions",
  {
    id: id(),
    streamId: uuid("stream_id").notNull().references(() => streams.id, { onDelete: "cascade" }),
    slotNo: integer("slot_no").notNull(),
    version: integer("version").notNull(),
    landerId: uuid("lander_id").references(() => landers.id, { onDelete: "cascade" }),
    targetPath: text("target_path"),
    validFrom: ts("valid_from").notNull(),
    validTo: ts("valid_to"),
  },
  (t) => [
    unique("slot_versions_version").on(t.streamId, t.slotNo, t.version),
    check("slot_versions_one_target", sql`(${t.landerId} IS NULL) <> (${t.targetPath} IS NULL)`),
  ],
);

export const shortlinks = pgTable("shortlinks", {
  code: text("code").primaryKey(),
  target: text("target").notNull(), // path + optional query, e.g. /go/prijava
  createdAt: ts("created_at").notNull(),
});

// ---------- traffic ----------

export const visitors = pgTable("visitors", {
  id: id(),
  origin: originEnum("origin").notNull(),
  simRunId: text("sim_run_id"),
  createdAt: ts("created_at").notNull(),
});

export const clicks = pgTable(
  "clicks",
  {
    id: id(),
    visitorId: uuid("visitor_id").notNull().references(() => visitors.id, { onDelete: "cascade" }),
    ts: ts("ts").notNull(),
    marketCode: text("market_code").notNull(),
    funnelSlug: text("funnel_slug"),
    slotVersionId: uuid("slot_version_id"),
    landerId: uuid("lander_id"),
    fbclid: text("fbclid"),
    gclid: text("gclid"),
    gbraid: text("gbraid"),
    wbraid: text("wbraid"),
    ttclid: text("ttclid"),
    msclkid: text("msclkid"),
    utmSource: text("utm_source"),
    utmMedium: text("utm_medium"),
    utmCampaign: text("utm_campaign"),
    utmContent: text("utm_content"),
    utmTerm: text("utm_term"),
    sub1: text("sub1"),
    sub2: text("sub2"),
    sub3: text("sub3"),
    sub4: text("sub4"),
    sub5: text("sub5"),
    fbc: text("fbc"),
    fbp: text("fbp"),
    landingUrl: text("landing_url").notNull(),
    referrerHost: text("referrer_host"),
    uaFamily: text("ua_family"),
    captureAt: text("capture_at").notNull(), // go | lander
    origin: originEnum("origin").notNull(),
    simRunId: text("sim_run_id"),
  },
  (t) => [
    index("clicks_visitor_ts").on(t.visitorId, t.ts),
    index("clicks_origin_ts").on(t.origin, t.ts),
    index("clicks_slot_version").on(t.slotVersionId),
  ],
);

export const customers = pgTable("customers", {
  id: id(),
  emailNorm: text("email_norm").notNull().unique(),
  paidOrdersCount: integer("paid_orders_count").notNull().default(0),
  firstOrderAt: ts("first_order_at"),
  status: text("status").notNull().default("prospect"), // prospect | first_time | rebuyer
  origin: originEnum("origin").notNull(),
});

export const orders = pgTable(
  "orders",
  {
    id: id(),
    marketCode: text("market_code").notNull(),
    currency: text("currency").notNull(),
    productCode: text("product_code").notNull(),
    pack: integer("pack").notNull(),
    subtotalMinor: integer("subtotal_minor").notNull(),
    discountMinor: integer("discount_minor").notNull().default(0),
    vatMinor: integer("vat_minor").notNull(),
    shippingMinor: integer("shipping_minor").notNull(),
    totalMinor: integer("total_minor").notNull(),
    coupon: text("coupon"),
    status: text("status").notNull(), // paid | refunded
    customerId: uuid("customer_id"),
    visitorId: uuid("visitor_id"),
    attributedClickId: uuid("attributed_click_id"),
    attributionReason: text("attribution_reason").notNull(), // click_token | visitor_cookie | none
    attributionLevel: text("attribution_level").notNull(), // ad | channel | none
    eventId: uuid("event_id").notNull().unique(),
    paymentRef: text("payment_ref").notNull(),
    idempotencyKey: text("idempotency_key").unique(),
    createdAt: ts("created_at").notNull(),
    origin: originEnum("origin").notNull(),
    simRunId: text("sim_run_id"),
  },
  (t) => [index("orders_origin_created").on(t.origin, t.createdAt)],
);

// Append-only event log behind the EventStore interface.
export const events = pgTable(
  "events",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    ts: ts("ts").notNull(),
    type: text("type").notNull(), // hop | click | order | flag | ...
    visitorId: uuid("visitor_id"),
    payload: jsonb("payload").notNull(),
    origin: originEnum("origin").notNull(),
    simRunId: text("sim_run_id"),
  },
  (t) => [index("events_visitor_ts").on(t.visitorId, t.ts), index("events_type_ts").on(t.type, t.ts)],
);

export const flags = pgTable(
  "flags",
  {
    id: id(),
    kind: text("kind").notNull(), // wont_parse | renamed_live_ad | not_spending | google_no_click_id
    subject: text("subject").notNull(),
    detail: jsonb("detail").notNull(),
    raisedAt: ts("raised_at").notNull(),
    origin: originEnum("origin").notNull(),
    simRunId: text("sim_run_id"),
  },
  (t) => [uniqueIndex("flags_dedup").on(t.kind, t.subject, t.origin, t.simRunId)],
);

// ---------- ads (store lens + minimal ingest) ----------

export const adInstances = pgTable("ad_instances", {
  adId: text("ad_id").primaryKey(),
  campaignId: text("campaign_id").notNull(),
  adsetId: text("adset_id").notNull(),
  marketCode: text("market_code").notNull(),
  name: text("name").notNull(),
  creativeKey: text("creative_key"),
  parsed: jsonb("parsed"),
  parseStatus: text("parse_status").notNull(), // ok | wont_parse
  effectiveStatus: text("effective_status").notNull(),
  createdTime: ts("created_time").notNull(),
  origin: originEnum("origin").notNull(),
  simRunId: text("sim_run_id"),
});

export const adNameHistory = pgTable("ad_name_history", {
  id: id(),
  adId: text("ad_id").notNull(),
  name: text("name").notNull(),
  seenAt: ts("seen_at").notNull(),
  origin: originEnum("origin").notNull(),
  simRunId: text("sim_run_id"),
});

// ---------- jobs ----------

export const jobs = pgTable("jobs", {
  id: id(),
  kind: text("kind").notNull(),
  input: jsonb("input").notNull(),
  status: text("status").notNull(), // running | done | failed
  createdAt: ts("created_at").notNull(),
  finishedAt: ts("finished_at"),
});

export const jobSteps = pgTable(
  "job_steps",
  {
    jobId: uuid("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    ord: integer("ord").notNull(),
    status: text("status").notNull(), // pending | done | failed
    attempts: integer("attempts").notNull().default(0),
    log: jsonb("log").notNull().default(sql`'[]'::jsonb`),
    output: jsonb("output"),
    updatedAt: ts("updated_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.jobId, t.key] })],
);

export const trapRuns = pgTable("trap_runs", {
  id: id(),
  trapNo: integer("trap_no").notNull(),
  simRunId: text("sim_run_id").notNull().unique(),
  result: jsonb("result").notNull(),
  createdAt: ts("created_at").notNull(),
});

export const meta = pgTable("meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});
