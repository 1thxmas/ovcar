import type { Metadata } from "next";
import { repoUrl, SiteHeader, ToolFooter } from "@/components/shell";
import { env } from "@/env";
import { sl } from "@/messages/sl";

export const metadata: Metadata = {
  title: `${sl.how.title} · ${sl.brand}`,
  description: sl.how.lead,
  openGraph: { type: "article", siteName: sl.brand, locale: "sl_SI", title: `${sl.how.title} · ${sl.brand}`, description: sl.how.lead, url: "/how", images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: sl.og.alt }] },
};

const t = sl.how;
function Src({ path, label }: { path: string; label: string }) {
  return <p className="text-sm"><a className="link" href={`${repoUrl()}/blob/${env().VERCEL_GIT_COMMIT_SHA ?? "HEAD"}/${path}`}>{label}</a></p>;
}

const SECTIONS = [
  { id: "zakaj", h: t.mine.h },
  { id: "naloga", h: t.brief.h },
  { id: "odlocitve", h: t.decisions.h },
  { id: "jamstva", h: t.guarantees.h },
  { id: "dnevnik", h: t.log.h },
  { id: "meje", h: t.limits.h },
] as const;

/** /how (brief §3, ship line 3): the author's own choices first, then the brief, the decisions, the guarantees with their control arms, the log, the limits. */
export default function HowPage() {
  return (
    <>
      <SiteHeader current="/how" />
      <main id="top" className="tool">
        <div className="wrap flex max-w-[72ch] flex-col gap-12 py-12">
          <header className="flex flex-col gap-4">
            <h1 className="t-h2">{t.title}</h1>
            <p className="t-lead">{t.lead}</p>
            <nav aria-label={t.toc}>
              <ul className="flex flex-wrap gap-x-4 gap-y-1">
                {SECTIONS.map((s) => <li key={s.id}><a className="link inline-flex min-h-11 items-center" href={`#${s.id}`}>{s.h}</a></li>)}
              </ul>
            </nav>
          </header>

          <section id="zakaj" className="flex flex-col gap-4" aria-labelledby="zakaj-h">
            <h2 id="zakaj-h" className="t-h3">{t.mine.h}</h2>
            {t.mine.paras.map((p) => <p key={p}>{p}</p>)}
          </section>

          <section id="naloga" className="flex flex-col gap-4" aria-labelledby="naloga-h">
            <h2 id="naloga-h" className="t-h3">{t.brief.h}</h2>
            {t.brief.paras.map((p) => <p key={p}>{p}</p>)}
            <h3 className="font-medium">{t.brief.shipH}</h3>
            <ol className="flex flex-col gap-2">
              {t.brief.ship.map((s) => <li key={s.n} className="flex gap-3"><b className="tabular-nums">{s.n}</b><span>{s.text}</span></li>)}
            </ol>
            <p className="text-sm text-muted-foreground">{t.brief.shipNote}</p>
            <Src path="docs/BRIEF.md" label={`${t.source}: ${t.original}`} />
          </section>

          <section id="odlocitve" className="flex flex-col gap-4" aria-labelledby="odlocitve-h">
            <h2 id="odlocitve-h" className="t-h3">{t.decisions.h}</h2>
            <p className="text-muted-foreground">{t.decisions.lead}</p>
            <dl className="flex flex-col border-t border-border">
              {t.decisions.items.map((d) => (
                <div key={d.id} className="flex gap-4 border-b border-border py-3" title={d.id}>
                  <dt className="sr-only">{d.id}</dt>
                  <dd>{d.text}</dd>
                </div>
              ))}
            </dl>
            <Src path="PLAN.md" label={t.decisions.all} />
          </section>

          <section id="jamstva" className="flex flex-col gap-4" aria-labelledby="jamstva-h">
            <h2 id="jamstva-h" className="t-h3">{t.guarantees.h}</h2>
            <p className="text-muted-foreground">{t.guarantees.lead}</p>
            <ul className="flex flex-col border-t border-border">
              {t.guarantees.rows.map((r) => (
                <li key={r.what} className="flex flex-col gap-2 border-b border-border py-4">
                  <span className="flex flex-wrap items-baseline justify-between gap-2"><b>{r.what}</b>{/* a screen link helps a marketer; a source path does not (voice.md rule 8) */}{r.where.startsWith("/") ? <a className="link text-[13px]" href={r.where}>{r.where}</a> : null}</span>
                  <span className="text-sm"><span className="text-bad">{t.guarantees.cols.hand}:</span> {r.hand}</span>
                  <span className="text-sm"><span className="text-ok">{t.guarantees.cols.fenced}:</span> {r.fenced}</span>
                </li>
              ))}
            </ul>
          </section>

          <section id="dnevnik" className="flex flex-col gap-4" aria-labelledby="dnevnik-h">
            <h2 id="dnevnik-h" className="t-h3">{t.log.h}</h2>
            <p className="text-muted-foreground">{t.log.lead}</p>
            <ol className="flex flex-col border-t border-border">
              {t.log.items.map((l) => (
                <li key={l.when} className="flex flex-col gap-1 border-b border-border py-3">
                  <b className="text-sm">{l.when}</b>
                  <span>{l.text}</span>
                </li>
              ))}
            </ol>
            <Src path="docs/BUILD_LOG.md" label={t.log.all} />
          </section>

          <section id="meje" className="flex flex-col gap-4" aria-labelledby="meje-h">
            <h2 id="meje-h" className="t-h3">{t.limits.h}</h2>
            <ul className="flex list-disc flex-col gap-2 pl-5">
              {t.limits.items.map((x) => <li key={x}>{x}</li>)}
            </ul>
          </section>
        </div>
      </main>
      <ToolFooter />
    </>
  );
}
