import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChannelBar, ChannelMessage } from "@/components/channel/message";
import { SiteHeader, ToolFooter } from "@/components/shell";
import { Task1Flow } from "@/components/task1/flow";
import { getDb } from "@/db/client";
import { sourceMarketConfig } from "@/markets/config";
import { sl } from "@/messages/sl";
import { breedStats } from "@/sim/breed-stats";
import { readBreeds } from "@/landers/copy";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: `${sl.task1.title} · ${sl.brand}` };

const t = sl.task1;

async function BreedTable() {
  const m = sourceMarketConfig();
  const stats = await breedStats(getDb(), m.code, "JF");
  const names = new Map(readBreeds().map((b) => [b.code, (b.names as Record<string, string>)[m.locale] ?? b.code]));
  const money = (minor: number) => new Intl.NumberFormat(m.locale, { style: "currency", currency: m.currency, maximumFractionDigits: 0 }).format(minor / 100);
  const pct = (x: number) => `${(x * 100).toFixed(1).replace(".", ",")} %`;
  if (!stats.length) return <p className="text-muted-foreground">{t.noBreeds}</p>;
  return (
    <div className="overflow-x-auto border border-border">
      <table className="w-full min-w-[520px] text-left text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2">
        <thead className="bg-surface"><tr><th>{t.cols.breed}</th><th className="text-right">{t.cols.clicks}</th><th className="text-right">{t.cols.orders}</th><th className="text-right">{t.cols.cr}</th><th className="text-right">{t.cols.revenue}</th></tr></thead>
        <tbody className="tabular-nums">
          {stats.map((s) => (
            <tr key={s.breedCode} className="border-t border-border">
              <td>{names.get(s.breedCode) ?? s.breedCode}</td><td className="text-right">{s.clicks}</td><td className="text-right">{s.orders}</td><td className="text-right">{pct(s.conversionRate)}</td><td className="text-right">{money(s.revenueMinor)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function TaskPage({ params, searchParams }: { params: Promise<{ task: string }>; searchParams: Promise<{ arm?: string }> }) {
  const { task } = await params;
  if (task !== "1") notFound();
  const { arm } = await searchParams;
  return (
    <>
      <SiteHeader current="/kanal" />
      <main id="top" className="tool">
        <div className="wrap flex flex-col gap-8">
          <div className="flex flex-col gap-4">
            <h1 className="t-h2">{t.title}</h1>
            <p className="t-lead max-w-[60ch]">{t.lead}</p>
            <div className="chan ui ui-chan max-w-3xl"><ChannelBar /><ChannelMessage msg={sl.channel.messages[0]} later={false} /></div>
          </div>
          <Task1Flow arm={arm === "hand" || arm === "fence" ? arm : null} />
          <section className="flex flex-col gap-3" aria-labelledby="pasme-h">
            <h2 id="pasme-h" className="t-h3">{t.breedsH}</h2>
            <p className="max-w-[60ch] text-muted-foreground">{t.breedsLead}</p>
            <BreedTable />
          </section>
        </div>
      </main>
      <ToolFooter />
    </>
  );
}
