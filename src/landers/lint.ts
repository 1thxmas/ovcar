import { repoPath } from "@/repo-path";
import fs from "node:fs";
import { z } from "zod";
import { loadProducts } from "@/markets/config";

/** Per-language claim stems, stopwords and letters live in config/copy-lint.json, never in code. */
const LintConfig = z.object({
  claims: z.record(z.string(), z.array(z.string().min(3))),
  stopwords: z.record(z.string(), z.array(z.string().min(2))),
  /** Letters a language writes that no other language's copy holds: the residue of a translation. */
  letters: z.record(z.string(), z.array(z.string().length(1))).default({}),
});
export type LintConfig = z.infer<typeof LintConfig>;

let cached: LintConfig | undefined;
export const lintConfig = () =>
  (cached ??= LintConfig.parse(JSON.parse(fs.readFileSync(repoPath("config", "copy-lint.json"), "utf8"))));

export const languageOf = (locale: string) => locale.split("-")[0] ?? locale;

export interface CopyIssue {
  kind: "claim" | "price_literal" | "unknown_token";
  match: string;
}

/** A currency next to digits, or a decimal that reads like a price ("34,90", "34.90", "34,-"). */
const PRICE_LITERALS = [
  /(?:€|\bEUR\b|\bCHF\b|\bEuro\b|\bFr\.)\s?\d[\d.,'’]*/giu,
  /\d[\d.,'’]*\s?(?:€|EUR\b|CHF\b|Euro\b|Franken\b|Fr\.)/giu,
  /\b\d+[.,]\d{2}\b/g,
  /\b\d+,[-–]/g,
];
const TOKEN = /\{\{([^{}]*)\}\}|\{\{|\}\}/g;
const KNOWN_TOKEN = /^price:([A-Z]{2}):([1-9]\d?)$/;

/** Lint one copy block: medical-claim words, price literals, and tokens the renderer does not know. */
export function lintCopy(text: string, locale: string): CopyIssue[] {
  const issues: CopyIssue[] = [];
  const stems = lintConfig().claims[languageOf(locale)];
  if (!stems) throw new Error(`no claim list for ${locale} in config/copy-lint.json`);
  for (const stem of stems)
    for (const m of text.matchAll(new RegExp(`\\p{L}*${stem}\\p{L}*`, "giu"))) issues.push({ kind: "claim", match: m[0] });
  const seen = new Set<string>();
  for (const re of PRICE_LITERALS)
    for (const m of text.matchAll(re)) {
      const s = m[0].trim();
      if (!seen.has(s)) issues.push({ kind: "price_literal", match: s });
      seen.add(s);
    }
  const products = new Set(loadProducts().map((p) => p.code));
  for (const m of text.matchAll(TOKEN)) {
    const k = KNOWN_TOKEN.exec(m[1] ?? "");
    if (!k || !products.has(k[1] ?? "")) issues.push({ kind: "unknown_token", match: m[0] });
  }
  return issues;
}

export const lintBlocks = (blocks: Record<string, string>, locale: string) =>
  Object.entries(blocks).flatMap(([key, text]) => lintCopy(text, locale).map((i) => ({ key, ...i })));
