import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { breeds as breedsTable, copyBlocks, funnels, jobs, landers, prices, products, slotVersions, streams } from "@/db/schema";
import { auditLander } from "@/audit/lander";
import { parseAdName } from "@/domain/adname";
import { env } from "@/env";
import { landerAdName } from "@/landers/adnames";
import { BreedCopy, breedFunnelSlug, breedLanderSlug, readBreeds } from "@/landers/copy";
import { fixtureCopyProvider, generateCopy, PROMPT_VERSION, type CopyProvider } from "@/landers/copy-provider";
import { lintBlocks } from "@/landers/lint";
import { anthropicCopyProvider } from "@/landers/anthropic-provider";
import { hash } from "@/seed/world";
import { loadMarketConfigs, sourceMarketConfig } from "@/markets/config";
import { adDestination, lintDestination } from "@/tracking/urls";
import type { JobDef, StepDef } from "./runner";

/** Task 1 (brief §8): SV × 25 breeds in the source market. */
export const TASK1_KIND = "task1";
export const TASK1_PRODUCT = "SV";
export const TASK1_TYPE = "TSL";
const AUDIT_CHUNK = 5;

export const Task1Input = z.object({
  productCode: z.string().regex(/^[A-Z]{2}$/).default(TASK1_PRODUCT),
  /** Set only by an admin request with LLM_MODE=live (src/http/task1.ts). */
  live: z.boolean().default(false),
});
export type Task1Input = z.infer<typeof Task1Input>;

const BreedsOut = z.object({
  marketCode: z.string(),
  pathPrefix: z.string(),
  locale: z.string(),
  product: z.object({ code: z.string(), name: z.string(), claimArea: z.string() }),
  breeds: z.array(z.object({ code: z.string(), slug: z.string(), name: z.string(), size: z.string() })),
});
const CopyOut = z.object({ copies: z.record(z.string(), BreedCopy), hashes: z.record(z.string(), z.string()) });
const LandersOut = z.object({ landers: z.array(z.object({ breed: z.string(), landerId: z.string(), slug: z.string(), funnel: z.string() })) });
const TrackingOut = z.object({ rows: z.array(z.object({ breed: z.string(), destination: z.string(), adName: z.string() })) });
const AuditOut = z.object({ audited: z.array(z.object({ slug: z.string(), passed: z.boolean() })) });

const prior = <T>(schema: z.ZodType<T>, p: Record<string, unknown>, key: string): T => schema.parse(p[key]);

const auditEnv = () => {
  const e = env();
  return { secret: e.APP_SECRET, shopOrigin: e.SHOP_ORIGIN, checkoutOrigin: e.CHECKOUT_ORIGIN ?? e.SHOP_ORIGIN };
};

export function task1Job(fixtureProvider: CopyProvider = fixtureCopyProvider): JobDef<Task1Input> {
  const copyProviderFor = (input: Task1Input): CopyProvider => {
    const e = env();
    return input.live && e.LLM_MODE === "live" ? anthropicCopyProvider({ apiKey: e.ANTHROPIC_API_KEY, model: e.ANTHROPIC_MODEL }) : fixtureProvider;
  };
  const steps = (): StepDef<Task1Input>[] => [
    {
      key: "validate_breeds",
      title: "Validate the breed dataset",
      async run({ db, input, log }) {
        const market = sourceMarketConfig();
        const [product] = await db.select().from(products).where(eq(products.code, input.productCode));
        if (!product) throw new Error(`unknown product ${input.productCode}`);
        const list = readBreeds();
        const dupes = (xs: string[]) => xs.filter((x, i) => xs.indexOf(x) !== i);
        const problems = [
          ...dupes(list.map((b) => b.code)).map((c) => `duplicate code ${c}`),
          ...dupes(list.map((b) => b.slug)).map((s) => `duplicate slug ${s}`),
          ...list.filter((b) => !b.names[market.locale]).map((b) => `${b.code} has no ${market.locale} name`),
        ];
        const known = new Set((await db.select({ code: breedsTable.code }).from(breedsTable)).map((b) => b.code));
        problems.push(...list.filter((b) => !known.has(b.code)).map((b) => `${b.code} not in the breeds table`));
        if (list.length !== 25) problems.push(`expected 25 breeds, found ${list.length}`);
        if (problems.length) throw new Error(problems.join("; "));
        log(`${list.length} breeds valid for ${market.code} (${market.locale})`);
        return {
          marketCode: market.code,
          pathPrefix: market.pathPrefix,
          locale: market.locale,
          product: { code: product.code, name: product.name, claimArea: product.claimArea },
          breeds: list.map((b) => ({ code: b.code, slug: b.slug, name: b.names[market.locale] ?? b.code, size: b.size })),
        };
      },
    },
    {
      key: "generate_copy",
      title: "Generate copy per breed (parallel, cached)",
      async run({ db, input, prior: p, log }) {
        const v = prior(BreedsOut, p, "validate_breeds");
        const provider = copyProviderFor(input);
        const results = await Promise.all(
          v.breeds.map(async (b) => ({ b, r: await generateCopy(db, provider, { product: v.product, breed: b, locale: v.locale }) })),
        );
        const cached = results.filter((x) => x.r.cached).length;
        log(`${results.length} breeds via ${provider.name} (${PROMPT_VERSION}): ${results.length - cached} generated, ${cached} from cache`);
        return {
          copies: Object.fromEntries(results.map((x) => [x.b.code, x.r.copy])),
          hashes: Object.fromEntries(results.map((x) => [x.b.code, x.r.hash])),
        };
      },
    },
    {
      key: "lint_copy",
      title: "Lint claims, price literals and tokens",
      async run({ prior: p, log }) {
        const v = prior(BreedsOut, p, "validate_breeds");
        const c = prior(CopyOut, p, "generate_copy");
        const issues = Object.entries(c.copies).flatMap(([breed, blocks]) => lintBlocks(blocks, v.locale).map((i) => `${breed}.${i.key}: ${i.kind} "${i.match}"`));
        if (issues.length) throw new Error(`${issues.length} lint issue(s): ${issues.slice(0, 10).join("; ")}`);
        const blocks = Object.values(c.copies).reduce((n, b) => n + Object.keys(b).length, 0);
        log(`${blocks} blocks clean: no claim words, no price literals, only known tokens`);
        return { blocks, issues: 0 };
      },
    },
    {
      key: "create_landers",
      title: "Create lander, funnel and slot v1 per breed",
      async run({ db, clock, jobId, input, prior: p, log }) {
        const v = prior(BreedsOut, p, "validate_breeds");
        const c = prior(CopyOut, p, "generate_copy");
        const now = clock.now();
        let created = 0;
        const out = await db.transaction(async (tx) => {
          const rows = [];
          for (const b of v.breeds) {
            const slug = breedLanderSlug(v.product.name, b.slug);
            const funnel = breedFunnelSlug(v.pathPrefix, v.product.code, b.slug);
            const ins = await tx
              .insert(landers)
              .values({ marketCode: v.marketCode, productCode: v.product.code, type: TASK1_TYPE, breedCode: b.code, slug, jobId, createdAt: now, updatedAt: now })
              .onConflictDoNothing({ target: [landers.marketCode, landers.slug] })
              .returning({ id: landers.id });
            created += ins.length;
            const [lander] = ins.length ? ins : await tx.select({ id: landers.id }).from(landers).where(and(eq(landers.marketCode, v.marketCode), eq(landers.slug, slug)));
            if (!lander) throw new Error(`lander ${slug} missing after upsert`);
            const blocks = c.copies[b.code];
            if (!blocks) throw new Error(`no copy for ${b.code}`);
            for (const [key, text] of Object.entries(blocks)) {
              const contentHash = hash(text);
              await tx
                .insert(copyBlocks)
                .values({ landerId: lander.id, key, text, contentHash, source: copyProviderFor(input).name === "fixture" ? "fixture" : "live", promptVersion: PROMPT_VERSION, lintStatus: "pass" })
                .onConflictDoUpdate({ target: [copyBlocks.landerId, copyBlocks.key], set: { text, contentHash }, setWhere: sql`${copyBlocks.contentHash} <> ${contentHash}` });
            }
            await tx.insert(funnels).values({ slug: funnel, marketCode: v.marketCode, productCode: v.product.code, jobId, createdAt: now }).onConflictDoNothing();
            await tx.insert(streams).values({ funnelSlug: funnel, createdAt: now }).onConflictDoNothing({ target: streams.funnelSlug });
            const [stream] = await tx.select({ id: streams.id }).from(streams).where(eq(streams.funnelSlug, funnel));
            if (!stream) throw new Error(`stream for ${funnel} missing after upsert`);
            await tx
              .insert(slotVersions)
              .values({ streamId: stream.id, slotNo: 1, version: 1, landerId: lander.id, validFrom: now })
              .onConflictDoNothing({ target: [slotVersions.streamId, slotVersions.slotNo, slotVersions.version] });
            rows.push({ breed: b.code, landerId: lander.id, slug, funnel });
          }
          return rows;
        });
        log(`${out.length} landers with funnel and slot v1 (${created} new, ${out.length - created} already there)`);
        return { landers: out };
      },
    },
    {
      key: "build_tracking",
      title: "Build tracking URLs and ad names",
      async run({ prior: p, log }) {
        const v = prior(BreedsOut, p, "validate_breeds");
        const l = prior(LandersOut, p, "create_landers");
        const shop = auditEnv().shopOrigin;
        const vocab = {
          markets: loadMarketConfigs().map((m) => m.code),
          products: [v.product.code],
          types: [TASK1_TYPE],
          breeds: v.breeds.map((b) => b.code),
        };
        const rows = l.landers.map((x) => {
          const destination = adDestination(shop, x.funnel);
          const adName = landerAdName(v.marketCode, { productCode: v.product.code, type: TASK1_TYPE, breedCode: x.breed });
          const d = lintDestination(destination, shop);
          if (!d.ok) throw new Error(`${x.funnel}: ${d.reason}`);
          const n = parseAdName(adName, vocab);
          if (!n.ok) throw new Error(`${adName}: ${n.reason}`);
          return { breed: x.breed, destination, adName };
        });
        log(`${rows.length} destinations from adDestination(), ${rows.length} ad names parse (e.g. ${rows[0]?.adName})`);
        return { rows };
      },
    },
    ...[0, 1, 2, 3, 4].map(
      (n): StepDef<Task1Input> => ({
        key: `smoke_audit_${n + 1}`,
        title: `Smoke-audit landers ${n * AUDIT_CHUNK + 1}–${(n + 1) * AUDIT_CHUNK}`,
        async run({ db, clock, prior: p, log }) {
          const l = prior(LandersOut, p, "create_landers");
          const audited = [];
          const failing: string[] = [];
          for (const x of l.landers.slice(n * AUDIT_CHUNK, (n + 1) * AUDIT_CHUNK)) {
            const a = await auditLander(db, clock, auditEnv(), x.landerId);
            audited.push({ slug: a.slug, passed: a.passed });
            for (const c of a.checks) if (!c.ok) failing.push(`${a.slug} ${c.id}: ${c.detail}`);
            log(`${a.slug}: ${a.passed ? "pass" : "FAIL"} (${a.checks.filter((c) => c.ok).length}/${a.checks.length})`);
          }
          if (failing.length) throw new Error(failing.join("; "));
          return { audited };
        },
      }),
    ),
    {
      key: "finish",
      title: "Grid of 25 live links",
      async run({ prior: p, log }) {
        const v = prior(BreedsOut, p, "validate_breeds");
        const l = prior(LandersOut, p, "create_landers");
        const t = prior(TrackingOut, p, "build_tracking");
        const passed = new Set([0, 1, 2, 3, 4].flatMap((n) => prior(AuditOut, p, `smoke_audit_${n + 1}`).audited.filter((a) => a.passed).map((a) => a.slug)));
        const shop = auditEnv().shopOrigin;
        const grid = l.landers.map((x) => {
          const tr = t.rows.find((r) => r.breed === x.breed);
          return {
            breed: x.breed,
            name: v.breeds.find((b) => b.code === x.breed)?.name ?? x.breed,
            url: `${shop}${v.pathPrefix}/${x.slug}`,
            destination: tr?.destination ?? "",
            adName: tr?.adName ?? "",
            audited: passed.has(x.slug),
          };
        });
        log(`${grid.filter((g) => g.audited).length}/${grid.length} landers live and audited`);
        return { grid };
      },
    },
  ];
  return { kind: TASK1_KIND, input: Task1Input, steps };
}

export const task1 = task1Job();

/**
 * "Ponastavi in ponovi": remove what Task 1 and price edits created. Task 1 jobs, the product's landers
 * and funnels in the source market (copy blocks, streams and slots cascade), and synthetic price versions.
 * The copy cache stays, so a rerun regenerates nothing.
 */
export async function resetTask1(db: Db, productCode = TASK1_PRODUCT): Promise<void> {
  const market = sourceMarketConfig();
  await db.transaction(async (tx) => {
    await tx.delete(jobs).where(eq(jobs.kind, TASK1_KIND));
    const fs = await tx.select({ slug: funnels.slug }).from(funnels).where(and(eq(funnels.marketCode, market.code), eq(funnels.productCode, productCode)));
    if (fs.length) await tx.delete(funnels).where(inArray(funnels.slug, fs.map((f) => f.slug)));
    await tx.delete(landers).where(and(eq(landers.marketCode, market.code), eq(landers.productCode, productCode)));
    await tx.delete(prices).where(eq(prices.origin, "synthetic"));
  });
}
