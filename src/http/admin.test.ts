import { describe, expect, it } from "vitest";
process.env.ADMIN_TOKEN = "admin-token-for-tests";
process.env.APP_SECRET = "test-secret-0123456789abcdef";
import { ADMIN_COOKIE, handleAdminLogin, isAdmin } from "./admin";
import type { Deps } from "./deps";
import { systemClock } from "@/domain/clock";

const deps = { clock: systemClock, secret: process.env.APP_SECRET } as unknown as Deps;
const login = (token: string) =>
  handleAdminLogin(new Request("http://shop.test/api/admin/login", { method: "POST", body: new URLSearchParams({ token }), headers: { "x-forwarded-for": `10.0.0.${Math.random()}` } }), deps, {});

describe("admin gate", () => {
  it("a wrong token sets no cookie; the right one sets a MAC that isAdmin accepts, never the token", async () => {
    const bad = await login("nope");
    expect(bad.headers.get("set-cookie")).toBeNull();
    expect(bad.headers.get("location")).toContain("napaka");
    const good = await login("admin-token-for-tests");
    const cookie = good.headers.get("set-cookie")!;
    expect(cookie).toContain("HttpOnly");
    expect(cookie).not.toContain("admin-token-for-tests");
    const value = cookie.split(";")[0]!.slice(ADMIN_COOKIE.length + 1);
    expect(isAdmin(value)).toBe(true);
    expect(isAdmin(value.slice(0, -1) + "x")).toBe(false);
    expect(isAdmin(null)).toBe(false);
  });
});
