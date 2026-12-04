import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadMarketConfigs } from "@/markets/config";

const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

describe("architecture", () => {
  it("has no market code literal in src/ outside config, fixtures and tests", () => {
    const codes = loadMarketConfigs().flatMap((m) => [m.code, m.code.toLowerCase(), m.pathPrefix, m.locale]);
    const files = walk("src").filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\.ts$/.test(f) && !f.includes(`${path.sep}fixtures${path.sep}`));
    const hits: string[] = [];
    for (const f of files) {
      const text = fs.readFileSync(f, "utf8");
      for (const c of codes) {
        const re = new RegExp(`["']${c.replace(/[/-]/g, "\\$&")}["']`);
        if (re.test(text)) hits.push(`${f}: ${c}`);
      }
    }
    expect(hits).toEqual([]);
  });
  it("never calls parseFloat on anything in src/", () => {
    const files = walk("src").filter((f) => /\.(ts|tsx)$/.test(f) && !f.endsWith(".test.ts"));
    expect(files.filter((f) => /parseFloat\(/.test(fs.readFileSync(f, "utf8")))).toEqual([]);
  });
});
