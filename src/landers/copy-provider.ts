import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { meta } from "@/db/schema";
import { BreedCopy, copyFixturePath, readCopyFixture } from "./copy";

/** Prompts are versioned files in prompts/ (brief §10). */
export const PROMPT_VERSION = "landers-tsl.v1";

export interface CopyRequest {
  product: { code: string; name: string; claimArea: string };
  breed: { code: string; name: string; size: string };
  locale: string;
}

/** Where lander copy comes from. Output is untrusted until BreedCopy.parse() accepts it. */
export interface CopyProvider {
  name: string;
  /** Changes whenever the provider would answer differently (model id, fixture content). */
  version(req: CopyRequest): string;
  generate(prompt: string, req: CopyRequest): Promise<unknown>;
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** Zero-key provider: reads the copy written in this repo, fixtures/copy/{product}.{locale}.json. */
export const fixtureCopyProvider: CopyProvider = {
  name: "fixture",
  version: (req) => sha(fs.readFileSync(path.join(process.cwd(), copyFixturePath(req.product.code, req.locale)), "utf8")).slice(0, 16),
  async generate(_prompt, req) {
    return readCopyFixture(req.product.code, req.locale)[req.breed.code] ?? null;
  },
};

export function renderPrompt(req: CopyRequest, version = PROMPT_VERSION): string {
  const template = fs.readFileSync(path.join(process.cwd(), "prompts", `${version}.md`), "utf8");
  const vars: Record<string, string> = {
    product_name: req.product.name,
    product_code: req.product.code,
    claim_area: req.product.claimArea,
    breed_name: req.breed.name,
    breed_size: req.breed.size,
    locale: req.locale,
  };
  return template.replace(/\{([a-z_]+)\}/g, (whole, k: string) => vars[k] ?? whole);
}

/**
 * Generate one breed's copy, cached by the content hash of (provider, provider version, prompt).
 * A rerun with the same inputs reads the cache and calls no provider.
 */
export async function generateCopy(db: Db, provider: CopyProvider, req: CopyRequest): Promise<{ copy: BreedCopy; hash: string; cached: boolean }> {
  const prompt = renderPrompt(req);
  const hash = sha(`${provider.name}\n${provider.version(req)}\n${PROMPT_VERSION}\n${prompt}`).slice(0, 32);
  const key = `copy:${hash}`;
  const [hit] = await db.select().from(meta).where(eq(meta.key, key));
  if (hit) return { copy: BreedCopy.parse(JSON.parse(hit.value)), hash, cached: true };
  const parsed = BreedCopy.safeParse(await provider.generate(prompt, req));
  if (!parsed.success) throw new Error(`${provider.name} copy for ${req.breed.code} failed validation: ${parsed.error.issues.map((i) => i.message).join("; ")}`);
  await db.insert(meta).values({ key, value: JSON.stringify(parsed.data) }).onConflictDoNothing();
  return { copy: parsed.data, hash, cached: false };
}
