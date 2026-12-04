import { sl } from "@/messages/sl";

const HOPS = ["/s/x7Kq", "/go/de-jf", "/de/gelenk-fit", "/checkout"];

/** A still picture of trap 3 in both arms: the hops a short link takes, and where the click ID goes. */
export function TrapSample() {
  const t = sl.traps;
  const arm = (label: string, keep: boolean) => (
    <div className="trap-arm">
      <p className="trap-arm__label">{label}</p>
      <ol className="trap-arm__hops" aria-label={t.sample.hops}>
        {HOPS.map((h, i) => (
          <li key={h} data-ok={keep || i === 0 ? "1" : "0"}><code>{h}</code><span>{keep || i === 0 ? "fbclid ✓" : "fbclid —"}</span></li>
        ))}
      </ol>
      <p className="trap-arm__out" data-ok={keep ? "1" : "0"}>{keep ? sl.outcomes.ad : sl.outcomes.none}</p>
    </div>
  );
  return (
    <div className="chan ui ui-trap">
      <div className="chan__bar"><b>{t.sample.no}</b><span>{t.titles[2]}</span></div>
      <div className="trap-arms">
        {arm(sl.arms.byHand, false)}
        {arm(sl.arms.fenced, true)}
      </div>
    </div>
  );
}
