import type { Metadata } from "next";
import { SiteHeader, ToolFooter } from "@/components/shell";
import { RentgenViews } from "@/components/rentgen/views";
import { getDb } from "@/db/client";
import { sl } from "@/messages/sl";
import { rentgenAccounts, rentgenAd, rentgenOverview } from "@/rentgen/view";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: `${sl.rentgen.title} · ${sl.brand}` };

const t = sl.rentgen;

/** Rentgen (brief §10): the same Meta rows as the marketer sees them and as they really arrive. */
export default async function Rentgen({ searchParams }: { searchParams: Promise<{ m?: string; ad?: string }> }) {
  const q = await searchParams;
  const db = getDb();
  const accounts = rentgenAccounts();
  // No account named: open on the first one whose value disagrees with the store, so the point is on screen.
  let overview = await rentgenOverview(db, q.m ?? null);
  if (!q.m && overview && !overview.campaigns.some((c) => c.mismatch))
    for (const a of accounts) {
      const other = a.m === overview.account.m ? null : await rentgenOverview(db, a.m);
      if (other?.campaigns.some((c) => c.mismatch)) { overview = other; break; }
    }
  const current = overview?.account.m ?? q.m ?? null;
  const detail = overview && q.ad && /^\d{1,20}$/.test(q.ad) ? await rentgenAd(db, q.ad) : null;
  return (
    <>
      <SiteHeader current="/rentgen" />
      <main id="top" className="tool">
        <div className="wrap flex flex-col gap-8">
          <div className="flex flex-col gap-4">
            <h1 className="t-h2">{t.title}</h1>
            <p className="t-lead max-w-[60ch]">{t.lead}</p>
            <nav aria-label={t.market} className="flex flex-wrap gap-2">
              {accounts.map((a) => (
                <a key={a.id} href={`/rentgen?m=${a.m}`} className={`btn btn--sm min-h-11 ${a.m === current ? "btn--primary" : "btn--secondary"}`} aria-current={a.m === current ? "page" : undefined}>
                  {a.marketCode} · {a.currency}
                </a>
              ))}
            </nav>
          </div>
          {overview ? <RentgenViews o={overview} detail={detail && detail.account.id === overview.account.id ? detail : null} /> : <p role="status">{q.m ? t.noData : t.notPulled}</p>}
        </div>
      </main>
      <ToolFooter />
    </>
  );
}
