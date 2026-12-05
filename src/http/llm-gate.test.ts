import { describe, expect, it } from "vitest";
import { ADMIN_COOKIE } from "./admin";
import { wantsLiveCopy } from "./task1";

describe("live LLM gate", () => {
  it("never uses the live provider for an anonymous request, even with LLM_MODE=live", () => {
    expect(wantsLiveCopy(new Request("http://x/api/task1", { method: "POST" }), "live")).toBe(false);
  });
  it("rejects a forged admin cookie", () => {
    const forged = new Request("http://x/api/task1", { method: "POST", headers: { cookie: `${ADMIN_COOKIE}=forged` } });
    expect(wantsLiveCopy(forged, "live")).toBe(false);
  });
});
