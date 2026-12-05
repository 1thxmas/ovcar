"use client";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AdRaw, RentgenAdDetail, RentgenOverview } from "@/rentgen/view";
import { sl } from "@/messages/sl";

const t = sl.rentgen;
const TABLE = "w-full text-left text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2 [&_th]:font-medium";
const num = (n: number) => new Intl.NumberFormat("sl-SI").format(n);
const ratioFmt = (x: number | null) => (x === null ? "—" : x.toFixed(2).replace(".", ","));

function Section({ id, title, lead, children }: { id: string; title: string; lead?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="flex scroll-mt-20 flex-col gap-3" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="t-h3">{title}</h2>
      {lead && <p className="max-w-[60ch] text-muted-foreground">{lead}</p>}
      {children}
    </section>
  );
}

const Scroll = ({ children, min = 560 }: { children: React.ReactNode; min?: number }) => (
  <div className="flex flex-col gap-1">
    <p className="text-[13px] text-muted-foreground md:hidden" aria-hidden="true">{t.scrollHint}</p>
    <div className="overflow-x-auto border border-border"><div style={{ minWidth: min }}>{children}</div></div>
  </div>
);

function Tokens({ ad }: { ad: AdRaw }) {
  const p = ad.nameTokens;
  return (
    <span className="flex flex-col gap-1">
      <span className="break-all font-mono text-[13px]">{ad.adName}</span>
      {ad.names.length > 1 && <span className="text-[13px] text-muted-foreground">{t.renamed}: {ad.names.slice(0, -1).join(" → ")}</span>}
      {p.ok ? (
        <span className="flex flex-wrap gap-1">
          {Object.entries(p.parts).map(([k, v]) => <Badge key={k} tone="outline" title={k}>{String(v)}</Badge>)}
        </span>
      ) : (
        <span className="flex flex-wrap items-center gap-1"><Badge tone="bad">{t.wontParse}</Badge><span className="text-[13px] text-muted-foreground">{p.reason}</span></span>
      )}
    </span>
  );
}

/** Marketer view vs Rentgen: one toggle, client state; ?ad= opens on Rentgen with the ad's days. */
export function RentgenViews({ o, detail }: { o: RentgenOverview; detail: RentgenAdDetail | null }) {
  const [raw, setRaw] = useState(detail !== null);
  const money = (minor: number) => new Intl.NumberFormat("sl-SI", { style: "currency", currency: o.account.currency }).format(minor / 100);
  const whole = (units: number) => new Intl.NumberFormat("sl-SI", { style: "currency", currency: o.account.currency, maximumFractionDigits: 0 }).format(units);
  const adHref = (adId: string) => `/rentgen?m=${o.account.m}&ad=${adId}#oglas`;
  const s = o.store;
  const flagged = o.campaigns.filter((c) => c.mismatch);
  useEffect(() => { if (detail) document.getElementById("oglas")?.scrollIntoView({ block: "start" }); }, [detail]);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2 border-l-2 border-bad pl-4" data-tour="rentgen-verdict">
        <p className="text-lg font-medium tabular-nums">{t.verdict(num(s.platformPurchases), num(s.storeOrders), s.gap)}</p>
        {flagged.length > 0 && <p className="text-bad">{t.verdictValue(flagged.map((c) => c.campaignName).join(", "))}</p>}
        {!raw && <div><Button size="sm" onClick={() => { setRaw(true); requestAnimationFrame(() => document.getElementById("vrzel")?.scrollIntoView({ block: "start" })); }}>{t.openRentgen}</Button></div>}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label={t.title} className="flex gap-2">
          <Button variant={raw ? "secondary" : "primary"} size="sm" aria-pressed={!raw} onClick={() => setRaw(false)}>{t.view.marketer}</Button>
          <Button variant={raw ? "primary" : "secondary"} size="sm" aria-pressed={raw} onClick={() => setRaw(true)} data-tour="rentgen-toggle">{t.view.rentgen}</Button>
        </div>
        <p className="text-sm text-muted-foreground">{t.window}: {o.window.since} – {o.window.until} · {t.pulls}: {o.pulls.length}</p>
      </div>

      {!raw ? (
        <Section id="marketing" title={t.view.marketer}>
          <Scroll>
            <table className={TABLE}>
              <thead className="bg-surface"><tr><th>{t.cols.ad}</th><th className="text-right">{t.cols.spend}</th><th className="text-right">{t.cols.linkClicks}</th><th className="text-right">{t.cols.purchases}</th><th className="text-right">{t.cols.roas}</th></tr></thead>
              <tbody className="tabular-nums">
                {o.marketer.rows.map((r) => (
                  <tr key={r.adId ?? r.adName} className="border-t border-border">
                    <td className="break-all">{r.adName}</td><td className="text-right">{whole(r.spend)}</td><td className="text-right">{num(r.linkClicks)}</td><td className="text-right">{num(r.purchases)}</td><td className="text-right">{ratioFmt(r.roas)}</td>
                  </tr>
                ))}
                <tr className="border-t border-border-strong font-medium"><td>{t.total}</td><td className="text-right">{whole(o.marketer.total.spend)}</td><td className="text-right">{num(o.marketer.total.linkClicks)}</td><td className="text-right">{num(o.marketer.total.purchases)}</td><td className="text-right">{ratioFmt(o.marketer.total.roas)}</td></tr>
              </tbody>
            </table>
          </Scroll>
        </Section>
      ) : (
        <div className="flex flex-col gap-10" data-tour="rentgen-raw">
          <Section id="zahteva" title={t.requestH} lead={t.requestLead}>
            <pre className="whitespace-pre-wrap break-all border border-border bg-surface p-3 font-mono text-[13px] leading-6">
              {`GET ${o.pulls.at(-1)?.request.path ?? ""}\n`}
              {Object.entries(o.pulls.at(-1)?.request.params ?? {}).map(([k, v]) => `  ${k}=${v}\n`)}
            </pre>
            <p className="text-sm">{t.counted}: <code>{o.canonicalPurchaseAction}</code> · Graph {o.graphVersion} · {o.account.timezone}</p>
          </Section>

          <Section id="vrzel" title={t.gapH} lead={t.gapLead}>
            <dl className="facts max-w-xl tabular-nums">
              <dt>{t.gap.platform}</dt><dd className="text-right">{num(s.platformPurchases)}</dd>
              <dt>{t.gap.store}</dt><dd className="text-right">{num(s.storeOrders)}</dd>
              <dt className="border-t border-border-strong pt-2 font-medium">{t.gap.gap}</dt><dd className="border-t border-border-strong pt-2 text-right font-medium">{num(s.gap)}</dd>
              <dt className="pl-4">{t.gap.view}</dt><dd className="text-right">{num(s.viewThrough)}</dd>
              <dt className="pl-4">{t.gap.evidence}</dt><dd className="text-right">{num(s.evidenceWithoutClickId)}</dd>
              {s.unobservable >= 0 ? (
                <><dt className="pl-4">{t.gap.unobservable}</dt><dd className="text-right">{num(s.unobservable)}</dd></>
              ) : (
                <><dt className="pl-4">{t.gap.storeMore}</dt><dd className="text-right">{num(-s.unobservable)}</dd></>
              )}
            </dl>
            <p className="max-w-[60ch] text-sm text-muted-foreground">{t.unobservableNote}</p>
          </Section>

          <Section id="vrednost" title={t.valueH} lead={t.valueLead}>
            <Scroll min={640}>
              <table className={TABLE}>
                <thead className="bg-surface"><tr><th>{t.value.campaign}</th><th className="text-right">{t.value.spend}</th><th className="text-right">{t.value.reported}</th><th className="text-right">{t.value.store}</th><th className="text-right">{t.value.matched}</th><th className="text-right">{t.value.ratio}</th></tr></thead>
                <tbody className="tabular-nums">
                  {o.campaigns.map((c) => (
                    <tr key={c.campaignId} className="border-t border-border">
                      <td>{c.campaignName} <Badge tone={c.mismatch ? "bad" : "ok"}>{c.mismatch ? t.value.flag : t.value.ok}</Badge><span className="block font-mono text-[12px] text-muted-foreground">{c.campaignId}</span></td>
                      <td className="text-right">{money(c.spendMinor)}</td>
                      <td className="text-right">{money(c.reportedValueMinor)} <span className="text-muted-foreground">({num(c.reportedPurchases)})</span></td>
                      <td className="text-right">{money(c.storeValueMinor)} <span className="text-muted-foreground">({num(c.storeOrders)})</span></td>
                      <td className="text-right">{num(c.matched.days)}</td>
                      <td className="text-right">{c.ratioBp === null ? "—" : `${(c.ratioBp / 100).toFixed(1).replace(".", ",")} %`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Scroll>
          </Section>

          {detail ? <AdDetail d={detail} money={money} back={`/rentgen?m=${o.account.m}`} /> : null}

          <Section id="oglasi" title={t.adsH} lead={t.adsLead}>
            <Scroll min={900}>
              <table className={TABLE}>
                <thead className="bg-surface"><tr><th>{t.adCols.name}</th><th className="text-right">{t.adCols.spend}</th><th className="text-right">{t.adCols.restated}</th><th className="text-right">{t.adCols.clicks}</th><th className="text-right">{t.adCols.purchases}</th><th className="text-right">{t.adCols.value}</th><th className="text-right">{t.adCols.immature}</th></tr></thead>
                <tbody className="tabular-nums">
                  {o.ads.map((a) => (
                    <tr key={a.adId} className="border-t border-border align-top">
                      <td><a className="link" href={adHref(a.adId)}><Tokens ad={a} /></a></td>
                      <td className="text-right font-mono text-[13px]">{(a.spendMinor / 100).toFixed(2)}</td>
                      <td className="text-right">{a.restatedMinor ? money(a.restatedMinor) : "0"}</td>
                      <td className="text-right">{a.clicks.clicks} / {a.clicks.inlineLinkClicks} / {a.clicks.landingPageViews} / <b>{a.clicks.recorded}</b></td>
                      <td className="text-right">{a.purchases.click7d} / {a.purchases.view1d}</td>
                      <td className="text-right">{money(a.purchaseValueMinor.total)} / {money(a.storeValueMinor)}</td>
                      <td className="text-right">{a.immatureDays}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Scroll>
          </Section>
        </div>
      )}
    </div>
  );
}

function AdDetail({ d, money, back }: { d: RentgenAdDetail; money: (minor: number) => string; back: string }) {
  return (
    <section id="oglas" className="flex flex-col gap-3 border border-border-strong p-4 md:p-6" aria-labelledby="oglas-h">
      <h2 id="oglas-h" className="t-h3">{t.detailH}</h2>
      <Tokens ad={d.ad} />
      <p className="text-sm"><a className="link" href={back}>{t.back}</a></p>
      <Scroll min={900}>
        <table className={TABLE}>
          <thead className="bg-surface"><tr><th>{t.dayCols.date}</th><th>{t.dayCols.pulls}</th><th className="text-right">{t.dayCols.clicks}</th><th className="text-right">{t.dayCols.purchases}</th><th>{t.dayCols.aliases}</th><th>{t.dayCols.maturity}</th><th className="text-right">{t.dayCols.store}</th></tr></thead>
          <tbody className="tabular-nums">
            {d.days.map((day) => (
              <tr key={day.date} className="border-t border-border align-top">
                <td>
                  {day.date}
                  <span className="block text-[12px] text-muted-foreground" title={t.storeRange}>{day.storeRange.from.slice(5, 16).replace("T", " ")} → {day.storeRange.to.slice(5, 16).replace("T", " ")}</span>
                </td>
                <td className="font-mono text-[13px]">{day.pulls.map((p) => <span key={p.fetchedAt} className="block">{p.fetchedAt.slice(5, 16).replace("T", " ")}: {p.spend}, {p.purchases}</span>)}</td>
                <td className="text-right">{day.clicks.clicks} / {day.clicks.inlineLinkClicks} / {day.clicks.landingPageViews} / <b>{day.clicks.recorded}</b></td>
                <td className="text-right">{day.purchases.click7d} / {day.purchases.view1d}</td>
                <td className="font-mono text-[12px]">{day.aliases.map((a) => <span key={a.actionType} className={`block ${a.counted ? "" : "text-muted-foreground line-through"}`}>{a.actionType}: {a.value} ({a.counted ? t.counts : t.ignored})</span>)}</td>
                <td>{day.maturity.mature ? t.mature : <Badge tone="outline">{t.growing(day.maturity.ageDays)}</Badge>}</td>
                <td className="text-right">{day.storeOrders} · {money(day.storeValueMinor)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Scroll>
      <details className="border border-border">
        <summary className="flex min-h-11 cursor-pointer items-center px-3 font-medium">{t.json} · {d.days.at(-1)?.date}</summary>
        <pre className="max-h-96 overflow-auto bg-surface p-3 font-mono text-[12px] leading-5">{JSON.stringify(d.days.at(-1)?.payload, null, 2)}</pre>
      </details>
    </section>
  );
}
