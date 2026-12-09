"use client";
import { useEffect, useState } from "react";
import type { MyClick } from "@/http/my-click";
import { sl } from "@/messages/sl";

/** "Tvoj klik": the visitor's own click, fetched after load so `/` stays free of database calls. */
let pending: Promise<MyClick | null> | null = null;
/** One request per page load, shared by the hero notice and the card. */
function loadMyClick(): Promise<MyClick | null> {
  pending ??= (fetch("/api/warm").catch(() => {}), fetch("/api/my-click").then((r) => (r.ok ? r.json() : { click: null })).then((b) => b.click ?? null, () => null));
  return pending;
}
function useMyClick() {
  const [click, setClick] = useState<MyClick | null | undefined>(undefined);
  useEffect(() => { void loadMyClick().then(setClick); }, []);
  return click;
}

/** First-screen line for a visitor who came through the application link: the card itself sits lower. */
export function MyClickNotice() {
  const click = useMyClick();
  if (!click) return null;
  return <a className="myclick-notice" href="#tvoj-klik">{sl.myClick.notice}</a>;
}

export function MyClickCard() {
  const click = useMyClick();
  const t = sl.myClick;
  if (!click) return null; // no click from the application link (or not loaded yet): say nothing rather than explain an absence
  return (
    <aside id="tvoj-klik" className="myclick" aria-live="polite">
      <p className="myclick__h">{t.title}</p>
      {click ? (
        <>
          <p className="myclick__none">{click.order ? (click.order.level === "ad" ? sl.outcomes.ad : sl.outcomes.none) : t.stored}</p>
          <details className="more">
            <summary>{sl.states.details}</summary>
            <dl className="myclick__dl">
              <dt>{t.hops}</dt><dd><code>{click.hops.join(" → ")}</code></dd>
              <dt>{t.referrer}</dt><dd>{click.referrerHost ?? "—"}</dd>
              <dt>{t.browser}</dt><dd>{click.uaFamily ?? "—"}</dd>
              <dt>{t.clickId}</dt><dd>{click.platformClickId ?? t.clickIdNo}</dd>
            </dl>
            <p className="myclick__note mt-2">{t.keeps}</p>
          </details>
        </>
      ) : (
        <p className="myclick__none">{click === null ? t.none : sl.states.waking}</p>
      )}
      <p className="myclick__note">{!click && <>{t.keeps} </>}<b>{t.only}</b></p>
    </aside>
  );
}
