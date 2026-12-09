import type React from "react";
import { ChannelBar, ChannelMessage } from "@/components/channel/message";
import { MyClickCard, MyClickNotice } from "@/components/my-click";
import { TrapSample } from "@/components/channel/trap-sample";
import { Arrow, SiteFooter, SiteHeader, PRIMARY_HREF } from "@/components/shell";
import { sl } from "@/messages/sl";

// The first screen renders with no database call (brief §7).
export const dynamic = "force-static";

const [m1, m2, m3] = sl.channel.messages;

export default function Home() {
  return (
    <>
      {/* type: software · deal: hero centred, nav nav-centre, close close-word, footer footer-statement,
          rhythm space, buttons tonal, mark ring, ground sand · moment: line-carries-colour on #pasti */}
      <SiteHeader />
      <main id="top">
        <section className="hero hero--centred home-hero" data-enter aria-labelledby="hero-h" suppressHydrationWarning>
          <div className="wrap">
            <div className="hero-text">
              <div className="hero__c">
                <span className="pill">{sl.badge}</span>
                <h1 id="hero-h">{sl.hero.h1}</h1>
                <p className="hero__lead">{sl.hero.sub}</p>
                <div className="btn-row">
                  <a className="btn btn--primary" href={PRIMARY_HREF}>{sl.hero.primary}<Arrow /></a>
                </div>
                <p className="t-small home-hero__framing">{sl.hero.framing}</p>
                <MyClickNotice />
              </div>
              <div className="hero__window" data-visual>
                <div className="ly-piece chan ui ui-chan">
                  <ChannelBar />
                  <ChannelMessage msg={m1} task={1} />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="section" id="kanal" aria-labelledby="kanal-h">
          <div className="wrap grid home-split">
            <div className="span-5 section-head">
              <h2 id="kanal-h">{sl.channel.title} {sl.channel.name}</h2>
              <p className="t-lead">{sl.channel.lead}</p>
              <MyClickCard />
            </div>
            <div className="span-7 start-6 chan ui ui-chan">
              <ChannelBar />
              {/* message 1 is already on the first screen (owner review: it showed twice) */}
              <ChannelMessage msg={m2} task={2} />
              <ChannelMessage msg={m3} task={3} />
            </div>
          </div>
        </section>

        <section className="section ground-inverse" id="pasti" data-moment="line-carries-colour" data-moment-opts='{"from":"base"}' aria-labelledby="pasti-h">
          <div className="wrap grid home-split">
            <div className="span-5 section-head">
              <h2 id="pasti-h">{sl.traps.teaserH}</h2>
              <p className="t-lead">{sl.traps.teaserLead}</p>
              <ol className="home-traps">
                {sl.traps.titles.map((t, i) => (
                  <li key={t}><span className="home-traps__n">{i + 1}</span>{t}</li>
                ))}
              </ol>
              <div className="btn-row">
                <a className="btn btn--primary" href="/pasti">{sl.traps.teaserCta}<Arrow /></a>
              </div>
            </div>
            <div className="span-7 start-6"><TrapSample /></div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
