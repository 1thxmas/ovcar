"use client";
import { CheckCircle2, Circle, Loader2, XCircle } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { JobView } from "@/jobs/runner";
import type { HandResult, HandPriceEditResult } from "@/jobs/task1-hand";
import type { PriceEditResult } from "@/landers/price-edit";
import { sl } from "@/messages/sl";

const t = sl.task1;
type Grid = { breed: string; name: string; url: string; destination: string; adName: string; audited: boolean }[];

/**
 * The ad click a reader can play: the destination exactly as the ad carries it, with the platform's macros
 * filled by sample ids (as Meta would fill them) and a sample fbclid. Relative, so it stays on this origin.
 */
function adClick(destination: string, adName: string, i: number): string {
  const u = new URL(destination);
  const filled = (u.pathname + u.search)
    .replace("{{campaign.id}}", "120200000000000001")
    .replace("{{adset.id}}", "120200000000000101")
    .replace("{{ad.id}}", `120200000000${String(1001 + i).padStart(6, "0")}`) // a string: 18 digits exceed a JS number
    .replace("{{ad.name}}", encodeURIComponent(adName))
    .replace("{{placement}}", "instagram_stories");
  return `${filled}${filled.includes("?") ? "&" : "?"}fbclid=IwAR0demo${i}`;
}
type Price = { fenced: PriceEditResult; hand: HandPriceEditResult; currency: string; locale: string };

async function post<T>(url: string): Promise<T> {
  const r = await fetch(url, { method: "POST" });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}
const money = (minor: number, currency: string, locale: string) => new Intl.NumberFormat(locale, { style: "currency", currency }).format(minor / 100);

function Card({ id, title, lead, children }: { id: string; title: string; lead: string; children: React.ReactNode }) {
  return (
    <section id={id} className="flex flex-col gap-4 border border-border-strong p-4 md:p-6" aria-labelledby={`${id}-h`}>
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-h`} className="t-h3">{title}</h2>
        <p className="max-w-[60ch] text-muted-foreground">{lead}</p>
      </div>
      {children}
    </section>
  );
}

function ErrorCard({ onRetry, onManual, log }: { onRetry: () => void; onManual: () => void; log?: string[] }) {
  return (
    <div role="alert" className="flex flex-col gap-3 border border-bad p-4" data-tour="error-card">
      <p className="font-medium">{sl.states.stepFailed}</p>
      {log && log.length > 0 && <pre className="overflow-x-auto whitespace-pre-wrap break-words font-mono text-[13px] text-muted-foreground">{log.join("\n")}</pre>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={onRetry} data-tour="retry">{sl.states.retry}</Button>
        <Button size="sm" variant="secondary" onClick={onManual}>{sl.states.manual}</Button>
      </div>
    </div>
  );
}

export function Task1Flow({ arm }: { arm: "hand" | "fence" | null }) {
  const [hand, setHand] = useState<HandResult | null>(null);
  const [handBusy, setHandBusy] = useState(false);
  const [job, setJob] = useState<JobView | null>(null);
  const [pumping, setPumping] = useState(false);
  const [failed, setFailed] = useState(false);
  const [price, setPrice] = useState<Price | null>(null);
  const [priceBusy, setPriceBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const stop = useRef(false);

  useEffect(() => {
    fetch("/api/task1").then((r) => (r.ok ? r.json() : null)).then((j: JobView | null) => j && setJob(j), () => {});
    document.getElementById(arm === "fence" ? "z-ograjo" : arm === "hand" ? "na-roke" : "")?.scrollIntoView({ block: "start" });
    return () => { stop.current = true; };
  }, [arm]);

  /** Pump steps from the client. A failed step is retried twice with backoff, then the error card shows. */
  const pump = useCallback(async (start: JobView) => {
    setPumping(true); setFailed(false); stop.current = false;
    let view = start;
    let retries = 0;
    while (!stop.current && view.status !== "done") {
      try {
        view = await post<JobView>(`/api/task1/${view.id}/step`);
        setJob(view);
        if (!view.steps.some((s) => s.status === "failed")) { retries = 0; continue; }
      } catch { /* network or 5xx: same retry rule */ }
      if (retries === 2) { setFailed(true); break; }
      retries++;
      await new Promise((r) => setTimeout(r, 800 * 2 ** retries));
    }
    setPumping(false);
  }, []);

  const runHand = async () => {
    setHandBusy(true); setErr(null);
    try { setHand(await post<HandResult>("/api/task1/hand")); } catch { setErr("hand"); }
    setHandBusy(false);
  };
  const runFence = async () => {
    setErr(null);
    try { await pump(await post<JobView>("/api/task1")); } catch { setFailed(true); }
  };
  const runPrice = async () => {
    setPriceBusy(true); setErr(null);
    try { setPrice(await post<Price>("/api/task1/price")); } catch { setErr("price"); }
    setPriceBusy(false);
  };
  const reset = async () => {
    stop.current = true;
    try { await post("/api/task1/reset"); } catch { setErr("reset"); return; }
    setHand(null); setJob(null); setPrice(null); setFailed(false);
  };

  const done = job?.status === "done";
  const grid = (done ? (job.steps.find((s) => s.key === "finish")?.output as { grid: Grid } | null)?.grid : null) ?? null;

  return (
    <div className="flex flex-col gap-8">
      <div className="grid items-start gap-8 lg:grid-cols-2">
      <Card id="na-roke" title={t.handH} lead={t.handLead}>
        <div><Button variant="secondary" onClick={runHand} disabled={handBusy} data-tour="task1-hand-run">{handBusy ? sl.traps.running : t.handRun}</Button></div>
        {err === "hand" && <ErrorCard onRetry={runHand} onManual={() => setErr(null)} />}
        {hand && (
          <div className="flex flex-col gap-3" data-tour="task1-hand-result" data-n={hand.n} data-m={hand.m}>
            <p className="text-lg font-medium text-bad">{t.handResult(hand.n, hand.m)}</p>
            <p className="text-sm font-medium">{t.handFailing}: {hand.failingPages}</p>
            <ul className="flex max-h-80 flex-col overflow-y-auto border-t border-border">
              {hand.pages.filter((p) => p.failing.length).map((p) => (
                <li key={p.slug} className="flex flex-col gap-1 border-b border-border py-2">
                  <span className="font-mono text-[13px]">{p.slug}</span>
                  <span className="flex flex-wrap gap-1">{p.failing.map((c) => <Badge key={c.id} tone="bad" title={c.detail}>{c.id}</Badge>)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <Card id="z-ograjo" title={t.fenceH} lead={t.fenceLead}>
        <div className="flex flex-wrap gap-2">
          <Button onClick={runFence} disabled={pumping || done} data-tour="task1-fence-run">{pumping ? sl.traps.running : t.fenceRun}</Button>
          {job && !pumping && !done && !failed && <Button variant="secondary" onClick={() => pump(job)}>{sl.states.retry}</Button>}
        </div>
        {job && (
          <ol className="flex flex-col">
            {job.steps.map((s) => (
              <li key={s.key} className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2 border-t border-border py-2">
                <span className="pt-0.5" aria-hidden="true">
                  {s.status === "done" ? <CheckCircle2 size={18} className="text-ok" /> : s.status === "failed" ? <XCircle size={18} className="text-bad" /> : pumping ? <Loader2 size={18} className="animate-spin text-muted-foreground" /> : <Circle size={18} className="text-muted-foreground" />}
                </span>
                <span className="flex flex-col">
                  <span className="text-sm font-medium">{t.steps[s.key.replace(/_\d+$/, "")] ?? s.title}{/^smoke_audit_\d$/.test(s.key) ? ` ${s.key.slice(-1)}/5` : ""} <span className="sr-only">({s.status === "done" ? t.stepDone : s.status === "failed" ? t.stepFailedShort : t.stepPending})</span></span>
                  {s.log.length > 0 && <span className="break-words font-mono text-[13px] text-muted-foreground">{s.log.at(-1)}</span>}
                  {s.attempts > 1 && <span className="text-[13px] text-muted-foreground">{t.attempts}: {s.attempts}</span>}
                </span>
              </li>
            ))}
          </ol>
        )}
        {failed && job && <ErrorCard onRetry={() => pump(job)} onManual={() => setFailed(false)} log={job.steps.find((s) => s.status === "failed")?.log} />}
        {grid && (
          <div className="flex flex-col gap-3" data-tour="task1-grid">
            <h3 className="font-medium">{t.gridH}</h3>
            <p className="text-sm text-muted-foreground">{t.gridLead}</p>
            <ul className="grid grid-cols-2 gap-px border border-border bg-border lg:grid-cols-3">
              {grid.map((g, i) => (
                <li key={g.breed} className="flex flex-col gap-1 bg-background p-3">
                  <a className="link font-medium" href={g.destination ? adClick(g.destination, g.adName, i) : new URL(g.url).pathname}>{g.name}</a>
                  <span className="hidden break-all font-mono text-[12px] text-muted-foreground sm:block">{g.adName}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      </div>

      <Card id="cena" title={t.priceH} lead={t.priceLead}>
        <div><Button variant="secondary" onClick={runPrice} disabled={!done || priceBusy} data-tour="task1-price">{priceBusy ? sl.traps.running : t.priceRun}</Button></div>
        {!done && <p className="text-sm text-muted-foreground">{t.priceNeedsJob}</p>}
        {err === "price" && <ErrorCard onRetry={runPrice} onManual={() => setErr(null)} />}
        {price && (
          <div className="flex flex-col gap-2" data-tour="task1-price-result">
            <p className="text-lg font-medium text-ok">{t.priceFenced(price.fenced.editedLanders, price.fenced.updatedLanders)}</p>
            <p className="text-sm">{t.priceCheckout}: <b>{money(price.fenced.checkoutPriceMinor, price.currency, price.locale)}</b> ({money(price.fenced.oldMinor, price.currency, price.locale)} → {money(price.fenced.newMinor, price.currency, price.locale)})</p>
            <p className="text-sm text-bad">{t.priceHand(price.hand.edited, price.hand.stillOld)}</p>
          </div>
        )}
      </Card>

      <div><Button variant="secondary" onClick={reset} data-tour="task1-reset">{sl.states.reset}</Button></div>
      {err === "reset" && <ErrorCard onRetry={reset} onManual={() => setErr(null)} />}
    </div>
  );
}
