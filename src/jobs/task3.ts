import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { auditRuns, clicks, copyBlocks, funnels, jobs, landers, markets, orders, prices, products, slotVersions, streams } from "@/db/schema";
import { recordMarketAudit } from "@/audit/golive";
import { auditLander } from "@/audit/lander";
import { parseAdName } from "@/domain/adname";
import { env } from "@/env";
import { landerAdName } from "@/landers/adnames";
import { breedFunnelSlug, readBreeds } from "@/landers/copy";
import { fixtureTranslationProvider, readGlossary, translateLanders, TRANSLATE_VERSION, type TranslationProvider } from "@/landers/translate";
import { loadMarketConfigs, translatesFrom, type MarketConfig } from "@/markets/config";
import { hash } from "@/seed/world";
import { adDestination, lintDestination } from "@/tracking/urls";
import type { JobDef, StepDef } from "./runner";

/** Task 3 (brief §8): open a translated market from its config file. Nothing here names a market. */
export const TASK3_KIND = "task3";
/** Fixed step count; each audit step takes ceil(landers / AUDIT_STEPS) landers, inside the 8 s budget. */
export const AUDIT_STEPS = 6;

export const Task3Input = z.object({ marketCode: z.string().regex(/^[A-Z]{2}$/) });
export type Task3Input = z.infer<typeof Task3Input>;

/** The market Task 3 opens: the first config that is translated and not seeded live. */
export function task3Target(cfgs = loadMarketConfigs()): MarketConfig | null {
  return cfgs.find((c) => !c.seededLive && translatesFrom(c) !== null) ?? null;
}

/** A translated market's config and the config of the market it translates from. */
export function task3Configs(marketCode: string, cfgs = loadMarketConfigs()) {
  const target = cfgs.find((c) => c.code === marketCode);
  if (!target) throw new Error(`no config/markets file for ${marketCode}`);
  const from = translatesFrom(target);
  const source = cfgs.find((c) => c.code === from);
  if (!from || !source) throw new Error(`${marketCode} does not translate from a configured market`);
  return { target, source };
}

const DraftOut = z.object({
  marketCode: z.string(),
  locale: z.string(),
  pathPrefix: z.string(),
  sourceCode: z.string(),
  sourceLocale: z.string(),
  products: z.array(z.string()),
  types: z.array(z.string()),
});
const TranslateOut = z.object({
  landers: z.array(
    z.object({
      sourceLanderId: z.string(),
      slug: z.string(),
      productCode: z.string(),
      type: z.string(),
      breedCode: z.string().nullable(),
      blocks: z.record(z.string(), z.string()),
    }),
  ),
});
const LandersOut = z.object({
  landers: z.array(z.object({ landerId: z.string(), slug: z.string(), productCode: z.string(), type: z.string(), breedCode: z.string().nullable(), funnel: z.string() })),
});
const TrackingOut = z.object({ rows: z.array(z.object({ landerId: z.string(), destination: z.string(), adName: z.string() })) });
const CheckOut = z.object({ id: z.string(), ok: z.boolean(), detail: z.string() });
const AuditOut = z.object({ audited: z.array(z.object({ landerId: z.string(), slug: z.string(), passed: z.boolean(), checks: z.array(CheckOut) })) });

export interface Task3GridRow {
  breed: string | null;
  name: string;
  url: string;
  destination: string;
  adName: string;
  audited: boolean;
}

const prior = <T>(schema: z.ZodType<T>, p: Record<string, unknown>, key: string): T => schema.parse(p[key]);

const auditEnv = () => {
  const e = env();
  return { secret: e.APP_SECRET, shopOrigin: e.SHOP_ORIGIN, checkoutOrigin: e.CHECKOUT_ORIGIN ?? e.SHOP_ORIGIN };
};

/** Funnel of a translated lander: the breed funnel shape, or {prefix}-{product} for a generic lander. */
const funnelSlug = (pathPrefix: string, productCode: string, breedSlug: string | null) =>
  breedSlug ? breedFunnelSlug(pathPrefix, productCode, breedSlug) : `${pathPrefix.replace(/^\//, "")}-${productCode.toLowerCase()}`;

export function task3Job(provider: TranslationProvider = fixtureTranslationProvider): JobDef<Task3Input> {
  const steps = (): StepDef<Task3Input>[] => [
    {
      key: "draft_market",
      title: "Draft the market from its config file",
      async run({ db, clock, input, log }) {
        const { target: t, source: s } = task3Configs(input.marketCode);
        const [src] = await db.select({ status: markets.status }).from(markets).where(eq(markets.code, s.code));
        if (src?.status !== "live") throw new Error(`source market ${s.code} is not live`);
        const known = new Set((await db.select({ code: products.code }).from(products)).map((p) => p.code));
        const problems = [
          ...t.launchScope.products.filter((p) => !known.has(p)).map((p) => `unknown product ${p}`),
          ...t.launchScope.products.filter((p) => !t.prices[p] || Object.keys(t.prices[p] ?? {}).length === 0).map((p) => `no ${t.currency} prices for ${p}`),
        ];
        if (problems.length) throw new Error(problems.join("; "));
        const now = clock.now();
        const added = await db.transaction(async (tx) => {
          await tx
            .insert(markets)
            .values({
              code: t.code,
              status: "draft",
              locale: t.locale,
              currency: t.currency,
              hosts: t.hosts,
              pathPrefix: t.pathPrefix,
              vatRateBp: t.vatRateBp,
              shippingMinor: t.shippingMinor,
              metaPixelId: t.metaPixelId,
              metaDatasetId: t.metaDatasetId,
              klaviyoListId: t.klaviyoListId,
              legal: t.legal,
              derivesCopyFrom: s.code,
              launchScope: t.launchScope,
            })
            .onConflictDoNothing({ target: markets.code });
          const have = new Set((await tx.select({ p: prices.productCode, k: prices.pack }).from(prices).where(eq(prices.marketCode, t.code))).map((r) => `${r.p}:${r.k}`));
          const rows = Object.entries(t.prices).flatMap(([product, packs]) =>
            Object.entries(packs)
              .filter(([pack]) => !have.has(`${product}:${pack}`))
              .map(([pack, minor]) => ({ marketCode: t.code, productCode: product, pack: Number(pack), amountMinor: minor, validFrom: now })),
          );
          if (rows.length) await tx.insert(prices).values(rows);
          return rows.length;
        });
        const [m] = await db.select({ status: markets.status }).from(markets).where(eq(markets.code, t.code));
        log(`${t.code} (${t.locale}, ${t.currency}) is ${m?.status}: pixel ${t.metaPixelId}, dataset ${t.metaDatasetId}, list ${t.klaviyoListId}, ${added} price(s) added`);
        log(`launch scope ${t.launchScope.products.join(", ")} × ${t.launchScope.landerTypes.join(", ")}, translated from ${s.code} (${s.locale})`);
        return {
          marketCode: t.code,
          locale: t.locale,
          pathPrefix: t.pathPrefix,
          sourceCode: s.code,
          sourceLocale: s.locale,
          products: t.launchScope.products,
          types: t.launchScope.landerTypes,
        };
      },
    },
    {
      key: "translate",
      title: "Translate the live source landers in scope (glossary, placeholders, residue, claims)",
      async run({ db, prior: p, log }) {
        const d = prior(DraftOut, p, "draft_market");
        const src = await db
          .select()
          .from(landers)
          .where(and(eq(landers.marketCode, d.sourceCode), eq(landers.origin, "seed"), inArray(landers.productCode, d.products), inArray(landers.type, d.types)))
          .orderBy(asc(landers.slug));
        if (src.length === 0) throw new Error(`no ${d.sourceCode} landers in scope`);
        const blocks = await db.select().from(copyBlocks).where(inArray(copyBlocks.landerId, src.map((l) => l.id)));
        const glossary = readGlossary(d.sourceLocale, d.locale);
        const reqs = src.map((l) => ({
          sourceLocale: d.sourceLocale,
          targetLocale: d.locale,
          ref: { product: l.productCode, breed: l.breedCode },
          blocks: Object.fromEntries(blocks.filter((b) => b.landerId === l.id).map((b) => [b.key, b.text])),
          glossary,
        }));
        const out = await translateLanders(db, provider, reqs);
        const issues = out.flatMap((t, i) => t.issues.map((x) => `${src[i]?.slug}.${x.key}: ${x.kind} ${x.match}`));
        if (issues.length) throw new Error(`${issues.length} translation issue(s): ${issues.slice(0, 10).join("; ")}`);
        const cached = out.filter((t) => t.cached).length;
        const n = reqs.reduce((k, r) => k + Object.keys(r.blocks).length, 0);
        log(`${src.length} ${d.sourceCode} landers, ${n} blocks via ${provider.name} (${TRANSLATE_VERSION}): ${src.length - cached} translated, ${cached} from cache`);
        log(`checked: placeholders kept, ${glossary.keep.length + glossary.terms.length} glossary terms, no ${d.sourceLocale} residue, claims and price literals linted in ${d.locale}`);
        return {
          landers: src.map((l, i) => ({ sourceLanderId: l.id, slug: l.slug, productCode: l.productCode, type: l.type, breedCode: l.breedCode, blocks: out[i]?.blocks ?? {} })),
        };
      },
    },
    {
      key: "create_landers",
      title: "Create landers, funnels, streams and slot v1",
      async run({ db, clock, jobId, prior: p, log }) {
        const d = prior(DraftOut, p, "draft_market");
        const t = prior(TranslateOut, p, "translate");
        const breedSlugs = new Map(readBreeds().map((b) => [b.code, b.slug]));
        const source = provider.name === "fixture" ? "fixture" : "live";
        const now = clock.now();
        let created = 0;
        const out = await db.transaction(async (tx) => {
          const rows = [];
          for (const l of t.landers) {
            const ins = await tx
              .insert(landers)
              .values({ marketCode: d.marketCode, productCode: l.productCode, type: l.type, breedCode: l.breedCode, slug: l.slug, sourceLanderId: l.sourceLanderId, jobId, createdAt: now, updatedAt: now })
              .onConflictDoNothing({ target: [landers.marketCode, landers.slug] })
              .returning({ id: landers.id });
            created += ins.length;
            const [lander] = ins.length ? ins : await tx.select({ id: landers.id }).from(landers).where(and(eq(landers.marketCode, d.marketCode), eq(landers.slug, l.slug)));
            if (!lander) throw new Error(`lander ${l.slug} missing after upsert`);
            for (const [key, text] of Object.entries(l.blocks)) {
              const contentHash = hash(text);
              await tx
                .insert(copyBlocks)
                .values({ landerId: lander.id, key, text, contentHash, source, promptVersion: TRANSLATE_VERSION, lintStatus: "pass" })
                .onConflictDoUpdate({ target: [copyBlocks.landerId, copyBlocks.key], set: { text, contentHash }, setWhere: sql`${copyBlocks.contentHash} <> ${contentHash}` });
            }
            const funnel = funnelSlug(d.pathPrefix, l.productCode, l.breedCode ? (breedSlugs.get(l.breedCode) ?? null) : null);
            await tx.insert(funnels).values({ slug: funnel, marketCode: d.marketCode, productCode: l.productCode, jobId, createdAt: now }).onConflictDoNothing();
            await tx.insert(streams).values({ funnelSlug: funnel, createdAt: now }).onConflictDoNothing({ target: streams.funnelSlug });
            const [stream] = await tx.select({ id: streams.id }).from(streams).where(eq(streams.funnelSlug, funnel));
            if (!stream) throw new Error(`stream for ${funnel} missing after upsert`);
            await tx
              .insert(slotVersions)
              .values({ streamId: stream.id, slotNo: 1, version: 1, landerId: lander.id, validFrom: now })
              .onConflictDoNothing({ target: [slotVersions.streamId, slotVersions.slotNo, slotVersions.version] });
            rows.push({ landerId: lander.id, slug: l.slug, productCode: l.productCode, type: l.type, breedCode: l.breedCode, funnel });
          }
          return rows;
        });
        log(`${out.length} ${d.marketCode} landers with funnel, stream and slot v1 (${created} new, ${out.length - created} already there)`);
        return { landers: out };
      },
    },
    {
      key: "build_tracking",
      title: "Build tracking URLs and ad names",
      async run({ db, prior: p, log }) {
        const d = prior(DraftOut, p, "draft_market");
        const l = prior(LandersOut, p, "create_landers");
        const shop = auditEnv().shopOrigin;
        const vocab = {
          markets: (await db.select({ code: markets.code }).from(markets)).map((m) => m.code),
          products: d.products,
          types: d.types,
          breeds: readBreeds().map((b) => b.code),
        };
        const rows = l.landers.map((x) => {
          const destination = adDestination(shop, x.funnel);
          const adName = landerAdName(d.marketCode, x);
          const dl = lintDestination(destination, shop);
          if (!dl.ok) throw new Error(`${x.funnel}: ${dl.reason}`);
          const n = parseAdName(adName, vocab);
          if (!n.ok) throw new Error(`${adName}: ${n.reason}`);
          return { landerId: x.landerId, destination, adName };
        });
        log(`${rows.length} destinations from adDestination(), ${rows.length} ${d.marketCode} ad names parse (e.g. ${rows[0]?.adName})`);
        return { rows };
      },
    },
    ...Array.from(
      { length: AUDIT_STEPS },
      (_, n): StepDef<Task3Input> => ({
        key: `audit_${n + 1}`,
        title: `Market audit, part ${n + 1} of ${AUDIT_STEPS}`,
        async run({ db, clock, prior: p, log }) {
          const l = prior(LandersOut, p, "create_landers");
          const size = Math.ceil(l.landers.length / AUDIT_STEPS);
          const audited = [];
          for (const x of l.landers.slice(n * size, (n + 1) * size)) {
            const a = await auditLander(db, clock, auditEnv(), x.landerId);
            audited.push({ landerId: x.landerId, slug: a.slug, passed: a.passed, checks: a.checks });
            const bad = a.checks.filter((c) => !c.ok);
            log(`${a.slug}: ${a.passed ? "pass" : "FAIL"} (${a.checks.length - bad.length}/${a.checks.length})${bad.length ? ` ${bad.map((c) => `${c.id}: ${c.detail}`).join("; ")}` : ""}`);
          }
          if (audited.length === 0) log("nothing left to audit in this part");
          return { audited };
        },
      }),
    ),
    {
      key: "go_live",
      title: "Record the audit run; only a pass sets the market live",
      async run({ db, clock, prior: p, log }) {
        const d = prior(DraftOut, p, "draft_market");
        const l = prior(LandersOut, p, "create_landers");
        const t = prior(TrackingOut, p, "build_tracking");
        const audits = Array.from({ length: AUDIT_STEPS }, (_, n) => prior(AuditOut, p, `audit_${n + 1}`).audited).flat();
        const passed = audits.length === l.landers.length && audits.every((a) => a.passed);
        const run = await recordMarketAudit(db, d.marketCode, passed, audits, clock.now());
        const [m] = await db.select({ status: markets.status }).from(markets).where(eq(markets.code, d.marketCode));
        if (!passed || m?.status !== "live") {
          const failing = audits.flatMap((a) => a.checks.filter((c) => !c.ok).map((c) => `${a.slug} ${c.id}: ${c.detail}`));
          throw new Error(`audit run ${run.id.slice(0, 8)} failed, ${d.marketCode} stays ${m?.status}: ${failing.slice(0, 10).join("; ")}`);
        }
        const breedNames = new Map(readBreeds().map((b) => [b.code, b.names[d.locale] ?? b.code]));
        const shop = auditEnv().shopOrigin;
        const grid: Task3GridRow[] = l.landers.map((x) => {
          const tr = t.rows.find((r) => r.landerId === x.landerId);
          return {
            breed: x.breedCode,
            name: x.breedCode ? (breedNames.get(x.breedCode) ?? x.breedCode) : x.productCode,
            url: `${shop}${d.pathPrefix}/${x.slug}`,
            destination: tr?.destination ?? "",
            adName: tr?.adName ?? "",
            audited: audits.some((a) => a.landerId === x.landerId && a.passed),
          };
        });
        log(`audit run ${run.id.slice(0, 8)} passed: ${audits.length}/${l.landers.length} landers × ${audits[0]?.checks.length ?? 0} checks green, ${d.marketCode} is live`);
        return { auditRunId: run.id, grid };
      },
    },
  ];
  return { kind: TASK3_KIND, input: Task3Input, steps };
}

export const task3 = task3Job();

/**
 * "Ponastavi in ponovi": remove the opened market so the task can run again. Its Task 3 jobs, funnels
 * (streams and slots cascade), landers (copy blocks cascade), prices, the synthetic audit traffic,
 * its audit runs and the market row. Real rows keep their 30-day rule (D12). The translation cache stays.
 */
export async function resetTask3(db: Db, marketCode: string): Promise<void> {
  task3Configs(marketCode);
  await db.transaction(async (tx) => {
    await tx.delete(jobs).where(eq(jobs.kind, TASK3_KIND));
    await tx.update(markets).set({ status: "draft", liveAuditRunId: null, liveAuditPassed: null }).where(eq(markets.code, marketCode));
    await tx.delete(funnels).where(eq(funnels.marketCode, marketCode));
    await tx.delete(landers).where(eq(landers.marketCode, marketCode));
    await tx.delete(prices).where(eq(prices.marketCode, marketCode));
    await tx.delete(orders).where(and(eq(orders.marketCode, marketCode), eq(orders.origin, "synthetic")));
    await tx.delete(clicks).where(and(eq(clicks.marketCode, marketCode), eq(clicks.origin, "synthetic")));
    await tx.delete(auditRuns).where(eq(auditRuns.marketCode, marketCode));
    await tx.delete(markets).where(eq(markets.code, marketCode));
  });
}
