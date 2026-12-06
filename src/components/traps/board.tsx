"use client";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { sl } from "@/messages/sl";
import type { ArmResult, TrapResult } from "@/traps/types";

type State = { status: "idle" | "running" | "error"; result?: TrapResult; busy?: boolean; fresh?: boolean };
const DETAILS = sl.states.details;
const JUST_RAN = sl.traps.justRan;
const t = sl.traps;
const CONCURRENCY = 3;

async function runTrap(no: number): Promise<TrapResult> {
  const r = await fetch(`/api/traps/${no}/run`, { method: "POST" });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

const outcomeLabel = (no: number, arm: ArmResult) => t.outcomeByTrap[no]?.[arm.outcome] ?? t.outcome[arm.outcome];

function ArmBadge({ arm, label, no }: { arm: ArmResult; label: string; no: number }) {
  const good = arm.arm === "fenced";
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[13px] text-muted-foreground">{label}</span>
      <Badge tone={good ? "ok" : "bad"}>{outcomeLabel(no, arm)}</Badge>
      {!arm.asExpected && <span className="text-[13px] font-medium text-bad">{t.unexpected}</span>}
    </div>
  );
}

function ArmEvidence({ arm, label, no }: { arm: ArmResult; label: string; no: number }) {
  const story = t.stories[no - 1]?.[arm.arm === "fenced" ? "fence" : "hand"];
  return (
    <section className="flex flex-col gap-3 border-t border-border pt-4">
      <h3 className="text-base font-medium">{label}: {outcomeLabel(no, arm)}</h3>
      {story && <p className="text-[15px] leading-relaxed">{story}</p>}
      {!arm.asExpected && <p className="text-sm text-muted-foreground">{t.unexpected}</p>}
      <details className="more">
      <summary>{DETAILS}</summary>
      <div className="flex flex-col gap-3 pb-2">
      <h4 className="text-sm font-medium">{t.facts}</h4>
      {/* a plain list, not a dl: the kit styles dl/dt/dd for its own pages */}
      <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm">
        {Object.entries(arm.facts).map(([k, v]) => (
          <li key={k} className="flex flex-col border-b border-border pb-2">
            <span className="font-mono text-[12px] text-muted-foreground">{k}</span>
            <span className="break-words font-mono">{String(v)}</span>
          </li>
        ))}
      </ul>
      <h4 className="text-sm font-medium">{t.timeline}</h4>
      <ol className="flex flex-col gap-1 text-sm">
        {arm.timeline.map((e, i) => (
          <li key={i} className="break-all font-mono text-[13px]">{e.host && <span className="text-muted-foreground">{e.host} </span>}{e.label}</li>
        ))}
      </ol>
      <h4 className="text-sm font-medium">{t.rows}</h4>
      <ul className="flex flex-col gap-1 text-[13px]">
        {arm.rows.map((r) => <li key={r.table + r.id} className="break-all font-mono"><b>{r.table}</b> {r.summary}</li>)}
      </ul>
      </div>
      </details>
    </section>
  );
}

export function TrapBoard({ traps }: { traps: { no: number; profile: string | null }[] }) {
  const [state, setState] = useState<Record<number, State>>({});
  const [open, setOpen] = useState<number | null>(null);
  // the latest stored run of each trap; a run started meanwhile wins
  useEffect(() => {
    fetch("/api/traps")
      .then((r) => (r.ok ? r.json() : {}))
      .then((latest: Record<string, TrapResult>) =>
        setState((p) => ({ ...Object.fromEntries(Object.entries(latest).map(([no, result]) => [no, { status: "idle", result }])), ...p })),
      )
      .catch(() => {});
  }, []);
  const set = (no: number, s: State) => setState((p) => ({ ...p, [no]: s }));

  const run = async (no: number) => {
    set(no, { status: "running", result: state[no]?.result });
    try { set(no, { status: "idle", result: await runTrap(no), fresh: true }); } catch (e) { setState((p) => ({ ...p, [no]: { status: "error", busy: (e as Error).message === "429", result: p[no]?.result } })); }
  };
  const runAll = async () => {
    const queue = traps.filter((x) => x.profile !== null).map((x) => x.no);
    await Promise.all(Array.from({ length: CONCURRENCY }, async () => { for (let n = queue.shift(); n !== undefined; n = queue.shift()) await run(n); }));
  };
  const busy = Object.values(state).some((s) => s.status === "running");
  const shown = open !== null ? state[open]?.result : undefined;

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Button onClick={runAll} disabled={busy} data-tour="traps-run-all">{busy ? t.running : t.runAll}</Button>
        <Badge tone="outline">{t.synthetic}</Badge>
      </div>
      <ol className="flex flex-col">
        {traps.map(({ no, profile }) => {
          const s = state[no];
          return (
            <li key={no} id={`past-${no}`} className="[display:grid] gap-3 border-t border-border py-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
              <div className="flex min-w-0 flex-col gap-2" aria-live="polite">
                <p className="font-medium"><span className="font-mono text-sm text-muted-foreground">{no}. </span>{t.titles[no - 1]}</p>
                {profile === null ? (
                  <p className="text-sm text-muted-foreground">{t.later}</p>
                ) : s?.status === "error" || s?.result ? (
                  <>
                    {s.status === "error" && <p className="text-sm text-bad">{s.busy ? sl.states.busy : sl.states.stepFailed}</p>}
                    {s.result && (
                      <div className="flex flex-wrap gap-4">
                        <ArmBadge arm={s.result.byHand} label={sl.arms.byHand} no={no} />
                        <ArmBadge arm={s.result.fenced} label={sl.arms.fenced} no={no} />
                      </div>
                    )}
                    {s.status === "running" && <p className="text-sm text-muted-foreground">{t.running}</p>}
                    {s.status === "idle" && s.fresh && <p className="text-sm text-ok">{JUST_RAN}</p>}
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground" title={profile !== "none" ? `${t.profile}: ${profile}` : undefined}>{s?.status === "running" ? t.running : t.notRun}</p>
                )}
              </div>
              {profile !== null && (
                <div className="flex gap-2">
                  {s?.result && <Button variant="secondary" size="sm" onClick={() => setOpen(no)} data-tour={`trap${no}-evidence`}>{t.evidence}</Button>}
                  <Button variant={s?.result ? "secondary" : "primary"} size="sm" onClick={() => run(no)} disabled={s?.status === "running"} data-tour={`trap${no}-run`}>
                    {s?.status === "running" ? t.running : s?.status === "error" ? sl.states.retry : t.run}
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <Sheet open={open !== null && !!shown} onOpenChange={(o) => !o && setOpen(null)} title={open ? `${open}. ${t.titles[open - 1]}` : ""} closeLabel={t.close}>
        {shown && (
          <div className="flex flex-col gap-6">
            <ArmEvidence arm={shown.byHand} label={sl.arms.byHand} no={open!} />
            <ArmEvidence arm={shown.fenced} label={sl.arms.fenced} no={open!} />
            {shown.flags.length > 0 && (
              <details className="more">
                <summary>{t.flags}: {shown.flags.length}</summary>
                <ul className="flex flex-col gap-1 pb-2 font-mono text-[13px]">{shown.flags.map((f, i) => <li key={i} className="break-all"><b>{f.kind}</b> {f.subject}</li>)}</ul>
              </details>
            )}
          </div>
        )}
      </Sheet>
    </>
  );
}
