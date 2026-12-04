import type { Metadata } from "next";
import { SiteHeader, ToolFooter } from "@/components/shell";
import { TrapBoard } from "@/components/traps/board";
import { sl } from "@/messages/sl";
import { TRAPS } from "@/traps";

export const metadata: Metadata = { title: `${sl.traps.title} · ${sl.brand}` };

const traps = Array.from({ length: 9 }, (_, i) => ({ no: i + 1, profile: TRAPS[i + 1]?.profile ?? null }));

export default function PastiPage() {
  return (
    <>
      <SiteHeader current="/pasti" />
      <main id="top" className="tool">
        <div className="wrap">
          <h1 className="t-h2">{sl.traps.title}</h1>
          <p className="t-lead mt-3 max-w-[60ch]">{sl.traps.lead}</p>
          <p className="mt-2 mb-8 max-w-[60ch] text-sm text-muted-foreground">{sl.traps.origins}</p>
          <TrapBoard traps={traps} />
        </div>
      </main>
      <ToolFooter />
    </>
  );
}
