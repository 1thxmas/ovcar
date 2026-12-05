/**
 * Tour acceptance (brief §7): a headless run at 390×664 against BASE_URL on a warm database completes
 * in under 100 s and saves one screenshot per step to docs/screens/tour/.
 */
import fs from "node:fs";
import { createRequire } from "node:module";

const puppeteer = createRequire(import.meta.url)("puppeteer-core") as typeof import("puppeteer-core");
const BASE = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const OUT = "docs/screens/tour";
const CHROME = process.env.CHROME_PATH ?? ["/usr/bin/google-chrome", "/opt/pw-browsers/chromium"].find((p) => fs.existsSync(p));
const LIMIT_MS = 100_000;

type Tour = { i: number; total: number; status: string } | null;

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 664, deviceScaleFactor: 1 });
  const t0 = Date.now();
  await page.goto(`${BASE}/kanal/1?tour=1`, { waitUntil: "load" });
  let last = "";
  let state: Tour = null;
  while (Date.now() - t0 < LIMIT_MS) {
    state = await page.evaluate("window.__tour ?? null").catch(() => null) as Tour;
    const key = state ? `${state.i}:${state.status}` : "";
    if (state && key !== last) {
      last = key;
      if (state.status === "running") await new Promise((r) => setTimeout(r, 1200)); // let the caption settle
      const name = `${String(state.i + 1).padStart(2, "0")}-${state.status}.png`;
      await page.screenshot({ path: `${OUT}/${name}` }).catch(() => {});
      console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s  step ${state.i + 1}/${state.total} ${state.status}`);
      if (state.status === "done" || state.status === "failed") break;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  const s = (Date.now() - t0) / 1000;
  await browser.close();
  const ok = state?.status === "done" && s * 1000 < LIMIT_MS;
  console.log(`${ok ? "ok  " : "FAIL"} tour ${state?.status ?? "never started"} in ${s.toFixed(1)} s (limit ${LIMIT_MS / 1000} s)`);
  process.exit(ok ? 0 : 1);
}

void main();
