import { commitSha, env } from "@/env";
import { sl } from "@/messages/sl";

export const NAV = [
  { href: "/kanal", label: sl.nav.kanal },
  { href: "/pasti", label: sl.nav.pasti },
  { href: "/rentgen", label: sl.nav.rentgen },
  { href: "/how", label: sl.nav.how },
] as const;

// The one primary action starts the autopilot tour (brief §7); it begins on Task 1.
export const PRIMARY_HREF = "/kanal/1?tour=1";
const DEFAULT_REPO = "https://github.com/1thxmas/petstile-demo";
export const repoUrl = () => env().REPO_URL ?? DEFAULT_REPO;

const Arrow = () => (
  <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
    <path className="m-arrow__stem" d="M1 6h8" />
    <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
  </svg>
);

/** Plain <a> links on purpose: the kit's scripts initialise once per document load. */
export function SiteHeader({ current }: { current?: string }) {
  // the kit's motion.js marks the bar (data-m-nav) before React hydrates
  return (
    <header className="nav nav--centre" suppressHydrationWarning>
      <div className="wrap nav__bar">
        <a className="skip-link" href="#top">{sl.skip}</a>
        <a className="nav__logo" href="/"><span className="mark" data-mark="ring" aria-hidden="true" />{sl.brand}</a>
        <nav className="nav__links" aria-label="Glavna">
          {NAV.map((n) => (
            <div className="nav__item" key={n.href}>
              <a className="nav__link" href={n.href} aria-current={current === n.href ? "page" : undefined}>{n.label}</a>
            </div>
          ))}
        </nav>
        <div className="nav__actions">
          <a className="btn btn--primary" href={PRIMARY_HREF}>{sl.hero.primary}</a>
        </div>
        <button className="nav__toggle" type="button" aria-expanded="false" aria-label={sl.menu}>
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 5h14M2 13h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
        </button>
      </div>
    </header>
  );
}

function modesLine() {
  const e = env();
  const live = [e.LLM_MODE === "live" && "LLM", e.META_INSIGHTS_MODE === "live" && "Insights", e.META_CAPI_MODE === "test" && "CAPI test", e.KLAVIYO_MODE === "live" && "Klaviyo"].filter(Boolean);
  return live.length ? live.join(", ") : sl.footer.fixture;
}

/** The close and footer in one screen (dealt: footer-statement, close-word). */
export function SiteFooter() {
  const f = sl.footer;
  return (
    <footer className="footer closing footer--statement" id="contact" aria-labelledby="close-h">
      <div className="wrap">
        <div className="closing__cta close--word">
          <div className="section-head--split">
            <div><h2 id="close-h">{f.closeH}</h2><p className="t-lead">{f.closeLead}</p></div>
            <a className="btn btn--primary" href={PRIMARY_HREF}>{sl.hero.primary}<Arrow /></a>
          </div>
          <p className="close__word" aria-hidden="true">{sl.brand}</p>
        </div>
        <div className="closing__links">
          <div className="grid">
            <div className="span-6 stack-4">
              <a className="nav__logo" href="/"><span className="mark" data-mark="ring" aria-hidden="true" />{sl.brand}</a>
              <p className="footer__lede">{f.lede}</p>
            </div>
            <div className="span-3 footer__col"><h3>{f.groups.tool}</h3><ul>
              {NAV.map((n) => <li key={n.href}><a href={n.href}>{n.label}</a></li>)}
            </ul></div>
            <div className="span-3 footer__col"><h3>{f.groups.about}</h3><ul>
              <li><a href="/prva-dva-tedna">{f.firstWeeks}</a></li>
              <li><a href={repoUrl()}>{f.repo}</a></li>
            </ul></div>
          </div>
          <div className="footer__legal">
            <span>{f.commit} <code>{commitSha()}</code> · {f.modes}: {modesLine()}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

/** Tool screens: one line with the repo link, commit and modes. */
export function ToolFooter() {
  return (
    <footer className="border-t border-border py-6 text-sm text-muted-foreground">
      <div className="wrap flex flex-wrap gap-x-4 gap-y-1">
        <a className="link" href="/prva-dva-tedna">{sl.footer.firstWeeks}</a>
        <a className="link" href={repoUrl()}>{sl.footer.repo}</a>
        <span>{sl.footer.commit} <code>{commitSha()}</code></span>
        <span>{sl.footer.modes}: {modesLine()}</span>
      </div>
    </footer>
  );
}

export { Arrow };
