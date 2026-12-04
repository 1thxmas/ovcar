import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

/** The TSL copy blocks, in page order. */
export const COPY_KEYS = ["headline", "lede", "breed_body", "benefit_1", "benefit_2", "benefit_3", "cta"] as const;
export const BREED_BODY_MAX_WORDS = 60;

export const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length;

export const BreedCopy = z
  .object({
    headline: z.string().min(1),
    lede: z.string().min(1),
    breed_body: z.string().min(1).refine((s) => wordCount(s) <= BREED_BODY_MAX_WORDS, `breed_body over ${BREED_BODY_MAX_WORDS} words`),
    benefit_1: z.string().min(1),
    benefit_2: z.string().min(1),
    benefit_3: z.string().min(1),
    cta: z.string().min(1),
  })
  .strict();
export type BreedCopy = z.infer<typeof BreedCopy>;

export const CopyFixture = z.record(z.string().regex(/^[A-Z]{3}$/), BreedCopy);

export const Breed = z.object({
  code: z.string().regex(/^[A-Z]{3}$/),
  slug: z.string().regex(/^[a-z0-9-]+$/),
  names: z.record(z.string(), z.string().min(1)),
  size: z.string(),
});
export type Breed = z.infer<typeof Breed>;

const read = (p: string) => JSON.parse(fs.readFileSync(path.join(process.cwd(), p), "utf8")) as unknown;

export const readBreeds = (): Breed[] => z.array(Breed).parse(read("fixtures/breeds.json"));

export const copyFixturePath = (product: string, locale: string) => `fixtures/copy/${product}.${locale}.json`;

/** Breed copy written in this repo, keyed by breed code (brief §10: the fixture provider reads it). */
export function readCopyFixture(product: string, locale: string): Record<string, BreedCopy> {
  return CopyFixture.parse(read(copyFixturePath(product, locale)));
}

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Breed lander slug, e.g. product "Gelenk-Fit" + breed "labrador" → "gelenk-fit-labrador". */
export const breedLanderSlug = (productName: string, breedSlug: string) => `${slugify(productName)}-${breedSlug}`;

/** Breed funnel slug: market path without the slash, product code, breed slug. */
export const breedFunnelSlug = (pathPrefix: string, productCode: string, breedSlug: string) =>
  `${pathPrefix.replace(/^\//, "")}-${productCode.toLowerCase()}-${breedSlug}`;
