import { describe, expect, it } from "vitest";
import { loadProducts, sourceMarketConfig } from "@/markets/config";
import { BREED_BODY_MAX_WORDS, COPY_KEYS, readBreeds, readCopyFixture, wordCount } from "./copy";
import { lintBlocks, lintCopy } from "./lint";

const locale = sourceMarketConfig().locale;
const kinds = (text: string) => lintCopy(text, locale).map((i) => `${i.kind}:${i.match}`);

describe("copy lint", () => {
  it("flags medical claim words from the per-language list in config", () => {
    expect(kinds("Gelenk-Fit heilt die Hüfte und lindert Schmerzen.")).toEqual(["claim:heilt", "claim:lindert", "claim:Schmerzen"]);
    expect(kinds("Beugt Arthrose vor und verhindert Entzündungen.")).toEqual(["claim:verhindert", "claim:Arthrose", "claim:Entzündungen"]);
    expect(kinds("Unterstützt die Beweglichkeit und pflegt die Gelenke.")).toEqual([]);
  });

  it("flags price literals: currency next to digits, decimal prices", () => {
    expect(kinds("Nur 34,90 € pro Dose")).toContain("price_literal:34,90 €");
    expect(kinds("CHF 39.90 im Angebot")).toContain("price_literal:CHF 39.90");
    expect(kinds("ab 35 Euro")).toContain("price_literal:35 Euro");
    expect(kinds("nur 29,- statt mehr")).toContain("price_literal:29,-");
    expect(kinds("Dosierung für 3 Dosen und Hunde ab 40 Kilo")).toEqual([]);
  });

  it("knows only price tokens of real products", () => {
    const [p] = loadProducts();
    expect(kinds(`Ab {{price:${p!.code}:1}} pro Dose`)).toEqual([]);
    expect(kinds("Ab {{price:XX:1}} und {{breed_name}} und {{ offen")).toEqual(["unknown_token:{{price:XX:1}}", "unknown_token:{{breed_name}}", "unknown_token:{{"]);
  });

  it.each(["JF", "SV"])("the %s fixtures cover all 25 breeds, lint clean, breed body ≤ 60 words", (product) => {
    const copy = readCopyFixture(product, locale);
    const breeds = readBreeds();
    expect(Object.keys(copy).sort()).toEqual(breeds.map((b) => b.code).sort());
    for (const b of breeds) {
      const blocks = copy[b.code]!;
      expect(Object.keys(blocks)).toEqual([...COPY_KEYS]);
      expect(wordCount(blocks.breed_body)).toBeLessThanOrEqual(BREED_BODY_MAX_WORDS);
      expect(lintBlocks(blocks, locale), b.code).toEqual([]);
      expect(blocks.lede).toContain(`{{price:${product}:1}}`);
    }
  });
});
