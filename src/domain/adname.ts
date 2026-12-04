/**
 * The one ad-name grammar. Builder, parser and linter all come from TOKENS below.
 * `{MKT}: {PROD} - {TYPE} - {BREED|ALL} - S{nnn} - H{nn} - {ED} - V{n}`
 */
export interface AdNameParts {
  market: string;
  product: string;
  type: string;
  breed: string; // three letters or ALL
  script: number;
  hook: number;
  editor: string;
  version: number;
}

export interface Vocabulary {
  markets: readonly string[];
  products: readonly string[];
  types: readonly string[];
  breeds: readonly string[];
}

type Field = Exclude<keyof AdNameParts, "market">;
const TOKENS: { field: Field; label: string; re: RegExp; build: (p: AdNameParts) => string }[] = [
  { field: "product", label: "PROD", re: /^[A-Z]{2}$/, build: (p) => p.product },
  { field: "type", label: "TYPE", re: /^[A-Z]{3}$/, build: (p) => p.type },
  { field: "breed", label: "BREED|ALL", re: /^[A-Z]{3}$/, build: (p) => p.breed },
  { field: "script", label: "S{nnn}", re: /^S\d{3}$/, build: (p) => `S${String(p.script).padStart(3, "0")}` },
  { field: "hook", label: "H{nn}", re: /^H\d{2}$/, build: (p) => `H${String(p.hook).padStart(2, "0")}` },
  { field: "editor", label: "{ED}", re: /^[A-Z]{2}$/, build: (p) => p.editor },
  { field: "version", label: "V{n}", re: /^V\d{1,2}$/, build: (p) => `V${p.version}` },
];
const SEP = " - ";

export function buildAdName(p: AdNameParts): string {
  return `${p.market}: ${TOKENS.map((t) => t.build(p)).join(SEP)}`;
}

export type ParseResult =
  | { ok: true; parts: AdNameParts; creativeKey: string }
  | { ok: false; reason: string; suggestion?: string };

/** The creative key ignores the market so one creative across markets/ad sets aggregates by name. */
export const creativeKey = (p: AdNameParts) =>
  [p.product, p.type, p.breed, `S${p.script}`, `H${p.hook}`, p.editor].join("|");

const DASHES = /[‐-―−]/g;

export function parseAdName(name: string, vocab: Vocabulary): ParseResult {
  const suggestionFrom = (fixed: string) => {
    const r = parseAdName(fixed, vocab);
    return r.ok ? buildAdName(r.parts) : undefined;
  };
  if (DASHES.test(name)) {
    DASHES.lastIndex = 0;
    const ch = name.match(DASHES)?.[0] ?? "";
    return {
      ok: false,
      reason: `separator is U+${ch.codePointAt(0)?.toString(16).toUpperCase().padStart(4, "0")} (typographic dash), not "-"`,
      suggestion: suggestionFrom(name.replace(DASHES, "-")),
    };
  }
  const head = /^([A-Z]{2}): (.*)$/.exec(name);
  if (!head) return { ok: false, reason: 'must start with "{MKT}: "', suggestion: undefined };
  const [, market = "", rest = ""] = head;
  if (!vocab.markets.includes(market)) return { ok: false, reason: `unknown market "${market}"` };
  const parts = rest.split(SEP);
  if (parts.length !== TOKENS.length) {
    const loose = rest.split(/\s*-\s*/);
    const fix = loose.length === TOKENS.length ? suggestionFrom(`${market}: ${loose.join(SEP)}`) : undefined;
    return { ok: false, reason: `expected ${TOKENS.length} parts separated by " - ", found ${parts.length}`, suggestion: fix };
  }
  const out: Partial<AdNameParts> = { market };
  for (const [i, tok] of TOKENS.entries()) {
    const raw = parts[i] ?? "";
    if (!tok.re.test(raw)) return { ok: false, reason: `part ${i + 1} "${raw}" is not ${tok.label}` };
    if (tok.field === "product" && !vocab.products.includes(raw))
      return { ok: false, reason: `unknown product code "${raw}" (known: ${vocab.products.join(", ")})` };
    if (tok.field === "type" && !vocab.types.includes(raw)) return { ok: false, reason: `unknown lander type "${raw}"` };
    if (tok.field === "breed" && raw !== "ALL" && !vocab.breeds.includes(raw))
      return { ok: false, reason: `unknown breed code "${raw}"` };
    const num = tok.field === "script" || tok.field === "hook" || tok.field === "version";
    (out as Record<string, unknown>)[tok.field] = num ? Number(raw.slice(1)) : raw;
  }
  const p = out as AdNameParts;
  return { ok: true, parts: p, creativeKey: creativeKey(p) };
}

export interface LintIssue {
  name: string;
  reason: string;
  suggestion?: string;
}

export function lintAdNames(names: readonly string[], vocab: Vocabulary): LintIssue[] {
  return names.flatMap((name) => {
    const r = parseAdName(name, vocab);
    return r.ok ? [] : [{ name, reason: r.reason, suggestion: r.suggestion }];
  });
}
