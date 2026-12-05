/**
 * Mobile gate (brief §11) against a running server (BASE_URL): at 390×664 and 390×844 no page scrolls
 * sideways, every visible block-level tap target (a skip link hidden until focus excepted) is at least 44px tall, and on `/` message 1 with both buttons sits
 * on the first screen. Saves screenshots to docs/screens/mobile/ for a person to look at.
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import type { Browser, Page } from "puppeteer-core";
import { sourceMarketConfig } from "@/markets/config";

const puppeteer = createRequire(import.meta.url)("puppeteer-core") as typeof import("puppeteer-core");
const BASE = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const OUT = "docs/screens/mobile";
const CHROME = process.env.CHROME_PATH ?? ["/usr/bin/google-chrome", "/opt/pw-browsers/chromium"].find((p) => fs.existsSync(p));
const SIZES = [664, 844];
const prefix = sourceMarketConfig().pathPrefix.slice(1);

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? `  ${detail}` : ""}`);
  if (!ok) failed++;
};

async function audit(page: Page, name: string, h: number) {
  const r = await page.evaluate(() => {
    const small = [...document.querySelectorAll<HTMLElement>("a[href], button, input, select, summary")]
      .filter((el) => {
        const cs = getComputedStyle(el);
        const b = el.getBoundingClientRect();
        return cs.display !== "inline" && cs.visibility !== "hidden" && b.width > 2 && b.height > 2 && b.height < 44 && !el.closest("[aria-hidden=true]");
      })
      .map((el) => `${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 24)}" ${Math.round(el.getBoundingClientRect().height)}px`);
    return { sw: document.documentElement.scrollWidth, small };
  });
  check(`${name} @390×${h}: no sideways scroll`, r.sw <= 390, `scrollWidth ${r.sw}`);
  check(`${name} @390×${h}: taps ≥ 44px`, r.small.length === 0, r.small.slice(0, 4).join("; "));
}

async function shot(page: Page, name: string, h: number, full = true) {
  if (h !== 844 && name !== "home") return;
  await page.evaluate("window.scrollTo(0, 0)");
  await new Promise((r) => setTimeout(r, 300));
  await page.screenshot({ path: `${OUT}/${name}-${h}.png`, fullPage: full });
}

async function open(browser: Browser, h: number, path: string) {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await page.evaluateOnNewDocument("globalThis.__name = (f) => f"); // tsx keepNames helper, absent in the page
  await page.goto(`${BASE}${path}`, { waitUntil: "load" });
  await page.waitForNetworkIdle({ idleTime: 500, timeout: 8000 }).catch(() => {}); // a moment may keep a stream open
  await new Promise((r) => setTimeout(r, 600)); // the hero's entrance
  return page;
}

fs.mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({ executablePath: CHROME, args: ["--no-sandbox"], headless: true });
try {
  for (const h of SIZES) {
    let page = await open(browser, h, "/");
    const acts = await page.evaluate(() => document.querySelector(".hero .chan__acts")?.getBoundingClientRect().bottom ?? Infinity);
    check(`home @390×${h}: message 1 and both buttons on the first screen`, acts <= h, `buttons end at ${Math.round(acts)}`);
    await audit(page, "home", h);
    await shot(page, "home", h, false);
    await page.close();

    page = await open(browser, h, "/pasti");
    await audit(page, "pasti", h);
    await shot(page, "pasti", h);
    await page.close();

    page = await open(browser, h, "/kanal/1?arm=hand");
    await page.evaluate(`document.querySelector("[data-tour=task1-hand-run]").click()`); // main world: see open()
    await page.waitForSelector("[data-tour=task1-hand-result]", { timeout: 60_000 });
    await audit(page, "task1", h);
    await shot(page, "task1", h);
    await page.close();

    page = await open(browser, h, "/rentgen");
    await page.evaluate(`document.querySelector("[data-tour=rentgen-toggle]").click()`);
    await page.waitForSelector("[data-tour=rentgen-raw]");
    await audit(page, "rentgen", h);
    await shot(page, "rentgen", h, false);
    await page.close();

    page = await open(browser, h, "/kanal/2");
    await page.evaluate(`document.querySelector("[data-tour=task2-fence-run]").click()`);
    await page.waitForSelector("[data-tour=task2-fence-result]", { timeout: 60_000 });
    await audit(page, "task2", h);
    await shot(page, "task2", h);
    await page.close();

    page = await open(browser, h, "/kanal/3");
    await page.evaluate(`document.querySelector("[data-tour=task3-hand-run]").click()`);
    await page.waitForSelector("[data-tour=task3-hand-result]", { timeout: 60_000 });
    await audit(page, "task3", h);
    await shot(page, "task3", h);
    await page.close();

    page = await open(browser, h, `/go/${prefix}-jf-labrador?fbclid=mobile-check`);
    await audit(page, "lander", h);
    await shot(page, "lander", h);
    const href = await page.evaluate(() => document.querySelector<HTMLAnchorElement>(".l-cta a")?.href ?? "");
    await page.close();

    page = await open(browser, h, `/checkout${new URL(href).search}`);
    await audit(page, "checkout", h);
    await shot(page, "checkout", h);
    await page.close();

    page = await open(browser, h, "/ni-take-strani");
    await audit(page, "error", h);
    await shot(page, "error", h);
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(failed ? `check:mobile: ${failed} failed` : `check:mobile: all passed, screenshots in ${OUT}`);
process.exit(failed ? 1 : 0);
