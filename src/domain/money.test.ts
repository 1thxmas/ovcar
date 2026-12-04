import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { formatMoney, parseDecimal, vatFromGross } from "./money";

describe("money", () => {
  it("parses vendor decimal strings to minor units without floats", () => {
    expect(parseDecimal("12.34")).toBe(1234);
    expect(parseDecimal("0.1")).toBe(10);
    expect(parseDecimal("1234")).toBe(123400);
    expect(parseDecimal("-0.50")).toBe(-50);
    expect(parseDecimal("19.995")).toBe(2000);
    expect(parseDecimal("0.29")).toBe(29); // parseFloat("0.29") * 100 = 28.999999999999996
    expect(() => parseDecimal("1,5")).toThrow();
    expect(() => parseDecimal("1e3")).toThrow();
  });
  it("splits VAT so net + vat equals gross", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 10_000_000 }), fc.integer({ min: 0, max: 2700 }), (gross, bp) => {
        const { netMinor, vatMinor } = vatFromGross(gross, bp);
        return netMinor + vatMinor === gross && vatMinor >= 0;
      }),
    );
  });
  it("formats in the market's locale", () => {
    expect(formatMoney(3490, "EUR", "de-DE").replace(/\s/g, " ")).toBe("34,90 €");
    expect(formatMoney(3990, "CHF", "de-CH").replace(/\s/g, " ")).toBe("CHF 39.90");
  });
});
