import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { SECRET, testDb } from "../../tests/helpers";
import { trap } from "./t8";

describe("trap 8: uploaded but not spending", () => {
  it("by hand: the status says ACTIVE and nothing is flagged; fenced: not_spending with a likely cause, controls quiet", async () => {
    const db = await testDb();
    const r = await trap.run({ db, simRunId: `t8-${randomUUID()}`, secret: SECRET });
    expect(r.byHand).toMatchObject({ outcome: "no_flag", asExpected: true, facts: { status: "ACTIVE", flagged: false } });
    expect(r.fenced).toMatchObject({ outcome: "flag_raised", asExpected: true, facts: { flagged: true, likelyCause: "ad set is PAUSED", controlsFlagged: 0 } });
    expect(r.flags).toHaveLength(1);
    expect(r.flags[0]).toMatchObject({ kind: "not_spending", detail: { hoursLive: 72, likelyCause: "ad set is PAUSED" } });
    // The flag is on the fenced arm's ad, never on the by-hand one.
    expect(r.byHand.rows.map((x) => x.id)).not.toContain(r.flags[0]!.subject);
  });
});
