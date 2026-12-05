import type { Metadata } from "next";
import { ChannelBar, ChannelMessage } from "@/components/channel/message";
import { SiteHeader, ToolFooter } from "@/components/shell";
import { sl } from "@/messages/sl";

export const metadata: Metadata = { title: `${sl.channel.title} · ${sl.brand}` };
const [m1, m2, m3] = sl.channel.messages;

export default function KanalPage() {
  return (
    <>
      <SiteHeader current="/kanal" />
      <main id="top" className="tool">
        <div className="wrap flex flex-col gap-6">
          <div>
            <h1 className="t-h2">{sl.channel.title} {sl.channel.name}</h1>
            <p className="t-lead mt-3 max-w-[60ch]">{sl.channel.lead}</p>
          </div>
          <div className="chan ui ui-chan max-w-3xl">
            <ChannelBar />
            <ChannelMessage msg={m1} task={1} />
            <ChannelMessage msg={m2} task={2} />
            <ChannelMessage msg={m3} task={3} />
          </div>
        </div>
      </main>
      <ToolFooter />
    </>
  );
}
