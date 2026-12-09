import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { TOUR, alreadyDone, isEndStep } from "./steps";

const driver = readFileSync(path.resolve("src/components/tour/driver.tsx"), "utf8");
const fenceStep = TOUR.find((s) => s.doneWhen.kind === "job")!;

describe("tour on shared demo state (QA ship-2 #4, R2-4)", () => {
  it("resets Task 1 once, only when a fresh tour starts (?tour=1), so the visitor sees the before first", () => {
    expect(driver.match(/api\/task1\/reset/g)?.length).toBe(1);
    const at = driver.indexOf("api/task1/reset");
    expect(driver.lastIndexOf('get("tour") === "1"', at)).toBeGreaterThan(-1);
    expect(driver.slice(at, at + 400)).toMatch(/location\.replace/);
  });

  it("treats the fenced step as done when someone already finished the job, so it shows the run instead of clicking", () => {
    expect(fenceStep.action).toBe("click");
    expect(alreadyDone(fenceStep, "done")).toBe(true);
    expect(alreadyDone(fenceStep, "running")).toBe(false);
    expect(alreadyDone(fenceStep, null)).toBe(false);
    expect(driver).toMatch(/step\.action === "click" && !skip/);
  });

  it("does not treat other steps as already done", () => {
    for (const s of TOUR.filter((x) => x.doneWhen.kind !== "job")) expect(alreadyDone(s, "done")).toBe(false);
  });

  it("makes only the last step the end card, which offers only Zapri", () => {
    expect(TOUR.map((_, i) => isEndStep(i))).toEqual(TOUR.map((_, i) => i === TOUR.length - 1));
    expect(TOUR.at(-1)!.caption).toBe("j");
    expect(driver).toMatch(/state\.status === "done" \|\| isEndStep\(state\.i\)/);
  });
});
