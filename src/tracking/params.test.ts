import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { mergeRawQuery, rawQuery } from "./params";

// Awkward but legal raw query pieces: percent-escapes, '+', unicode escapes, '=' inside values, empties.
const piece = fc.stringMatching(/^(?:[A-Za-z0-9._~-]|%[0-9A-F]{2}|\+|=)*$/);
const key = fc.stringMatching(/^[a-z][a-z0-9_]{0,8}$/);
const pairs = fc.uniqueArray(fc.tuple(key, piece), { selector: ([k]) => k, maxLength: 8 });

describe("mergeRawQuery", () => {
  it("keeps every incoming pair byte for byte", () => {
    fc.assert(fc.property(pairs, pairs, (target, incoming) => {
      const q = mergeRawQuery(target.map(([k, v]) => `${k}=${v}`).join("&"), incoming.map(([k, v]) => `${k}=${v}`).join("&"));
      const out = q.slice(1).split("&");
      return incoming.every(([k, v]) => out.includes(`${k}=${v}`));
    }));
  });
  it("compares keys decoded, so an encoded twin of our token key cannot shadow it", () => {
    expect(mergeRawQuery("?%6Fvc=forged&a=%2F", "ovc=ours")).toBe("?a=%2F&ovc=ours");
    expect(mergeRawQuery("?utm+source=x", "utm%20source=y")).toBe("?utm%20source=y");
  });
  it("reads the raw query without the fragment", () => {
    expect(rawQuery("http://x/a?b=%2F+c#frag")).toBe("?b=%2F+c");
  });
});
