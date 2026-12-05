import { describe, expect, it } from "vitest";
import { DAY, HOUR, VirtualClock } from "@/domain/clock";
import { emailKey, stitch, type StitchClick, type VisitorIdentity } from "./stitch";

const SALT = "test-salt";
const t0 = Date.UTC(2026, 10, 1, 12);
const at = (ms: number) => new Date(t0 + ms);
const click = (id: string, visitorId: string, ms: number, paid = true): StitchClick => ({ id, visitorId, ts: at(ms), paid });

describe("emailKey", () => {
  it("normalises case, whitespace and +tag before hashing", () => {
    const k = emailKey("lena.berger@kunden.example", SALT);
    expect(emailKey("  Lena.Berger+neu@Kunden.EXAMPLE ", SALT)).toBe(k);
    expect(k).toMatch(/^[0-9a-f]{64}$/);
  });
  it("depends on the salt and refuses an empty one", () => {
    expect(emailKey("a@b.example", "s1")).not.toBe(emailKey("a@b.example", "s2"));
    expect(() => emailKey("a@b.example", "")).toThrow(/salt/);
  });
  it("differs per person and never contains the email", () => {
    const k = emailKey("lena@kunden.example", SALT);
    expect(k).not.toBe(emailKey("jonas@kunden.example", SALT));
    expect(k).not.toContain("lena");
  });
  it("rejects a non-email", () => {
    expect(() => emailKey("not-an-email", SALT)).toThrow();
  });
});

describe("stitch", () => {
  const lenaKey = emailKey("lena@kunden.example", SALT);
  const jonasKey = emailKey("jonas@kunden.example", SALT);
  const identities: VisitorIdentity[] = [
    { visitorId: "v-lena-phone", emailKey: lenaKey },
    { visitorId: "v-jonas", emailKey: jonasKey },
  ];
  const clicks = [
    click("c1", "v-lena-phone", 0),
    click("c2", "v-jonas", 1 * HOUR),
    click("c3", "v-lena-laptop", 2 * DAY, false),
    click("c0", "v-lena-phone", -10 * DAY),
    click("c9", "v-lena-phone", 5 * DAY), // after "now": ignored
  ];
  const clock = new VirtualClock(at(3 * DAY));

  it("joins the returning visitor's new click to earlier clicks by email key", () => {
    const r = stitch({ clock, salt: SALT, email: " LENA+fb@Kunden.example", visitorId: "v-lena-laptop", clicks, identities });
    expect(r.visitorIds).toEqual(["v-lena-laptop", "v-lena-phone"]);
    expect(r.clicks.map((c) => c.id)).toEqual(["c1", "c3"]);
    expect(r.latestPaid?.id).toBe("c1");
    expect(r.identity).toEqual({ visitorId: "v-lena-laptop", emailKey: lenaKey });
  });

  it("never leaks another visitor's clicks", () => {
    const r = stitch({ clock, salt: SALT, email: "lena@kunden.example", visitorId: "v-lena-laptop", clicks, identities });
    expect(r.visitorIds).not.toContain("v-jonas");
    expect(r.clicks.some((c) => c.visitorId === "v-jonas")).toBe(false);
    const j = stitch({ clock, salt: SALT, email: "jonas@kunden.example", visitorId: "v-new", clicks, identities });
    expect(j.clicks.map((c) => c.id)).toEqual(["c2"]);
  });

  it("does not stitch across salts", () => {
    const r = stitch({ clock, salt: "other-salt", email: "lena@kunden.example", visitorId: "v-lena-laptop", clicks, identities });
    expect(r.visitorIds).toEqual(["v-lena-laptop"]);
    expect(r.latestPaid).toBeNull();
  });

  it("uses the injected clock for the window", () => {
    const late = new VirtualClock(at(8 * DAY));
    const r = stitch({ clock: late, salt: SALT, email: "lena@kunden.example", visitorId: "v-lena-laptop", clicks, identities });
    expect(r.clicks.map((c) => c.id)).toEqual(["c3", "c9"]);
    expect(r.latestPaid?.id).toBe("c9");
  });

  it("returns no raw email anywhere", () => {
    const r = stitch({ clock, salt: SALT, email: "Lena@Kunden.example", visitorId: "v-lena-laptop", clicks, identities });
    expect(JSON.stringify(r).toLowerCase()).not.toContain("kunden.example");
  });
});
