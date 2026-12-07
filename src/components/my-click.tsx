"use client";
import { useEffect, useState } from "react";
import type { MyClick } from "@/http/my-click";
import { sl } from "@/messages/sl";

/** "Tvoj klik": the visitor's own click, fetched after load so `/` stays free of database calls. */
export function MyClickCard() {
  const [click, setClick] = useState<MyClick | null | undefined>(undefined);
  useEffect(() => {
    fetch("/api/warm").catch(() => {});
    fetch("/api/my-click").then((r) => (r.ok ? r.json() : { click: null })).then((b) => setClick(b.click), () => setClick(null));
  }, []);
  const t = sl.myClick;
  if (click === null) return null; // no click from the application link: say nothing rather than explain an absence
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
