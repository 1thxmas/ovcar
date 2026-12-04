import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { clicks } from "@/db/schema";
import { SECRET, testDb } from "../../tests/helpers";
import { trap } from "./t5";

describe("trap 5: gclid stripped by a redirect", () => {
  it("by hand: Google orders without click ID or campaign, flag raised; fenced: parameters kept, no flag", async () => {
    const db = await testDb();
    const r = await trap.run({ db, simRunId: `t5-${randomUUID()}`, secret: SECRET });
    expect(r.profile).toBe("chrome-desktop");
    expect(r.byHand).toMatchObject({
      outcome: "params_lost",
      asExpected: true,
      facts: { platformConversions: 3, storeGoogleOrders: 3, ordersWithClickId: 0, ordersWithCampaign: 0, gclidOnLanding: false, flagged: true },
    });
    expect(r.fenced).toMatchObject({
      outcome: "params_kept",
      asExpected: true,
      facts: { platformConversions: 3, storeGoogleOrders: 3, ordersWithClickId: 3, ordersWithCampaign: 3, gclidOnLanding: true, flagged: false },
    });
    expect(r.flags.map((f) => f.kind)).toEqual(["google_no_click_id"]);
    expect(r.flags[0]!.detail).toMatchObject({ googleOrders: 3, withoutClickId: 3, shareBp: 10_000 });
    const fencedClick = r.fenced.rows.find((x) => x.table === "clicks")!;
    const [c] = await db.select().from(clicks).where(eq(clicks.id, fencedClick.id));
    expect(c).toMatchObject({ gclid: expect.stringMatching(/^Cj0KCQf/), gbraid: expect.stringMatching(/^0AAAAAf/), wbraid: expect.stringMatching(/^CjkKf/), utmCampaign: "jf-search" });
  });
});
