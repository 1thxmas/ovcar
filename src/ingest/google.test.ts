import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { repoPath } from "@/repo-path";
import { googleClickId, matchGoogleClick, microsToMinor, normalizeGoogleRow, parseClickView, parseGoogleAdReport, GoogleAdRow } from "./google";
import { MetaInsightsRow, normalizeRow, type MetaDay } from "./meta";

const fixture = (name: string) => JSON.parse(fs.readFileSync(repoPath("fixtures/google", name), "utf8")) as { response: unknown };

describe("Google Ads report parser", () => {
  const rows = parseGoogleAdReport(fixture("ad-report.json").response);

  it("reads every batch of a searchStream response", () => {
    expect(rows).toHaveLength(3);
    expect(rows.map((r) => `${r.adId}@${r.date}`)).toEqual(["700000000001@2026-11-20", "700000000002@2026-11-20", "700000000001@2026-11-21"]);
  });

  it("maps to exactly the MetaDay shape the Meta ingest produces", () => {
    const meta = normalizeRow(
      MetaInsightsRow.parse({
        account_id: "1", account_currency: "EUR", campaign_id: "2", campaign_name: "c", adset_id: "3", adset_name: "s", ad_id: "4", ad_name: "n",
        date_start: "2026-11-20", date_stop: "2026-11-20", spend: "1", impressions: "1", clicks: "1",
      }),
    );
    const keys = (d: MetaDay) => Object.keys(d).sort();
    for (const r of rows) {
      expect(keys(r)).toEqual(keys(meta));
      expect(Object.keys(r.purchases).sort()).toEqual(Object.keys(meta.purchases).sort());
    }
    expect(rows[0]).toEqual({
      adId: "700000000001",
      adName: "AT: JF - RSA - ALL - S001 - H01 - AB - V1",
      adsetId: "150000000001",
      campaignId: "21000000001",
      campaignName: "jf-search",
      accountId: "4810000001",
      currency: "EUR",
      date: "2026-11-20",
      spendMinor: 1234,
      impressions: 1000,
      clicks: 42,
      inlineLinkClicks: 42,
      landingPageViews: 0,
      purchases: { total: 3, click7d: 3, view1d: 1 },
      purchaseValueMinor: { total: 9990, click7d: 9990, view1d: 0 },
    });
  });

  it("keeps money integer: micros round half away from zero, values go through parseDecimal", () => {
    expect(microsToMinor("12340000", "EUR")).toBe(1234);
    expect(microsToMinor("1234567", "EUR")).toBe(123);
    expect(microsToMinor("5005000", "EUR")).toBe(501);
    expect(microsToMinor("4999", "EUR")).toBe(0);
    expect(microsToMinor("5000", "EUR")).toBe(1);
    expect(() => microsToMinor("1.5", "EUR")).toThrow();
    expect(() => microsToMinor("1000000", "XXX")).toThrow(/currency/);
    expect(rows[1]!.spendMinor).toBe(123);
    expect(rows[1]!.purchaseValueMinor.total).toBe(8325);
    for (const r of rows) for (const n of [r.spendMinor, r.purchaseValueMinor.total]) expect(Number.isSafeInteger(n)).toBe(true);
  });

  it("rounds fractional data-driven conversions to a whole count", () => {
    expect(rows[1]!.purchases.total).toBe(3); // 2.5 half-up
  });

  it("treats proto3-omitted metrics as zero, not as missing data", () => {
    expect(rows[2]!).toMatchObject({ spendMinor: 501, impressions: 120, clicks: 0, purchases: { total: 0, click7d: 0, view1d: 0 }, purchaseValueMinor: { total: 0 } });
  });

  it("accepts an empty stream and a batch without results", () => {
    expect(parseGoogleAdReport([])).toEqual([]);
    expect(parseGoogleAdReport([{ fieldMask: "x", requestId: "r" }])).toEqual([]);
  });

  it("rejects malformed vendor numbers instead of guessing", () => {
    const base = GoogleAdRow.parse((fixture("ad-report.json").response as { results: unknown[] }[])[0]!.results[0]);
    expect(() => normalizeGoogleRow({ ...base, metrics: { conversionsValue: 1e-7 } })).toThrow(/plain decimal/);
    expect(() => parseGoogleAdReport([{ results: [{ ...base, metrics: { costMicros: 12.5 } }] }])).toThrow();
  });
});

describe("Google click ids", () => {
  it("keeps exactly one id, gclid first, then gbraid, then wbraid", () => {
    expect(googleClickId({ gclid: "Cj0KCQabc", gbraid: "0AAAAAabc", wbraid: "CjkKabc" })).toEqual({ kind: "gclid", value: "Cj0KCQabc" });
    expect(googleClickId({ gclid: null, gbraid: "0AAAAAabc", wbraid: "CjkKabc" })).toEqual({ kind: "gbraid", value: "0AAAAAabc" });
    expect(googleClickId({ wbraid: "CjkKabc" })).toEqual({ kind: "wbraid", value: "CjkKabc" });
    expect(googleClickId({})).toBeNull();
  });

  it("ignores empty and malformed values rather than forwarding them", () => {
    expect(googleClickId({ gclid: "", gbraid: "  ", wbraid: "CjkKabc" })).toEqual({ kind: "wbraid", value: "CjkKabc" });
    expect(googleClickId({ gclid: "abc<script>", gbraid: "0AAAAAabc" })).toEqual({ kind: "gbraid", value: "0AAAAAabc" });
    expect(googleClickId({ gclid: "x" })).toBeNull();
  });

  const index = parseClickView(fixture("click-view.json").response);

  it("indexes click_view by gclid to its ad", () => {
    expect(index.size).toBe(2);
    expect(index.get("Cj0KCQiAfixture002")).toEqual({ adId: "700000000002", adsetId: "150000000001", campaignId: "21000000001", date: "2026-11-20" });
  });

  it("joins a gclid click to its ad and never joins gbraid/wbraid below aggregate", () => {
    expect(matchGoogleClick({ gclid: "Cj0KCQiAfixture001", gbraid: "0AAAAAx1" }, index)).toMatchObject({ level: "ad", ad: { adId: "700000000001" } });
    expect(matchGoogleClick({ gbraid: "0AAAAAx1", wbraid: "CjkKx1" }, index)).toEqual({ level: "aggregate", id: { kind: "gbraid", value: "0AAAAAx1" } });
    expect(matchGoogleClick({ wbraid: "CjkKx1" }, index)).toEqual({ level: "aggregate", id: { kind: "wbraid", value: "CjkKx1" } });
    expect(matchGoogleClick({ gclid: "Cj0KCQunknown" }, index)).toEqual({ level: "unmatched", id: { kind: "gclid", value: "Cj0KCQunknown" } });
    expect(matchGoogleClick({ gclid: null }, index)).toEqual({ level: "none" });
  });

  it("rejects a click_view row whose ad group disagrees with its ad resource", () => {
    const bad = structuredClone(fixture("click-view.json").response) as { results: { adGroup: { id: string } }[] }[];
    bad[0]!.results[0]!.adGroup.id = "999";
    expect(() => parseClickView(bad)).toThrow(/mismatch/);
  });
});
