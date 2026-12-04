import type { Clock } from "@/domain/clock";

/** A synthetic browser: one cookie jar per host, a virtual clock, and a profile's cookie rules. */
export interface Profile {
  name: "chrome-desktop" | "safari-itp" | "ig-inapp-ios";
  userAgent: string;
}

export const PROFILES: Record<Profile["name"], Profile> = {
  "chrome-desktop": {
    name: "chrome-desktop",
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36",
  },
  "safari-itp": {
    name: "safari-itp",
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  },
  "ig-inapp-ios": {
    name: "ig-inapp-ios",
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0",
  },
};

interface Cookie {
  value: string;
  expiresAt: number;
  setBy: "server" | "script";
}

export interface Hop {
  url: string;
  status: number;
  /** Virtual time of the request, ms since epoch. */
  t: number;
}

export class Browser {
  private jars = new Map<string, Map<string, Cookie>>();
  private handedOff = false;
  readonly hops: Hop[] = [];
  constructor(
    readonly profile: Profile,
    readonly clock: Clock,
    private dispatch: (req: Request) => Promise<Response>,
  ) {}

  /** The profile whose rules apply now: after an in-app handoff, the system browser's (iOS: Safari). */
  get activeProfile(): Profile {
    return this.handedOff ? PROFILES["safari-itp"] : this.profile;
  }

  private jar(host: string) {
    let j = this.jars.get(host);
    if (!j) this.jars.set(host, (j = new Map()));
    return j;
  }

  cookieHeader(host: string): string {
    const now = this.clock.now().getTime();
    return [...this.jar(host)].filter(([, c]) => c.expiresAt > now).map(([k, c]) => `${k}=${encodeURIComponent(c.value)}`).join("; ");
  }

  getCookie(host: string, name: string): string | null {
    const c = this.jar(host).get(name);
    return c && c.expiresAt > this.clock.now().getTime() ? c.value : null;
  }

  /**
   * document.cookie = ... from a page's script. Safari ITP caps its lifetime (brief §9): 24 h when the
   * landing URL carried a click ID, else 7 days. Server-set HttpOnly cookies are not capped.
   */
  setScriptCookie(host: string, name: string, value: string, landingUrlHadClickId: boolean, maxAgeMs = 90 * 86_400_000): void {
    let life = maxAgeMs;
    if (this.activeProfile.name === "safari-itp") life = Math.min(life, (landingUrlHadClickId ? 1 : 7) * 86_400_000);
    this.jar(host).set(name, { value, expiresAt: this.clock.now().getTime() + life, setBy: "script" });
  }

  /**
   * The in-app browser hands the page to the system browser. Their cookie jars are not shared, so
   * every cookie is gone; later requests carry the system browser's user agent and rules.
   */
  handoffToSystemBrowser(): void {
    if (this.profile.name !== "ig-inapp-ios") throw new Error(`${this.profile.name} has no system-browser handoff`);
    this.jars.clear();
    this.handedOff = true;
  }

  private storeSetCookie(host: string, header: string | null) {
    if (!header) return;
    for (const line of header.split(/,(?=\s*[A-Za-z0-9_]+=)/)) {
      const [pair = "", ...attrs] = line.split(";").map((s) => s.trim());
      const [name = "", ...v] = pair.split("=");
      const maxAge = attrs.find((a) => /^max-age=/i.test(a));
      const life = maxAge ? Number(maxAge.split("=")[1]) * 1000 : 365 * 86_400_000;
      this.jar(host).set(name, { value: decodeURIComponent(v.join("=")), expiresAt: this.clock.now().getTime() + life, setBy: "server" });
    }
  }

  async request(url: string, init: { method?: "GET" | "POST"; body?: unknown; referer?: string } = {}): Promise<Response> {
    const u = new URL(url);
    const t = this.clock.now().getTime();
    const headers = new Headers({ "user-agent": this.activeProfile.userAgent });
    const cookie = this.cookieHeader(u.host);
    if (cookie) headers.set("cookie", cookie);
    if (init.referer) headers.set("referer", init.referer);
    if (init.body !== undefined) headers.set("content-type", "application/json");
    const res = await this.dispatch(
      new Request(url, { method: init.method ?? "GET", headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) }),
    );
    this.storeSetCookie(u.host, res.headers.get("set-cookie"));
    this.hops.push({ url, status: res.status, t });
    return res;
  }

  /** GET and follow redirects; returns the final response and its URL. */
  async navigate(url: string, referer?: string): Promise<{ res: Response; url: string }> {
    let current = url;
    let res = await this.request(current, { referer });
    for (let i = 0; i < 10 && res.status >= 300 && res.status < 400; i++) {
      const loc = res.headers.get("location");
      if (!loc) break;
      current = new URL(loc, current).toString();
      res = await this.request(current);
    }
    return { res, url: current };
  }
}
