/**
 * Lint ad names against the one grammar (src/domain/adname.ts).
 *   pnpm tsx scripts/adname-lint.ts "DE: JF - TSL - LAB - S014 - H03 - AB - V2" ...
 *   pnpm tsx scripts/adname-lint.ts --file names.txt
 *   cat names.txt | pnpm tsx scripts/adname-lint.ts
 * Prints every failure with its exact reason and a suggested fix. Exit 1 on any failure.
 */
import fs from "node:fs";
import { lintName } from "../src/ingest/suggest";
import { loadVocabulary } from "../src/ingest/vocab";

const args = process.argv.slice(2);
const fileAt = args.indexOf("--file");
let raw: string[];
if (fileAt >= 0) {
  const f = args[fileAt + 1];
  if (!f) throw new Error("--file needs a path");
  raw = fs.readFileSync(f, "utf8").split("\n");
} else if (args.length) {
  raw = args;
} else {
  raw = fs.readFileSync(0, "utf8").split("\n");
}
const names = raw.map((n) => n.replace(/\r$/, "")).filter((n) => n.trim() !== "");

const vocab = loadVocabulary();
let failed = 0;
for (const name of names) {
  const r = lintName(name, vocab);
  if (r.ok) {
    console.log(`ok    ${name}`);
    continue;
  }
  failed++;
  console.log(`FAIL  ${name}`);
  console.log(`      reason: ${r.reason}`);
  const fix = r.suggestion ? `${r.suggestion}${r.guessed ? "  (nearest known code; confirm it)" : ""}` : "no automatic fix; rebuild the name with buildAdName()";
  console.log(`      fix:    ${fix}`);
}
console.log(`\n${names.length - failed}/${names.length} names pass`);
process.exit(failed ? 1 : 0);
