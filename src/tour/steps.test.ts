import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { TOUR, alreadyDone, isEndStep } from "./steps";

const driver = readFileSync(path.resolve("src/components/tour/driver.tsx"), "utf8");
const fenceStep = TOUR.find((s) => s.doneWhen.kind === "job")!;

describe("tour on shared demo state (QA ship-2 #4, R2-4)", () => {
  it("never resets Task 1: the driver has no call to the reset endpoint", () => {
    expect(driver).not.toMatch(/api\/task1\/reset/);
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
