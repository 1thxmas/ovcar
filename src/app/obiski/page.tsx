import type { Metadata } from "next";
import { cookies } from "next/headers";
import { SiteHeader, ToolFooter } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { systemClock } from "@/domain/clock";
import { env } from "@/env";
import { ADMIN_COOKIE, isAdmin, listVisits } from "@/http/admin";
import { sl } from "@/messages/sl";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: `${sl.visits.title} · ${sl.brand}`, robots: { index: false } };

const v = sl.visits;
const when = (d: Date) => d.toLocaleString("sl-SI", { timeZone: "Europe/Ljubljana", dateStyle: "short", timeStyle: "short" });

/** The ADMIN_TOKEN-gated list of real visits. Not linked from navigation. */
export default async function Obiski({ searchParams }: { searchParams: Promise<{ napaka?: string }> }) {
  const q = await searchParams;
  const admin = isAdmin((await cookies()).get(ADMIN_COOKIE)?.value);
  const visits = admin ? await listVisits(getDb(), systemClock.now()) : [];
  return (
    <>
      <SiteHeader />
      <main id="top" className="tool">
        <div className="wrap flex flex-col gap-6">
          <div>
            <h1 className="t-h2">{v.title}</h1>
            <p className="t-lead mt-3 max-w-[60ch]">{v.lead}</p>
          </div>
          {!env().ADMIN_TOKEN ? (
            <p>{v.off}</p>
          ) : !admin ? (
            <form method="post" action="/api/admin/login" className="flex max-w-md flex-col gap-3">
              <label htmlFor="token">{v.token}</label>
              <input id="token" name="token" type="password" autoComplete="current-password" required className="min-h-11 border border-border-strong bg-surface px-3" />
              {q.napaka ? <p role="alert" className="text-bad">{v.wrong}</p> : null}
              <Button type="submit">{v.enter}</Button>
            </form>
          ) : (
            <>
              <p>{v.count(visits.length)}</p>
              {/* the answer first: when, from where, did it buy; landing and click IDs behind Podrobnosti */}
              <ul className="flex max-w-2xl flex-col">
                {visits.map((x, i) => (
                  <li key={i} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-border py-3 text-sm">
                    <span className="tabular-nums">{when(x.at)}</span>
                    <span className="text-muted-foreground">{x.referrerHost ?? v.none} · {x.uaFamily ?? v.none}</span>
                    <span className="ml-auto font-medium">{x.order ? sl.checkout.level[x.order] : v.none}</span>
                  </li>
                ))}
              </ul>
              <details className="more">
                <summary>{"Podrobnosti" /* TODO sl: common.details */}</summary>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-border-strong">
                        {Object.values(v.cols).map((c) => (
                          <th key={c} className="py-2 pr-4 font-medium">{c}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {visits.map((x, i) => (
                        <tr key={i} className="border-b border-border">
                          <td className="py-2 pr-4 tabular-nums">{when(x.at)}</td>
                          <td className="py-2 pr-4 font-mono">{x.funnel ?? v.none}</td>
                          <td className="py-2 pr-4">{x.referrerHost ?? v.none}</td>
                          <td className="py-2 pr-4">{x.uaFamily ?? v.none}</td>
                          <td className="py-2 pr-4 font-mono">{x.platformClickId ?? v.none}</td>
                          <td className="py-2 pr-4">{x.order ? sl.checkout.level[x.order] : v.none}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </>
          )}
        </div>
      </main>
      <ToolFooter />
    </>
  );
}
