import { repoPath } from "@/repo-path";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { inArray } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { meta } from "@/db/schema";
import { BREED_BODY_MAX_WORDS, copyFixturePath, readCopyFixture, wordCount } from "./copy";
import { languageOf, lintConfig, lintCopy } from "./lint";

/** Prompts are versioned files in prompts/ (brief §10); the cache key covers the rendered prompt. */
export const TRANSLATE_VERSION = "translate-copy.v1";

/** Terms the translation must carry: `keep` verbatim (brand and product names), `terms` source → target. */
export const Glossary = z.object({
  keep: z.array(z.string().min(1)),
  terms: z.array(z.tuple([z.string().min(1), z.string().min(1)])),
});
export type Glossary = z.infer<typeof Glossary>;

export const glossaryPath = (sourceLocale: string, targetLocale: string) => `fixtures/glossary/${sourceLocale}.${targetLocale}.json`;

export function readGlossary(sourceLocale: string, targetLocale: string): Glossary {
  const p = repoPath(glossaryPath(sourceLocale, targetLocale));
  if (!fs.existsSync(p)) throw new Error(`no glossary ${glossaryPath(sourceLocale, targetLocale)}`);
  return Glossary.parse(JSON.parse(fs.readFileSync(p, "utf8")));
}

export interface TranslationRequest {
  sourceLocale: string;
  targetLocale: string;
  /** Which lander the blocks belong to: its product and breed (null on a product's generic lander). */
  ref: { product: string; breed: string | null };
  /** Source copy blocks as they are live, tokens unresolved. */
  blocks: Record<string, string>;
  glossary: Glossary;
}

/** Where translations come from. Output is untrusted until the checks below accept it. */
export interface TranslationProvider {
  name: string;
  /** Changes whenever the provider would answer differently (model id, fixture content). */
  version(req: TranslationRequest): string;
  translate(prompt: string, req: TranslationRequest): Promise<unknown>;
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const genericPath = (locale: string) => `fixtures/copy/generic.${locale}.json`;
const readText = (p: string) => (fs.existsSync(repoPath(p)) ? fs.readFileSync(repoPath(p), "utf8") : "");

/**
 * Zero-key provider: the target-locale copy written in this repo. Breed landers read
 * fixtures/copy/{product}.{locale}.json by breed code, generic landers fixtures/copy/generic.{locale}.json.
 */
export const fixtureTranslationProvider: TranslationProvider = {
  name: "fixture",
  version: (req) => sha(`${readText(copyFixturePath(req.ref.product, req.targetLocale))}\n${readText(genericPath(req.targetLocale))}`).slice(0, 16),
  async translate(_prompt, req) {
    if (req.ref.breed) return readCopyFixture(req.ref.product, req.targetLocale)[req.ref.breed] ?? null;
    const generic = JSON.parse(readText(genericPath(req.targetLocale)) || "{}") as Record<string, unknown>;
    return generic[req.ref.product] ?? null;
  },
};

export function renderTranslatePrompt(req: TranslationRequest, version = TRANSLATE_VERSION): string {
  const template = fs.readFileSync(repoPath("prompts", `${version}.md`), "utf8");
  const vars: Record<string, string> = {
    source_locale: req.sourceLocale,
    target_locale: req.targetLocale,
    glossary: JSON.stringify(req.glossary),
    blocks: JSON.stringify(req.blocks, null, 2),
  };
  return template.replace(/\{([a-z_]+)\}/g, (whole, k: string) => vars[k] ?? whole);
}

export interface TranslationIssue {
  key: string;
  kind: "shape" | "placeholder" | "glossary" | "residue" | "length" | "claim" | "price_literal" | "unknown_token";
  match: string;
}

const TOKENS = /\{\{[^{}]*\}\}/g;
const tokens = (s: string) => [...s.matchAll(TOKENS)].map((m) => m[0]).sort();
const words = (s: string) => new Set(s.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean));

/** Every check one translated lander must pass before it is cached or written. Pure. */
export function checkTranslation(req: TranslationRequest, target: Record<string, string>): TranslationIssue[] {
  const issues: TranslationIssue[] = [];
  const keys = Object.keys(req.blocks);
  for (const k of keys) if (!(k in target)) issues.push({ key: k, kind: "shape", match: "block missing" });
  for (const k of Object.keys(target)) if (!(k in req.blocks)) issues.push({ key: k, kind: "shape", match: "unexpected block" });
  const srcLang = languageOf(req.sourceLocale);
  const { letters, stopwords } = lintConfig();
  const sourceLetters = languageOf(req.targetLocale) === srcLang ? [] : (letters[srcLang] ?? []);
  const sourceWords = languageOf(req.targetLocale) === srcLang ? [] : (stopwords[srcLang] ?? []);
  for (const k of keys) {
    const src = req.blocks[k] ?? "";
    const out = target[k];
    if (out === undefined) continue;
    // Placeholders: the same tokens, as many times, in any order.
    const [a, b] = [tokens(src), tokens(out)];
    for (const t of new Set([...a, ...b])) {
      const diff = a.filter((x) => x === t).length - b.filter((x) => x === t).length;
      if (diff > 0) issues.push({ key: k, kind: "placeholder", match: `${t} dropped` });
      if (diff < 0) issues.push({ key: k, kind: "placeholder", match: `${t} added` });
    }
    // Glossary: kept names stay verbatim; a source term present means its target term is present.
    for (const name of req.glossary.keep) if (src.includes(name) && !out.includes(name)) issues.push({ key: k, kind: "glossary", match: `${name} not kept` });
    for (const [from, to] of req.glossary.terms)
      if (src.toLowerCase().includes(from.toLowerCase()) && !out.toLowerCase().includes(to.toLowerCase())) issues.push({ key: k, kind: "glossary", match: `${from} → ${to} missing` });
    // Source-language residue: its letters, or two of its stopwords.
    const left = sourceLetters.filter((l) => out.includes(l));
    if (left.length) issues.push({ key: k, kind: "residue", match: left.join("") });
    const ws = words(out);
    const sw = sourceWords.filter((w) => ws.has(w));
    if (sw.length >= 2) issues.push({ key: k, kind: "residue", match: sw.join(" ") });
    // Claims, price literals and unknown tokens, linted in the target language.
    for (const i of lintCopy(out, req.targetLocale)) issues.push({ key: k, kind: i.kind, match: i.match });
  }
  const body = target.breed_body;
  if (req.ref.breed && body !== undefined && wordCount(body) > BREED_BODY_MAX_WORDS) issues.push({ key: "breed_body", kind: "length", match: `${wordCount(body)} words` });
  return issues;
}

export interface Translated {
  blocks: Record<string, string>;
  hash: string;
  cached: boolean;
  issues: TranslationIssue[];
}

const Blocks = z.record(z.string(), z.string());

const cacheHash = (provider: TranslationProvider, req: TranslationRequest) =>
  sha(`${provider.name}\n${provider.version(req)}\n${TRANSLATE_VERSION}\n${renderTranslatePrompt(req)}`).slice(0, 32);

/**
 * Translate a batch of landers, cached by the content hash of (provider, provider version, prompt
 * version, rendered prompt) like generateCopy. Only a translation with no issues is cached, so a
 * rejected one asks the provider again next time. The checks run on cache hits too.
 */
export async function translateLanders(db: Db, provider: TranslationProvider, reqs: TranslationRequest[]): Promise<Translated[]> {
  const hashes = reqs.map((r) => cacheHash(provider, r));
  const keys = hashes.map((h) => `translation:${h}`);
  const hits = new Map(keys.length ? (await db.select().from(meta).where(inArray(meta.key, keys))).map((r) => [r.key, r.value]) : []);
  return Promise.all(
    reqs.map(async (req, i) => {
      const hash = hashes[i] ?? "";
      const hit = hits.get(`translation:${hash}`);
      if (hit !== undefined) {
        const blocks = Blocks.parse(JSON.parse(hit));
        return { blocks, hash, cached: true, issues: checkTranslation(req, blocks) };
      }
      const raw = Blocks.safeParse(await provider.translate(renderTranslatePrompt(req), req));
      const blocks = raw.success ? raw.data : {};
      const issues = raw.success ? checkTranslation(req, blocks) : [{ key: "*", kind: "shape" as const, match: `${provider.name} returned no blocks` }];
      if (issues.length === 0) await db.insert(meta).values({ key: `translation:${hash}`, value: JSON.stringify(blocks) }).onConflictDoNothing();
      return { blocks, hash, cached: false, issues };
    }),
  );
}
