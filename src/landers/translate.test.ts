import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { task3Configs, task3Target } from "@/jobs/task3";
import { testDb } from "../../tests/helpers";
import { readBreeds, readCopyFixture } from "./copy";
import { languageOf, lintConfig } from "./lint";
import { checkTranslation, fixtureTranslationProvider, readGlossary, translateLanders, type TranslationProvider, type TranslationRequest } from "./translate";

// Market-agnostic: runs against whichever translated market config exists; skipped before there is one.
const target = task3Target();

describe.runIf(target)("translation pipeline", () => {
  if (!target) return;
  const { target: t, source: s } = task3Configs(target.code);
  const product = t.launchScope.products[0] ?? "";
  const sourceCopy = readCopyFixture(product, s.locale);
  const glossary = readGlossary(s.locale, t.locale);
  const reqOf = (breed: string): TranslationRequest => ({
    sourceLocale: s.locale,
    targetLocale: t.locale,
    ref: { product, breed },
    blocks: sourceCopy[breed] ?? {},
    glossary,
  });
  const translated = async (breed: string) => (await fixtureTranslationProvider.translate("", reqOf(breed))) as Record<string, string>;
  const first = readBreeds()[0]?.code ?? "";

  it("accepts every fixture translation: placeholders, glossary, residue, claims, length", async () => {
    for (const b of readBreeds()) expect(checkTranslation(reqOf(b.code), await translated(b.code)), b.code).toEqual([]);
  });

  it("catches a placeholder the translation dropped", async () => {
    const out = await translated(first);
    const lede = out.lede ?? "";
    expect(lede).toMatch(/\{\{price:/);
    const issues = checkTranslation(reqOf(first), { ...out, lede: lede.replace(/\{\{price:[^}]*\}\}/, "") });
    expect(issues).toContainEqual(expect.objectContaining({ key: "lede", kind: "placeholder" }));
  });

  it("catches source-language residue: an untranslated block", async () => {
    const out = await translated(first);
    const issues = checkTranslation(reqOf(first), { ...out, benefit_1: sourceCopy[first]?.benefit_1 ?? "" });
    expect(issues.filter((i) => i.key === "benefit_1").map((i) => i.kind)).toContain("residue");
  });

  it("catches a missing glossary term and a claim in the target language", async () => {
    const out = await translated(first);
    const [from, to] = glossary.terms.find(([f]) => (sourceCopy[first]?.breed_body ?? "").toLowerCase().includes(f.toLowerCase())) ?? ["", ""];
    expect(from).not.toBe("");
    const body = (out.breed_body ?? "").replace(new RegExp(to, "gi"), "x");
    const claims = checkTranslation(reqOf(first), { ...out, breed_body: body });
    expect(claims).toContainEqual(expect.objectContaining({ key: "breed_body", kind: "glossary" }));
    // A claim stem from config/copy-lint.json for the target language.
    const stem = lintConfig().claims[languageOf(t.locale)]?.[0] ?? "";
    expect(stem).not.toBe("");
    expect(checkTranslation(reqOf(first), { ...out, cta: `${out.cta}, ${stem}` })).toContainEqual(expect.objectContaining({ key: "cta", kind: "claim" }));
  });

  it("caches by content hash and never caches a rejected translation", async () => {
    const db = await testDb();
    let calls = 0;
    const counting: TranslationProvider = {
      ...fixtureTranslationProvider,
      name: `fixture-test-${randomUUID().slice(0, 8)}`,
      translate: async (p, r) => (calls++, fixtureTranslationProvider.translate(p, r)),
    };
    const reqs = readBreeds().slice(0, 3).map((b) => reqOf(b.code));
    expect((await translateLanders(db, counting, reqs)).every((x) => !x.cached && x.issues.length === 0)).toBe(true);
    expect((await translateLanders(db, counting, reqs)).every((x) => x.cached)).toBe(true);
    expect(calls).toBe(3);
    const broken: TranslationProvider = { ...counting, name: `broken-${randomUUID().slice(0, 8)}`, translate: async () => reqs[0]?.blocks };
    const a = await translateLanders(db, broken, [reqs[0]!]);
    const b = await translateLanders(db, broken, [reqs[0]!]);
    expect(a[0]?.issues.length).toBeGreaterThan(0);
    expect(b[0]?.cached).toBe(false);
  });
});
