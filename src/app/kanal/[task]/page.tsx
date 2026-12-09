import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChannelBar, ChannelMessage } from "@/components/channel/message";
import { NextStep, SiteHeader, ToolFooter } from "@/components/shell";
import { Task1Flow } from "@/components/task1/flow";
import { Task2Flow } from "@/components/task2/flow";
import { Task3Flow } from "@/components/task3/flow";
import { getDb } from "@/db/client";
import { sourceMarketConfig } from "@/markets/config";
import { sl } from "@/messages/sl";
import { breedStats } from "@/sim/breed-stats";
import { readBreeds } from "@/landers/copy";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ task: string }> }): Promise<Metadata> {
  const { task } = await params;
  if (!["1", "2", "3"].includes(task)) notFound();
  const title = task === "2" ? sl.task2.title : task === "3" ? sl.task3.title : sl.task1.title;
  return { title: `${title} · ${sl.brand}` };
}

const t = sl.task1;

async function BreedTable() {
  const m = sourceMarketConfig();
  const stats = await breedStats(getDb(), m.code, "JF");
  const names = new Map(readBreeds().map((b) => [b.code, (b.names as Record<string, string>)[m.locale] ?? b.code]));
  const money = (minor: number) => new Intl.NumberFormat(m.locale, { style: "currency", currency: m.currency, maximumFractionDigits: 0 }).format(minor / 100);
  const pct = (x: number) => `${(x * 100).toFixed(1).replace(".", ",")} %`;
  // on a phone the table shows breed, orders and revenue (the answer); clicks and conversion from 640 px up, so nothing hides off-screen
  if (!stats.length) return <p className="text-muted-foreground">{t.noBreeds}</p>;
  // the top five answer the question; the full list is one click away
  const table = (rows: typeof stats) => (
    <div className="overflow-x-auto border border-border">
      <table className="w-full text-left text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2">
        <thead className="bg-surface"><tr><th>{t.cols.breed}</th><th className="hidden text-right sm:table-cell">{t.cols.clicks}</th><th className="text-right">{t.cols.orders}</th><th className="hidden text-right sm:table-cell">{t.cols.cr}</th><th className="text-right">{t.cols.revenue}</th></tr></thead>
        <tbody className="tabular-nums">
          {rows.map((s) => (
            <tr key={s.breedCode} className="border-t border-border">
              <td>{names.get(s.breedCode) ?? s.breedCode}</td><td className="hidden text-right sm:table-cell">{s.clicks}</td><td className="text-right">{s.orders}</td><td className="hidden text-right sm:table-cell">{pct(s.conversionRate)}</td><td className="text-right">{money(s.revenueMinor)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <div className="flex flex-col gap-3">
      {table(stats.slice(0, 5))}
      {stats.length > 5 && (
        <details className="border border-border">
          <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium">{t.allBreedsH(stats.length - 5)}</summary>
          <div className="border-t border-border">{table(stats.slice(5))}</div>
        </details>
      )}
    </div>
  );
}

export default async function TaskPage({ params, searchParams }: { params: Promise<{ task: string }>; searchParams: Promise<{ arm?: string }> }) {
  const { task } = await params;
  if (!["1", "2", "3"].includes(task)) notFound();
  const { arm: a } = await searchParams;
  const arm = a === "hand" || a === "fence" ? a : null;
  if (task !== "1") {
    const tt = task === "2" ? sl.task2 : sl.task3;
    return (
      <>
        <SiteHeader current="/kanal" />
        <main id="top" className="tool">
          <div className="wrap flex flex-col gap-8">
            <div className="flex flex-col gap-4">
              <h1 className="t-h2">{tt.title}</h1>
              <div className="chan ui ui-chan max-w-3xl"><ChannelBar /><ChannelMessage msg={sl.channel.messages[Number(task) - 1]!} later={false} /></div>
              <p className="max-w-[60ch] font-medium" data-how-to>{sl.path.howTo}</p>
            </div>
            {task === "2" ? <Task2Flow arm={arm} /> : <Task3Flow arm={arm} />}
          </div>
        </main>
        <NextStep at={Number(task) - 1} />
        <ToolFooter />
      </>
    );
  }
  return (
    <>
      <SiteHeader current="/kanal" />
      <main id="top" className="tool">
        <div className="wrap flex flex-col gap-8">
          <div className="flex flex-col gap-4">
            <h1 className="t-h2">{t.title}</h1>
            <div className="chan ui ui-chan max-w-3xl"><ChannelBar /><ChannelMessage msg={sl.channel.messages[0]} later={false} /></div>
            <p className="max-w-[60ch] font-medium" data-how-to>{sl.path.howTo}</p>
          </div>
          <Task1Flow arm={arm} />
          <section className="flex flex-col gap-3" aria-labelledby="pasme-h">
            <h2 id="pasme-h" className="t-h3">{t.breedsH}</h2>
            <p className="max-w-[60ch] text-muted-foreground">{t.breedsLead}</p>
            <BreedTable />
          </section>
        </div>
      </main>
      <NextStep at={0} />
      <ToolFooter />
    </>
  );
}
