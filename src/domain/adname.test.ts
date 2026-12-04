import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { buildAdName, lintAdNames, parseAdName, type AdNameParts } from "./adname";

const vocab = { markets: ["DE", "AT"], products: ["JF", "RU", "SV"], types: ["TSL"], breeds: ["LAB", "BOR"] };
const parts = fc.record<AdNameParts>({
  market: fc.constantFrom(...vocab.markets),
  product: fc.constantFrom(...vocab.products),
  type: fc.constantFrom(...vocab.types),
  breed: fc.constantFrom("ALL", ...vocab.breeds),
  script: fc.integer({ min: 0, max: 999 }),
  hook: fc.integer({ min: 0, max: 99 }),
  editor: fc.stringMatching(/^[A-Z]{2}$/),
  version: fc.integer({ min: 0, max: 99 }),
});

describe("ad-name grammar", () => {
  it("round-trips: parse(build(p)) === p", () => {
    fc.assert(fc.property(parts, (p) => {
      const r = parseAdName(buildAdName(p), vocab);
      return r.ok && JSON.stringify(r.parts) === JSON.stringify(p);
    }));
  });
  it("names an en dash with its code point and suggests the fix", () => {
    const r = parseAdName("DE: JF – TSL - LAB - S014 - H03 - AB - V2", vocab);
    expect(r).toMatchObject({ ok: false, reason: expect.stringContaining("U+2013"), suggestion: "DE: JF - TSL - LAB - S014 - H03 - AB - V2" });
  });
  it("rejects an unknown product code with the known list", () => {
    expect(lintAdNames(["DE: GF - TSL - LAB - S014 - H03 - AB - V2"], vocab)[0]?.reason).toContain('unknown product code "GF"');
  });
});
