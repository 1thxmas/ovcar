"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { sl } from "@/messages/sl";
import { MIN_DWELL_MS, STEP_TIMEOUT_MS, TOUR, alreadyDone, isEndStep, type DoneWhen, type TourStep } from "@/tour/steps";

const KEY = "ovc-tour";
type Saved = { i: number; paused: boolean };
type Status = "running" | "paused" | "failed" | "done";
const t = sl.tour;

const load = (): Saved | null => {
  try { return JSON.parse(sessionStorage.getItem(KEY) ?? "null"); } catch { return null; }
};
const save = (s: Saved | null) => (s ? sessionStorage.setItem(KEY, JSON.stringify(s)) : sessionStorage.removeItem(KEY));
const sel = (id: string) => document.querySelector<HTMLElement>(`[data-tour="${id}"]`);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const json = async (url: string) => {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
};
const trapState = async (no: number) => JSON.stringify((await json("/api/traps"))[no] ?? null);

class Cancelled extends Error {}

/** Wait until `test` passes, checking every 300 ms; throws after the step timeout or when cancelled. */
async function until(test: () => Promise<boolean> | boolean, alive: () => boolean, deadline: number) {
  for (;;) {
    if (!alive()) throw new Cancelled();
    if (await Promise.resolve().then(test).catch(() => false)) return;
    if (Date.now() > deadline) throw new Error("timeout");
    await sleep(300);
  }
}

function doneTest(d: DoneWhen, before: string | null): () => Promise<boolean> | boolean {
  switch (d.kind) {
    case "dom": return () => !!sel(d.tour);
    case "job": return async () => (await json("/api/task1"))?.status === d.status;
    case "trap": return async () => (await trapState(d.no)) !== before;
    case "dwell": return () => true;
  }
}

function captionFor(step: TourStep): string {
  if (step.caption !== "b") return t.captions[step.caption];
  const el = sel("task1-hand-result");
  return t.captions.b.replace("{n}", el?.dataset.n ?? "?").replace("{m}", el?.dataset.m ?? "?");
}

type View = { i: number; status: Status; caption: string };
type Ctx = { run: { current: number }; inFlight: { current: boolean }; setState: (f: View | null | ((s: View | null) => View | null)) => void };

async function runStep(i: number, ctx: Ctx): Promise<void> {
  const { run, inFlight, setState } = ctx;
  const go = (n: number) => runStep(n, ctx);
  const me = ++run.current;
  const alive = () => run.current === me;
  inFlight.current = false;
  if (i >= TOUR.length) { save(null); setState({ i: TOUR.length - 1, status: "done", caption: t.captions.j }); return; }
  const step = TOUR[i]!;
  save({ i, paused: false });
  if (location.pathname !== step.route) { location.assign(step.route); return; }
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); // close an open drawer
  // the end card offers only Zapri at once (QA R2-4)
  if (isEndStep(i)) { save(null); setState({ i, status: "done", caption: captionFor(step) }); return; }
  const shownAt = Date.now();
  const deadline = shownAt + STEP_TIMEOUT_MS;
  setState({ i, status: "running", caption: step.caption === "b" ? "" : t.captions[step.caption] });
  inFlight.current = true;
  try {
    // never reset Task 1: the state is shared (QA #4). A fenced job someone already finished is shown as is.
    const skip = step.doneWhen.kind === "job" && alreadyDone(step, (await json("/api/task1").catch(() => null))?.status);
    const ready = () => {
      const el = step.target ? sel(step.target) : null;
      return el && (skip || !(el as HTMLButtonElement).disabled) ? el : null;
    };
    if (step.target) {
      await until(() => !!ready(), alive, deadline);
      const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
      ready()?.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "auto" });
    }
    setState({ i, status: "running", caption: captionFor(step) });
    const before = step.doneWhen.kind === "trap" ? await trapState(step.doneWhen.no) : null;
    if (step.action === "click" && !skip) ready()?.click();
    // A click can land on server-rendered HTML whose island has not hydrated yet (seen on /rentgen in dev):
    // nothing happens and the step times out. For steps that wait on the page, click again every 2 s while
    // the target is still enabled; a busy or finished button is disabled, so nothing runs twice.
    let clickedAt = Date.now();
    const test = doneTest(step.doneWhen, before);
    const retryClick = step.action === "click" && !skip && step.doneWhen.kind === "dom";
    await until(async () => {
      if (await test()) return true;
      if (retryClick && Date.now() - clickedAt > 2_000) { clickedAt = Date.now(); ready()?.click(); }
      return false;
    }, alive, deadline);
    if (step.doneWhen.kind === "dom") sel(step.doneWhen.tour)?.scrollIntoView({ block: "start" });
    await until(() => Date.now() - shownAt >= MIN_DWELL_MS, alive, Infinity);
    inFlight.current = false;
    // paused mid-step: the step finishes, then the tour waits at the next one
    if (load()?.paused) { save({ i: i + 1, paused: true }); setState((s) => s && { ...s, status: "paused" }); return; } // counter and caption stay on this step; resume starts the next
    void go(i + 1);
  } catch (e) {
    inFlight.current = false;
    if (e instanceof Cancelled) return;
    setState({ i, status: "failed", caption: captionFor(step) });
  }
}

/**
 * The autopilot (brief §7). Started by `?tour=1` or the primary button; survives page loads through
 * sessionStorage. Per step: go to the route, scroll the target into view, call the same handler a tap
 * would (element.click()), wait for the done-when predicate on real state, keep the caption up for
 * at least 2.5 s. A failed step stops on the error card.
 */
export function TourDriver() {
  const [state, setState] = useState<View | null>(null);
  const run = useRef(0);
  const inFlight = useRef(false);

  const exit = useCallback(() => {
    run.current++;
    save(null);
    setState(null);
  }, []);

  const go = useCallback((i: number) => runStep(i, { run, inFlight, setState }), []);

  useEffect(() => {
    const url = new URL(location.href);
    if (url.searchParams.get("tour") === "1") {
      url.searchParams.delete("tour");
      history.replaceState(null, "", url.pathname + url.search + url.hash);
      save({ i: 0, paused: false });
    }
    const s = load();
    if (!s) return;
    const at = Math.min(s.i, TOUR.length - 1);
    const timer = setTimeout(() => (s.paused ? setState({ i: at, status: "paused", caption: t.captions[TOUR[at]!.caption] }) : void go(s.i)), 0);
    return () => clearTimeout(timer);
  }, [go]);

  useEffect(() => {
    (window as unknown as { __tour?: unknown }).__tour = state && { i: state.i, total: TOUR.length, status: state.status };
  }, [state]);

  if (!state) return null;
  const pause = () => { save({ i: state.i, paused: true }); setState({ ...state, status: "paused" }); };
  const resume = () => {
    if (inFlight.current) { save({ i: state.i, paused: false }); setState({ ...state, status: "running" }); }
    else void go(load()?.i ?? state.i);
  };

  return (
    <div className="tour-bar" role="region" aria-label={t.label} aria-live="polite">
      <div className="wrap tour-bar__in">
        <p className="tour-bar__step">{t.step(state.i + 1, TOUR.length)}</p>
        {state.status === "failed" ? (
          <p className="tour-bar__caption text-bad">{sl.states.stepFailed}</p>
        ) : (
          <p className="tour-bar__caption">{state.caption}</p>
        )}
        <div className="tour-bar__actions">
          {state.status === "failed" ? (
            <>
              <button type="button" className="btn btn--primary btn--sm" onClick={() => void go(state.i)}>{sl.states.retry}</button>
              <button type="button" className="btn btn--secondary btn--sm" onClick={exit}>{sl.states.manual}</button>
            </>
          ) : state.status === "done" || isEndStep(state.i) ? (
            <button type="button" className="btn btn--primary btn--sm" onClick={exit}>{t.close}</button>
          ) : (
            <>
              {state.status === "paused" ? (
                <button type="button" className="btn btn--primary btn--sm" onClick={resume}>{t.resume}</button>
              ) : (
                <button type="button" className="btn btn--secondary btn--sm" onClick={pause}>{t.pause}</button>
              )}
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => void go(state.i + 1)}>{t.skip}</button>
              <button type="button" className="btn btn--secondary btn--sm" onClick={exit}>{t.exit}</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
