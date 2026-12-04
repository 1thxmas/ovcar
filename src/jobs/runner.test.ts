import { describe, expect, it } from "vitest";
import { z } from "zod";
import { systemClock } from "@/domain/clock";
import { testDb } from "../../tests/helpers";
import { createJob, runNextStep, type JobDef } from "./runner";

let calls = 0;
let failOnce = true;
const def: JobDef<{ n: number }> = {
  kind: "test-job",
  input: z.object({ n: z.number() }),
  steps: () => [
    { key: "a", title: "A", run: async ({ log }) => { calls++; log("a ran"); return { a: 1 }; } },
    { key: "b", title: "B", run: async ({ prior }) => { if (failOnce) { failOnce = false; throw new Error("killed mid-job"); } return { sawA: prior.a }; } },
  ],
};

describe("job runner", () => {
  it("a step killed mid-job recovers on retry; completed steps stay completed", async () => {
    const db = await testDb();
    const id = await createJob(db, systemClock, def, { n: 1 });
    await runNextStep(db, systemClock, def, id);
    const failed = await runNextStep(db, systemClock, def, id);
    expect(failed?.steps[1]).toMatchObject({ status: "failed", attempts: 1 });
    expect(failed?.steps[1]?.log.at(-1)).toContain("killed mid-job");
    const done = await runNextStep(db, systemClock, def, id);
    expect(done).toMatchObject({ status: "done" });
    expect(done?.steps[1]).toMatchObject({ status: "done", attempts: 2, output: { sawA: { a: 1 } } });
    expect(calls).toBe(1);
    await runNextStep(db, systemClock, def, id);
    expect(calls).toBe(1);
  });
});
