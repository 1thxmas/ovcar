"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Card, Details, ErrorCard, post, Steps, useReveal } from "@/components/task/parts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Task3View } from "@/http/task3";
import type { Task3HandResult } from "@/jobs/task3-hand";
import { sl } from "@/messages/sl";

const t = sl.task3;

export function Task3Flow({ arm }: { arm: "hand" | "fence" | null }) {
  const [view, setView] = useState<Task3View | null>(null);
  const [hand, setHand] = useState<Task3HandResult | null>(null);
  const [handBusy, setHandBusy] = useState(false);
  const [pumping, setPumping] = useState(false);
  const [mine, setMine] = useState(false); // this visitor ran the fence here; otherwise a done job came from someone else
  const [failed, setFailed] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const stop = useRef(false);
  const armHand = useRef(false);
  const armGrid = useRef(false);

  useEffect(() => {
    document.getElementById(arm === "fence" ? "z-ograjo" : arm === "hand" ? "na-roke" : "")?.scrollIntoView({ block: "start" });
    fetch("/api/task3").then((r) => (r.ok ? r.json() : null)).then((v: Task3View | null) => v && setView(v), () => {});
    return () => { stop.current = true; };
  }, [arm]);

  /** Pump steps from the client; a failed step is retried twice with backoff, then the error card shows. */
  const pump = useCallback(async (start: Task3View) => {
    setPumping(true); setFailed(false); stop.current = false;
    let v = start;
    let retries = 0;
    while (!stop.current && v.job && v.job.status !== "done") {
      try {
        v = await post<Task3View>(`/api/task3/${v.job.id}/step`);
        setView(v);
        if (!v.job?.steps.some((s) => s.status === "failed")) { retries = 0; continue; }
      } catch { /* same retry rule */ }
      if (retries === 2) { setFailed(true); break; }
      retries++;
      await new Promise((r) => setTimeout(r, 800 * 2 ** retries));
    }
    setPumping(false);
  }, []);

  const runHand = async () => {
    setHandBusy(true); setErr(null); armHand.current = true;
    try { setHand(await post<Task3HandResult>("/api/task3/hand")); } catch { setErr("hand"); }
    setHandBusy(false);
  };
  const runFence = async () => {
    setMine(true); armGrid.current = true;
    setErr(null);
    try { await pump(await post<Task3View>("/api/task3")); } catch { setFailed(true); }
  };
  const reset = async () => {
    stop.current = true;
    try { await post("/api/task3/reset"); } catch { setErr("reset"); return; }
    setHand(null); setFailed(false); setMine(false);
    document.getElementById("na-roke")?.scrollIntoView({ block: "start" });
    fetch("/api/task3").then((r) => (r.ok ? r.json() : null)).then((v: Task3View | null) => setView(v), () => {});
  };

  const job = view?.job ?? null;
  const done = job?.status === "done";
  const m = view?.market;
  const handRef = useReveal(hand, armHand);
  const gridRef = useReveal(view?.grid, armGrid);

  return (
    <div className="flex flex-col gap-8">
      {/* the line keeps its height before the market loads, so the cards below (scrolled to via ?arm=) do not jump */}
      <p className="flex min-h-7 flex-wrap items-center gap-2 text-sm" data-tour="task3-market">
        {m && (<>
          {t.market}: <b title={`${m.locale} · ${m.pathPrefix}`}>{m.code}</b> · {m.currency}
          <Badge tone={m.status === "live" ? "ok" : "outline"}>{t.marketStatus[m.status]}</Badge>
          <span className="text-muted-foreground">{t.landers}: {m.landers}</span>
        </>)}
      </p>
      <div className="[display:grid] items-start gap-8 lg:grid-cols-2">
        <Card id="na-roke" title={t.handH} lead={t.handLead}>
          <div><Button variant="secondary" onClick={runHand} disabled={handBusy || !!hand} data-tour="task3-hand-run">{handBusy ? sl.traps.running : t.handRun}</Button></div>
          {err === "hand" && <ErrorCard onRetry={runHand} onManual={() => setErr(null)} />}
          {hand && (
            <div ref={handRef} className="flex scroll-mt-20 flex-col gap-3" data-tour="task3-hand-result">
              <p className="text-lg font-medium text-bad">{t.handResult(hand.failingPages, hand.pages.length)}</p>
              <h3 className="font-medium">{t.leaksH}</h3>
              <ul className="flex flex-col border-t border-border">
                {hand.leaks.map((l) => (
                  <li key={l.id} className="flex flex-wrap items-center gap-2 border-b border-border py-2">
                    <Badge tone="bad" title={l.id}>{sl.checks[l.id] ?? l.id}</Badge><span className="text-[13px] text-muted-foreground">{t.leakPages(l.pages)}</span>
                  </li>
                ))}
              </ul>
              <Details>
                <ul className="flex flex-col gap-2">
                  {hand.leaks.map((l) => <li key={l.id} lang="en" className="break-words font-mono text-[12px] text-muted-foreground">{l.example}</li>)}
                </ul>
                <p className="text-[13px] text-muted-foreground">{sl.task1.logNote}</p>
              </Details>
            </div>
          )}
        </Card>

        <Card id="z-ograjo" title={t.fenceH} lead={t.fenceLead}>
          <div className="flex flex-wrap gap-2">
            <Button onClick={runFence} disabled={pumping || done} data-tour="task3-fence-run">{pumping ? sl.traps.running : t.fenceRun}</Button>
            {job && !pumping && !done && !failed && <Button variant="secondary" onClick={() => view && pump(view)}>{sl.states.retry}</Button>}
          </div>
          {done && !pumping && !mine && <p className="text-sm text-muted-foreground" data-tour="shared-done">{sl.states.sharedDone}</p>}
          {job && <Steps job={job} pumping={pumping} titles={t.steps} />}
          {failed && view && <ErrorCard onRetry={() => pump(view)} onManual={() => setFailed(false)} log={job?.steps.find((s) => s.status === "failed")?.log} />}
          {view?.grid && (
            <div ref={gridRef} className="flex scroll-mt-20 flex-col gap-3" data-tour="task3-grid">
              <h3 className="font-medium">{t.gridH(view.grid.length)}</h3>
              <ul className="[display:grid] grid-cols-2 gap-px border border-border bg-border lg:grid-cols-3">
                {view.grid.map((g) => (
                  <li key={g.url} className="flex bg-background p-3">
                    <a className="link font-medium" href={new URL(g.url).pathname}>{g.name}</a>
                  </li>
                ))}
              </ul>
              <Details>
                <p className="text-[13px] font-medium">{"Imena oglasov" /* TODO sl: task1.adNamesH */}</p>
                <ul className="flex flex-col gap-1 font-mono text-[12px] text-muted-foreground">
                  {view.grid.map((g) => <li key={g.url} className="break-words">{g.adName}</li>)}
                </ul>
              </Details>
            </div>
          )}
        </Card>
      </div>

      <p className="max-w-[60ch] text-sm text-muted-foreground">{t.configOnly}</p>
      <div><Button variant="secondary" onClick={reset} data-tour="task3-reset">{sl.states.reset}</Button></div>
      {err === "reset" && <ErrorCard onRetry={reset} onManual={() => setErr(null)} />}
    </div>
  );
}
