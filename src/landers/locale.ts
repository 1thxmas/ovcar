import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

const Transforms = z.record(z.string(), z.array(z.tuple([z.string(), z.string()])));
let cached: z.infer<typeof Transforms> | undefined;
const rules = () => (cached ??= Transforms.parse(JSON.parse(fs.readFileSync(path.join(process.cwd(), "config", "locale-transforms.json"), "utf8"))));

/** Derive copy for a market from its source locale by transform, not by retranslation (brief §8). */
export function transformCopy(text: string, transform: string): string {
  const r = rules()[transform];
  if (!r) throw new Error(`unknown locale transform ${transform}`);
  return r.reduce((t, [from, to]) => t.replace(new RegExp(from, "gu"), to), text);
}

/** The `from` patterns of a transform: what must be gone from derived copy (the audit's residue rules). */
export function transformRules(transform: string): [string, string][] {
  const r = rules()[transform];
  if (!r) throw new Error(`unknown locale transform ${transform}`);
  return r;
}
