/**
 * The autopilot tour is data (brief §7): ordered steps of route, target (a data-tour id), action,
 * caption key and a done-when predicate on real job or trap state. The driver in
 * src/components/tour/driver.tsx runs it; nothing here touches the DOM.
 */
export type CaptionKey = "a" | "b" | "c" | "d" | "e" | "f" | "g" | "h" | "i" | "j";

export type DoneWhen =
  | { kind: "dom"; tour: string } // an element the real response rendered
  | { kind: "job"; status: "done" } // GET /api/task1 reports the fenced job done
  | { kind: "trap"; no: number } // GET /api/traps holds a run of this trap newer than the step's start
  | { kind: "dwell" }; // nothing to wait for but the caption

export interface TourStep {
  route: string;
  target: string | null;
  action: "click" | "none";
  caption: CaptionKey;
  doneWhen: DoneWhen;
}

export const TOUR: TourStep[] = [
  { route: "/kanal/1", target: "task1-hand-run", action: "click", caption: "a", doneWhen: { kind: "dom", tour: "task1-hand-result" } },
  { route: "/kanal/1", target: "task1-hand-result", action: "none", caption: "b", doneWhen: { kind: "dwell" } },
  { route: "/kanal/1", target: "task1-fence-run", action: "click", caption: "c", doneWhen: { kind: "job", status: "done" } },
  { route: "/kanal/1", target: "task1-price", action: "click", caption: "d", doneWhen: { kind: "dom", tour: "task1-price-result" } },
  // Request 2 (fresh-eyes review: the tour showed only request 1). Each Task 2 run is isolated, so pressing it is safe for every visitor.
  { route: "/kanal/2", target: "task2-hand-run", action: "click", caption: "e", doneWhen: { kind: "dom", tour: "task2-hand-result" } },
  { route: "/kanal/2", target: "task2-fence-run", action: "click", caption: "f", doneWhen: { kind: "dom", tour: "task2-fence-result" } },
  { route: "/pasti", target: "trap4-run", action: "click", caption: "g", doneWhen: { kind: "trap", no: 4 } },
  { route: "/pasti", target: "trap4-evidence", action: "click", caption: "h", doneWhen: { kind: "dom", tour: "trap-sheet" } },
  { route: "/rentgen", target: "rentgen-toggle", action: "click", caption: "i", doneWhen: { kind: "dom", tour: "rentgen-raw" } },
  { route: "/", target: null, action: "none", caption: "j", doneWhen: { kind: "dwell" } },
];

/**
 * Demo state is shared by every visitor (QA ship-2 #4), so the tour never resets Task 1. When the fenced
 * job is already done, its step shows the finished run: no click (the button is disabled), done at once.
 */
export function alreadyDone(step: TourStep, jobStatus: string | null | undefined): boolean {
  return step.doneWhen.kind === "job" && jobStatus === step.doneWhen.status;
}

/** The last step is the end card: it offers only Zapri (QA R2-4), never pause, skip or exit. */
export const isEndStep = (i: number): boolean => i >= TOUR.length - 1;

/** Brief §7: no fixed timers except a minimum caption dwell and a per-step timeout. */
export const MIN_DWELL_MS = 4_800; // ten steps in about 60 s, as the button says (owner: 8.5 s felt slow; captions are now a few words)
export const STEP_TIMEOUT_MS = 20_000;
