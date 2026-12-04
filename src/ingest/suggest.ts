import { buildAdName, parseAdName, type Vocabulary } from "@/domain/adname";

/** Edit distance, for "did you mean" on a vocabulary code. */
function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = row[j]!;
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return row[b.length]!;
}

const nearest = (x: string, xs: readonly string[]) =>
  [...xs].sort((p, q) => distance(x, p) - distance(x, q) || p.localeCompare(q))[0];

export interface Verdict {
  ok: boolean;
  reason?: string;
  /** A name that parses: the grammar's own fix, else the nearest known code put in place. */
  suggestion?: string;
  /** True when the suggestion swapped in a guessed vocabulary code a human must confirm. */
  guessed?: boolean;
}

/** Lint one name: the grammar's exact reason, and a suggested fix even for an unknown code. */
export function lintName(name: string, vocab: Vocabulary): Verdict {
  const r = parseAdName(name, vocab);
  if (r.ok) return { ok: true };
  if (r.suggestion) return { ok: false, reason: r.reason, suggestion: r.suggestion };
  const head = /^([A-Z]{2}):\s*(.*)$/.exec(name.replace(/[‐-―−]/g, "-"));
  if (!head) return { ok: false, reason: r.reason };
  const parts = (head[2] ?? "").split(/\s*-\s*/);
  const lists: [number, readonly string[]][] = [
    [0, vocab.products],
    [1, vocab.types],
    [2, [...vocab.breeds, "ALL"]],
  ];
  for (const [i, list] of lists) {
    const p = parts[i];
    if (p !== undefined && !list.includes(p)) parts[i] = nearest(p, list) ?? p;
  }
  const market = vocab.markets.includes(head[1] ?? "") ? head[1] : nearest(head[1] ?? "", vocab.markets);
  const fixed = parseAdName(`${market}: ${parts.join(" - ")}`, vocab);
  return fixed.ok ? { ok: false, reason: r.reason, suggestion: buildAdName(fixed.parts), guessed: true } : { ok: false, reason: r.reason };
}
