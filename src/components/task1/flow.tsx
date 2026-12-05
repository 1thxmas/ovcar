"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Card, Details, ErrorCard, money, post, Steps, useReveal } from "@/components/task/parts";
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

export function Task1Flow({ arm }: { arm: "hand" | "fence" | null }) {
  const [hand, setHand] = useState<HandResult | null>(null);
  const [handBusy, setHandBusy] = useState(false);
  const [job, setJob] = useState<JobView | null>(null);
  const [pumping, setPumping] = useState(false);
  const [mine, setMine] = useState(false); // this visitor ran the fence here; otherwise a done job came from someone else
  const [failed, setFailed] = useState(false);
  const [price, setPrice] = useState<Price | null>(null);
  const [priceBusy, setPriceBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const stop = useRef(false);
  const armHand = useRef(false);
  const armGrid = useRef(false);
  const armPrice = useRef(false);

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
    setHandBusy(true); setErr(null); armHand.current = true;
    try { setHand(await post<HandResult>("/api/task1/hand")); } catch { setErr("hand"); }
    setHandBusy(false);
  };
  const runFence = async () => {
    setMine(true); armGrid.current = true;
    setErr(null);
    try { await pump(await post<JobView>("/api/task1")); } catch { setFailed(true); }
  };
  const runPrice = async () => {
    setPriceBusy(true); setErr(null); armPrice.current = true;
    try { setPrice(await post<Price>("/api/task1/price")); } catch { setErr("price"); }
    setPriceBusy(false);
  };
  const reset = async () => {
    stop.current = true;
    try { await post("/api/task1/reset"); } catch { setErr("reset"); return; }
    setHand(null); setJob(null); setPrice(null); setFailed(false); setMine(false);
    document.getElementById("na-roke")?.scrollIntoView({ block: "start" }); // show the cleared start, not an empty page bottom
  };

  const done = job?.status === "done";
  const grid = (done ? (job.steps.find((s) => s.key === "finish")?.output as { grid: Grid } | null)?.grid : null) ?? null;
  const handRef = useReveal(hand, armHand);
  const gridRef = useReveal(grid, armGrid);
  const priceRef = useReveal(price, armPrice);

  return (
    <div className="flex flex-col gap-8">
      <div className="[display:grid] items-start gap-8 lg:grid-cols-2">
      <Card id="na-roke" title={t.handH} lead={t.handLead}>
        {/* one run gives the same result every time: once it is on screen the button rests, so it never seems to do nothing */}
        <div><Button variant="secondary" onClick={runHand} disabled={handBusy || !!hand} data-tour="task1-hand-run">{handBusy ? sl.traps.running : t.handRun}</Button></div>
        {err === "hand" && <ErrorCard onRetry={runHand} onManual={() => setErr(null)} />}
        {hand && (
          <div ref={handRef} className="flex scroll-mt-20 flex-col gap-3" data-tour="task1-hand-result" data-n={hand.n} data-m={hand.m}>
            <p className="text-lg font-medium text-bad">{t.handResult(hand.n, hand.m)}</p>
            <p className="text-sm font-medium">{t.handFailing}: {hand.failingPages}</p>
            <Details>
              <p className="text-[13px] text-muted-foreground">{t.handOverlap}</p>
              <ul className="flex max-h-80 flex-col overflow-y-auto border-t border-border">
                {hand.pages.filter((p) => p.failing.length).map((p) => (
                  <li key={p.slug} className="flex flex-col gap-1 border-b border-border py-2">
                    <span className="font-mono text-[13px]">{p.slug}</span>
                    <span className="flex flex-wrap gap-1">{p.failing.map((c) => <Badge key={c.id} tone="bad" title={c.detail}>{sl.checks[c.id] ?? c.id}</Badge>)}</span>
                  </li>
                ))}
              </ul>
            </Details>
          </div>
        )}
      </Card>

      <Card id="z-ograjo" title={t.fenceH} lead={t.fenceLead}>
        <div className="flex flex-wrap gap-2">
          <Button onClick={runFence} disabled={pumping || done} data-tour="task1-fence-run">{pumping ? sl.traps.running : t.fenceRun}</Button>
          {job && !pumping && !done && !failed && <Button variant="secondary" onClick={() => pump(job)}>{sl.states.retry}</Button>}
        </div>
        {done && !pumping && !mine && <p className="text-sm text-muted-foreground" data-tour="shared-done">{sl.states.sharedDone}</p>}
        {job && <Steps job={job} pumping={pumping} titles={t.steps} of={5} />}
        {failed && job && <ErrorCard onRetry={() => pump(job)} onManual={() => setFailed(false)} log={job.steps.find((s) => s.status === "failed")?.log} />}
        {grid && (
          <div ref={gridRef} className="flex scroll-mt-20 flex-col gap-3" data-tour="task1-grid">
            <h3 className="font-medium">{t.gridH}</h3>
            <p className="text-sm text-muted-foreground">{t.gridLead}</p>
            <ul className="[display:grid] grid-cols-2 gap-px border border-border bg-border lg:grid-cols-3">
              {grid.map((g, i) => (
                <li key={g.breed} className="flex bg-background p-3">
                  <a className="link font-medium" href={g.destination ? adClick(g.destination, g.adName, i) : new URL(g.url).pathname}>{g.name}</a>
                </li>
              ))}
            </ul>
            <Details>
              <p className="text-[13px] font-medium">{"Imena oglasov" /* TODO sl: task1.adNamesH */}</p>
              <ul className="flex flex-col gap-1 font-mono text-[12px] text-muted-foreground">
                {grid.map((g) => <li key={g.breed} className="break-words">{g.adName}</li>)}
              </ul>
            </Details>
          </div>
        )}
      </Card>

      </div>

      <Card id="cena" title={t.priceH} lead={t.priceLead}>
        <div><Button variant="secondary" onClick={runPrice} disabled={!done || priceBusy || !!price} data-tour="task1-price">{priceBusy ? sl.traps.running : t.priceRun}</Button></div>
        {!done && <p className="text-sm text-muted-foreground">{t.priceNeedsJob}</p>}
        {err === "price" && <ErrorCard onRetry={runPrice} onManual={() => setErr(null)} />}
        {price && (
          <div ref={priceRef} className="flex scroll-mt-20 flex-col gap-2" data-tour="task1-price-result">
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
