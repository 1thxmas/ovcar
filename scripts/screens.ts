/**
 * Captures every screen (the nav, the footer links and the README walkthrough) at 390 and 1440 wide
 * against a running server (BASE_URL) into docs/screens/all/, and writes docs/screens/all/index.md.
 * It only clicks result buttons whose effect is idempotent (the same ones check:mobile clicks): no reset,
 * no fenced Task 1 job, no fenced Task 3 (that would leave Italy as a draft), no trap runs.
 * A screen that does not answer 200 is listed in the index as missing rather than failing the run.
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import type { Browser, Page } from "puppeteer-core";
import { sourceMarketConfig } from "@/markets/config";

const puppeteer = createRequire(import.meta.url)("puppeteer-core") as typeof import("puppeteer-core");
const BASE = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const OUT = "docs/screens/all";
const CHROME = process.env.CHROME_PATH ?? ["/usr/bin/google-chrome", "/opt/pw-browsers/chromium"].find((p) => fs.existsSync(p));
const WIDTHS = [390, 1440] as const;
const prefix = sourceMarketConfig().pathPrefix.slice(1);

type Screen = {
  name: string;
  what: string;
  path: string | ((ctx: Ctx) => string | null);
  click?: string; // data-tour value of a result button to click first
  wait?: string; // data-tour value to wait for after the click
};
type Ctx = { checkoutSearch?: string };

const SCREENS: Screen[] = [
  { name: "home", what: "Home: the job and message 1 of the channel", path: "/" },
  { name: "kanal", what: "Kanal: the three requests", path: "/kanal" },
  { name: "task1", what: "Task 1, 25 breed landers (both arms, before running)", path: "/kanal/1" },
  { name: "task1-hand", what: "Task 1 by hand, result of Naredi na roke", path: "/kanal/1?arm=hand", click: "task1-hand-run", wait: "task1-hand-result" },
  { name: "task2", what: "Task 2, discount for new customers", path: "/kanal/2" },
  { name: "task2-fence", what: "Task 2 fenced, result", path: "/kanal/2", click: "task2-fence-run", wait: "task2-fence-result" },
  { name: "task3", what: "Task 3, open Italy", path: "/kanal/3" },
  { name: "task3-hand", what: "Task 3 by hand, audit of the translated German landers", path: "/kanal/3", click: "task3-hand-run", wait: "task3-hand-result" },
  { name: "pasti", what: "Pasti: nine ways a click gets lost", path: "/pasti" },
  { name: "rentgen", what: "Rentgen, marketer view", path: "/rentgen" },
  { name: "rentgen-raw", what: "Rentgen, raw view", path: "/rentgen", click: "rentgen-toggle", wait: "rentgen-raw" },
  { name: "obiski", what: "Obiski: your own click", path: "/obiski" },
  { name: "prva-dva-tedna", what: "Prva dva tedna (footer)", path: "/prva-dva-tedna" },
  { name: "how", what: "How it was built", path: "/how" },
  { name: "lander", what: `Lander via /go (ad click, ${prefix.toUpperCase()} labrador)`, path: `/go/${prefix}-jf-labrador?fbclid=screens` },
  { name: "checkout", what: "Checkout from the lander's order button", path: (c) => (c.checkoutSearch == null ? null : `/checkout${c.checkoutSearch}`) },
  { name: "legal", what: `Legal page (${prefix} Impressum)`, path: `/${prefix}/legal/impressum` },
  { name: "not-found", what: "404 page", path: "/ni-take-strani" },
];

async function open(browser: Browser, w: number, path: string): Promise<{ page: Page; status: number }> {
  const page = await browser.newPage();
  const mobile = w < 800;
  await page.setViewport({ width: w, height: mobile ? 844 : 900, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
  await page.evaluateOnNewDocument("globalThis.__name = (f) => f"); // tsx keepNames helper, absent in the page
  const res = await page.goto(`${BASE}${path}`, { waitUntil: "load" });
  await page.waitForNetworkIdle({ idleTime: 500, timeout: 8000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 600)); // the hero's entrance
  return { page, status: res?.status() ?? 0 };
}

const rows: string[] = [];
fs.mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({ executablePath: CHROME, args: ["--no-sandbox"], headless: true });
const ctx: Ctx = {};
let missing = 0;
try {
  for (const s of SCREENS) {
    const path = typeof s.path === "string" ? s.path : s.path(ctx);
    const cells: string[] = [];
    for (const w of WIDTHS) {
      const file = `${s.name}-${w}.png`;
      if (path == null) { cells.push("missing (no source link)"); missing++; continue; }
      const { page, status } = await open(browser, w, path);
      try {
        if (status !== 200 && status !== 304 && s.name !== "not-found") {
          cells.push(`missing (HTTP ${status})`);
          missing++;
          console.log(`skip ${s.name}@${w}: HTTP ${status}`);
          continue;
        }
        if (s.click) {
          await page.evaluate(`document.querySelector("[data-tour=${s.click}]").click()`); // main world
          await page.waitForSelector(`[data-tour=${s.wait}]`, { timeout: 60_000 });
          await new Promise((r) => setTimeout(r, 400));
        }
        if (s.name === "lander" && ctx.checkoutSearch == null) {
          const href = await page.evaluate(() => document.querySelector<HTMLAnchorElement>(".l-cta a")?.href ?? "");
          if (href) ctx.checkoutSearch = new URL(href).search;
        }
        await page.evaluate("window.scrollTo(0, 0)");
        await new Promise((r) => setTimeout(r, 300));
        await page.screenshot({ path: `${OUT}/${file}`, fullPage: true });
        cells.push(`[${file}](${file})`);
        console.log(`ok   ${s.name}@${w}`);
      } catch (e) {
        cells.push(`missing (${((e as Error).message.split("\n")[0] ?? "").slice(0, 60)})`);
        missing++;
        console.log(`FAIL ${s.name}@${w}: ${(e as Error).message.split("\n")[0]}`);
      } finally {
        await page.close();
      }
    }
    const shown = path == null ? "(from lander)" : `\`${path.replace(/\?.*$/, (q) => (s.name === "checkout" ? "?…" : q))}\``;
    rows.push(`| ${s.what} | ${shown} | ${cells.join(" | ")} |`);
  }
} finally {
  await browser.close();
}

const index = `# All screens

Captured by \`pnpm screens\` (scripts/screens.ts) against ${BASE} on ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC.
Full-page PNGs at 390 (phone, 390×844 viewport) and 1440 (desktop, 1440×900 viewport). Result screens are
taken after clicking the result button named in the brief walkthrough; nothing that resets shared state
or runs a fenced job is clicked, so Task 1 and Task 3 fenced results are not shown here.

| Screen | Path | 390 | 1440 |
|---|---|---|---|
${rows.join("\n")}
`;
fs.writeFileSync(`${OUT}/index.md`, index);
console.log(`screens: ${SCREENS.length * WIDTHS.length - missing} captured, ${missing} missing, index in ${OUT}/index.md`);
