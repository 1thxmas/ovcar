"use client";
import { useEffect, useRef, useState } from "react";
import { Card, Details, ErrorCard, money, post, useReveal } from "@/components/task/parts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Task2Overview } from "@/http/task2";
import { sl } from "@/messages/sl";
import type { RenderedEmail } from "@/task2/email";
import type { Task2View } from "@/task2/scenario";

const t = sl.task2;
const TABLE = "w-full text-left text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2 [&_th]:font-medium";
const time = (iso: string) => `${Number(iso.slice(8, 10))}. ${Number(iso.slice(5, 7))}. ${iso.slice(11, 16)}`;
const DETAILS_PREFIX = "Podrobnosti: "; // TODO sl: states.detailsOf
const st = (s: string) => t.statuses[s] ?? s;

function Email({ e, locale, label }: { e: RenderedEmail; locale: string; label: string }) {
  return (
    <figure className="flex flex-col border border-border bg-background" data-tour="task2-email">
      <figcaption className="flex flex-wrap items-center gap-2 border-b border-border bg-surface px-3 py-2 text-sm">
        <span className="font-medium">{label}</span>
        <Badge tone="outline">{t.status}: {e.status ? st(e.status) : t.noStatus}</Badge>
      </figcaption>
      <div className="flex flex-col gap-2 p-4 text-sm" lang={locale}>
        <p className="break-all font-mono text-[12px] text-muted-foreground">{e.to}</p>
        <p className="font-medium">{e.subject}</p>
        <p className="text-muted-foreground">{e.preheader}</p>
        <p>{e.greeting}</p>
        {e.paragraphs.map((p) => <p key={p}>{p}</p>)}
        {e.coupon ? (
          <p className="border border-dashed border-border-strong p-3"><b className="font-mono">{e.coupon.code}</b> · {e.coupon.text}</p>
        ) : (
          <p className="border border-dashed border-border p-3 text-muted-foreground" lang="sl">{t.couponHidden}</p>
        )}
        <p className="font-medium underline">{e.cta}</p>
      </div>
    </figure>
  );
}

const Decision = ({ d, cur, locale }: { d: { accepted: boolean; reason: string; discountMinor: number }; cur: string; locale: string }) => (
  <span className="flex flex-col items-start gap-0.5">
    <Badge tone={d.accepted ? "ok" : "bad"}>{d.accepted ? t.accepted : t.rejected}</Badge>
    <span className="text-[13px] text-muted-foreground">{sl.checkout.couponReasons[d.reason] ?? d.reason} · {money(d.discountMinor, cur, locale)}</span>
  </span>
);

export function Task2Flow({ arm }: { arm: "hand" | "fence" | null }) {
  const [overview, setOverview] = useState<Task2Overview | null>(null);
  const [view, setView] = useState<Task2View | null>(null);
  const [show, setShow] = useState<{ hand: boolean; fence: boolean }>({ hand: false, fence: false });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<"hand" | "fence" | null>(null); // the card whose run failed shows the error, in view
  const armHand = useRef(false);
  const armFence = useRef(false);

  useEffect(() => {
    document.getElementById(arm === "fence" ? "z-ograjo" : arm === "hand" ? "na-roke" : "")?.scrollIntoView({ block: "start" });
    fetch("/api/task2").then((r) => (r.ok ? r.json() : null)).then((o: Task2Overview | null) => o && setOverview(o), () => {});
  }, [arm]);

  /** One run computes both arms; each button shows its arm, the first one runs it. */
  const run = async (arm: "hand" | "fence") => {
    setErr(null);
    (arm === "hand" ? armHand : armFence).current = true;
    if (!view) {
      setBusy(true);
      try { setView(await post<Task2View>("/api/task2")); } catch { setErr(arm); setBusy(false); return; }
      setBusy(false);
    }
    setShow((s) => ({ ...s, [arm]: true }));
  };
  const reset = async () => {
    try { await post("/api/task2/reset"); } catch { setErr(show.hand ? "hand" : "fence"); return; }
    setView(null); setShow({ hand: false, fence: false });
    document.getElementById("na-roke")?.scrollIntoView({ block: "start" });
  };

  const cur = view?.market.currency ?? overview?.market.currency ?? "EUR";
  const loc = view?.market.locale ?? overview?.market.locale ?? "sl-SI"; // the UI locale until the market arrives
  const role = (id: string) => view?.buyers.find((b) => b.id === id);
  const r = overview?.report;
  const handRef = useReveal(view && show.hand, armHand);
  const fenceRef = useReveal(view && show.fence, armFence);

  return (
    <div className="flex flex-col gap-8">
      <div className="[display:grid] items-start gap-8 lg:grid-cols-2">
        <Card id="na-roke" title={t.handH} lead={t.handLead}>
          <div><Button variant="secondary" onClick={() => run("hand")} disabled={busy || show.hand} data-tour="task2-hand-run">{busy ? sl.traps.running : t.handRun}</Button></div>
          {err === "hand" && <ErrorCard onRetry={() => run("hand")} onManual={() => setErr(null)} />}
          {view && show.hand && (
            <div ref={handRef} className="flex scroll-mt-20 flex-col gap-3" data-tour="task2-hand-result">
              {/* the answer first, then what led to it; the raw CSV export sits in Podrobnosti */}
              {view.hand.t1BuyerRedeems && <p className="text-lg font-medium text-bad">{t.t1Redeems}</p>}
              <p className="text-sm">{t.redemptions}: <b>{view.hand.redemptions}</b> · {t.discountCost}: <b>{money(view.hand.discountCostMinor, cur, loc)}</b></p>
              <p className="text-sm">{t.handEmails(view.hand.emails.filter((e) => e.coupon).length)}</p>
              <Details>
                <p className="text-sm font-medium">{t.csv(view.hand.csv.rows, time(view.hand.csv.exportedAt))}</p>
                <pre className="max-h-48 overflow-auto bg-surface p-3 font-mono text-[12px] leading-5">{view.hand.csv.text}</pre>
              </Details>
            </div>
          )}
        </Card>

        <Card id="z-ograjo" title={t.fenceH} lead={t.fenceLead}>
          <div><Button onClick={() => run("fence")} disabled={busy || show.fence} data-tour="task2-fence-run">{busy ? sl.traps.running : t.fenceRun}</Button></div>
          {err === "fence" && <ErrorCard onRetry={() => run("fence")} onManual={() => setErr(null)} />}
          {view && show.fence && (
            <div ref={fenceRef} className="flex scroll-mt-20 flex-col gap-4" data-tour="task2-fence-result">
              <div className="flex flex-col gap-1 text-sm" data-tour="task2-flip">
                <p className="font-medium">{t.flipH}</p>
                <p className="text-ok">{t.flip(st(view.prospectFlip.statusBefore), st(view.prospectFlip.statusAfter))} · {t.inSegment(view.prospectFlip.inSegmentBefore, view.prospectFlip.inSegmentAfter)}</p>
                <p className="text-muted-foreground">{role(view.prospectFlip.buyerId)?.firstName}: {money(view.prospectFlip.totalMinor, cur, loc)} ({sl.checkout.discount} {money(view.prospectFlip.discountMinor, cur, loc)})</p>
              </div>
              <Details>
                <p className="text-sm font-medium">{t.segmentH}: <code>{view.segment.name}</code></p>
                <p className="text-sm text-muted-foreground">{t.segmentOnce(view.segment.createdOnFirstCall, view.segment.createdOnSecondCall)}</p>
                <p className="text-sm">{t.condition}: <code className="break-all">{view.emailCondition}</code></p>
              </Details>
            </div>
          )}
        </Card>
      </div>

      {view && show.fence && (
        <>
          <section className="flex flex-col gap-3" aria-labelledby="maili-h">
            <h2 id="maili-h" className="t-h3">{t.emailsH}</h2>
            <div className="[display:grid] items-start gap-4 md:grid-cols-2">
              <Email e={view.emails.prospect} locale={loc} label={`${view.buyers.find((b) => b.role === "prospect")?.firstName ?? ""} · ${sl.checkout.roles.prospect}`} />
              <Email e={view.emails.rebuyer} locale={loc} label={`${view.buyers.find((b) => b.role === "rebuyer")?.firstName ?? ""} · ${sl.checkout.roles.rebuyer}`} />
            </div>
          </section>

          <section className="flex flex-col gap-3" aria-labelledby="poskusi-h">
            <h2 id="poskusi-h" className="t-h3">{t.attemptsH}</h2>
            <div className="overflow-x-auto border border-border">
              <table className={`${TABLE} min-w-[640px]`}>
                <thead className="bg-surface"><tr><th>{t.cols.t}</th><th>{t.cols.buyer}</th><th>{t.cols.before}</th><th>{t.cols.fenced}</th><th>{t.cols.hand}</th></tr></thead>
                <tbody>
                  {view.attempts.map((a, i) => (
                    <tr key={i} className="border-t border-border align-top">
                      <td className="whitespace-nowrap tabular-nums">{a.t} · {time(a.at)}</td>
                      <td>{role(a.buyerId)?.firstName ?? a.buyerId}<span className="block text-[13px] text-muted-foreground">{sl.checkout.roles[a.role] ?? a.role}</span></td>
                      <td title={a.statusBefore}>{st(a.statusBefore)}</td>
                      <td><Decision d={a.fenced} cur={cur} locale={loc} /></td>
                      <td><Decision d={a.hand} cur={cur} locale={loc} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* the send queue is IDs and statuses only: closed by default */}
          <section className="flex flex-col gap-3" aria-label={t.outboxH}>
            <Details label={`${DETAILS_PREFIX}${t.outboxH}`}>
              <ul className="flex flex-col font-mono text-[12px]">
                {view.outbox.map((o) => <li key={o.dedupKey} className="flex flex-wrap gap-x-3 border-b border-border py-1.5"><span>{o.kind}</span><span className="break-all text-muted-foreground">{o.dedupKey}</span><span>{o.status} · {o.attempts}</span></li>)}
              </ul>
            </Details>
          </section>
        </>
      )}

      {r && (
        <section className="flex flex-col gap-3" aria-labelledby="porocilo-h">
          <h2 id="porocilo-h" className="t-h3">{t.reportH}: <code>{r.code}</code></h2>
          <p className="text-muted-foreground">{t.reportLead}</p>
          <dl className="facts max-w-xl tabular-nums">
            <dt>{t.report.redemptions}</dt><dd className="text-right">{r.redemptions}</dd>
            <dt>{t.report.newCustomers}</dt><dd className="text-right">{r.newCustomers}</dd>
            <dt>{t.report.cost}</dt><dd className="text-right">{money(r.discountCostMinor, r.currency, loc)}</dd>
            <dt>{t.report.blocked}</dt><dd className="text-right">{r.blockedAttempts}</dd>
            <dt>{t.report.wouldHave}</dt><dd className="text-right">{money(r.blockedWouldHaveCostMinor, r.currency, loc)}</dd>
            <dt className="text-bad">{t.report.byHand}</dt><dd className="text-right text-bad">{r.byHand.redemptions} · {money(r.byHand.discountCostMinor, r.currency, loc)}</dd>
          </dl>
          <p className="max-w-[60ch] text-sm"><b>{t.refundedH}:</b> {t.refunded}</p>
        </section>
      )}

      <div><Button variant="secondary" onClick={reset} data-tour="task2-reset">{sl.states.reset}</Button></div>
    </div>
  );
}
