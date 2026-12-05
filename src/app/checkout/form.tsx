"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { sl } from "@/messages/sl";
import type { CheckoutCopy } from "./page";

type Coupon = { accepted: boolean; reason: string; discountMinor: number };
type Paid = {
  orderId: string;
  totalMinor: number;
  currency: string;
  coupon: Coupon | null;
  attribution: { clickId: string | null; reason: string; level: string };
  ad: { adId: string | null; adName: string | null } | null;
  pixel: string | null;
  /** The key already had an order: this is that order, already paid. */
  replayed?: boolean;
};
export type DemoBuyerOption = { id: string; firstName: string; role: string };

export function CheckoutForm(props: { m: string; p: string; pk: string; ovc: string; copy: CheckoutCopy; myClick: string; locale: string; buyers: DemoBuyerOption[]; coupons: string[] }) {
  const { copy } = props;
  // One order per checkout link: the key comes from the link's click ID, product and pack, so a double
  // submit or a reload and a second press returns the same order. A link without a token gets a page key.
  const [key] = useState(() => (props.ovc ? `link:${props.ovc.slice(0, 36)}:${props.p}:${props.pk}` : crypto.randomUUID()));
  const [state, setState] = useState<"idle" | "paying" | "failed">("idle");
  const [paid, setPaid] = useState<Paid | null>(null);
  const [buyer, setBuyer] = useState("");
  const [coupon, setCoupon] = useState("");
  const [rejected, setRejected] = useState<Coupon | null>(null);
  // "Try again as the same buyer": a new payment in the same visit. Attempt 0 keeps the original key, so a
  // reload and a second press still replay the same order; each retry gets its own key, the visit stays.
  const [attempt, setAttempt] = useState(0);
  // Buyers who paid in this visit: their label in the list follows, so a retry does not still say "not bought yet".
  const [boughtNow, setBoughtNow] = useState<string[]>([]);
  const fmt = (minor: number, currency: string) => new Intl.NumberFormat(props.locale, { style: "currency", currency }).format(minor / 100);
  async function pay() {
    setState("paying");
    setRejected(null);
    try {
      // A buyer or coupon change makes a different order: the key carries both.
      const r = await fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ m: props.m, p: props.p, pk: props.pk, ovc: props.ovc, key: `${key}${attempt ? `:t${attempt}` : ""}:${buyer}:${coupon}`.slice(0, 80), visit: key.slice(0, 80), buyer, coupon }),
      });
      if (r.status === 422) {
        const j = (await r.json()) as { error: string; coupon?: Coupon };
        if (j.coupon) { setRejected(j.coupon); setState("idle"); return; }
      }
      if (!r.ok) throw new Error(String(r.status));
      const p = (await r.json()) as Paid;
      // The browser half of the dedup: the stub posts the same event_id and value to the mock pixel sink.
      if (p.pixel) void fetch("/api/mock/pixel", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: p.pixel }).catch(() => {});
      if (buyer) setBoughtNow((b) => (b.includes(buyer) ? b : [...b, buyer]));
      setPaid(p);
      setState("idle");
    } catch {
      setState("failed");
    }
  }
  if (paid)
    return (
      <>
        <div className="checkout__card" role="status" tabIndex={-1} ref={(el) => el?.focus()}>
          <h2>{copy.paid}</h2>
          <p>
            {copy.number}: <code>{paid.orderId.slice(0, 8)}</code>
          </p>
          {paid.coupon?.accepted ? (
            <dl>
              <dt>{copy.total} ({copy.beforeDiscount})</dt>
              <dd>{fmt(paid.totalMinor + paid.coupon.discountMinor, paid.currency)}</dd>
              <dt>{copy.discount}</dt>
              <dd>−{fmt(paid.coupon.discountMinor, paid.currency)}</dd>
              <dt className="checkout__total">{copy.total}</dt>
              <dd className="checkout__total">{fmt(paid.totalMinor, paid.currency)}</dd>
            </dl>
          ) : (
            <p>{copy.total}: {fmt(paid.totalMinor, paid.currency)}</p>
          )}
        </div>
        <div className="checkout__ovcar" lang="sl">
          <h2>{sl.checkout.attribution}: {sl.checkout.level[paid.attribution.level] ?? paid.attribution.level}</h2>
          {paid.coupon?.accepted && <p>{sl.checkout.discount}: {fmt(paid.coupon.discountMinor, paid.currency)} ({sl.checkout.couponReasons.ok})</p>}
          {paid.replayed && <p role="note"><strong>{sl.checkout.replayed}</strong></p>}
          {/* the answer is the heading; why, which click and which ad stay closed (voice.md rule 8) */}
          <details className="more">
            <summary>{"Podrobnosti" /* TODO sl: common.details */}</summary>
            <p>
              {sl.checkout.reason}: {sl.checkout.reasons[paid.attribution.reason] ?? paid.attribution.reason}
              {paid.attribution.clickId ? <> · {sl.checkout.clickId}: <code>{paid.attribution.clickId.slice(0, 8)}</code></> : null}
            </p>
            {paid.pixel && <p>{sl.checkout.pixel}</p>}
            {paid.ad && (
              <p>
                {sl.checkout.ad}: <code>{paid.ad.adName ?? paid.ad.adId}</code>
              </p>
            )}
          </details>
          <a href={props.myClick}>{sl.checkout.myClick}</a>
          {buyer && (
            <>
              <p className="checkout__note">{sl.checkout.retryNote}</p>
              <Button variant="secondary" onClick={() => { setPaid(null); setAttempt((n) => n + 1); }}>
                {sl.checkout.retry}
              </Button>
            </>
          )}
        </div>
      </>
    );
  return (
    <div className="checkout__pay">
      <fieldset className="checkout__demo" lang="sl">
        <legend>{sl.checkout.demoH}</legend>
        <label>
          {sl.checkout.buyer}
          <select value={buyer} onChange={(e) => setBuyer(e.target.value)}>
            <option value="">{sl.checkout.anonymous}</option>
            {props.buyers.map((b) => <option key={b.id} value={b.id}>{b.firstName}: {boughtNow.includes(b.id) ? sl.checkout.boughtNow : (sl.checkout.roles[b.role] ?? b.role)}</option>)}
          </select>
        </label>
        <label>
          {sl.checkout.coupon}
          <select value={coupon} onChange={(e) => setCoupon(e.target.value)}>
            <option value="">{sl.checkout.noCoupon}</option>
            {props.coupons.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <p className="checkout__note">{sl.checkout.demoNote}</p>
        {rejected && <p role="alert">{sl.checkout.rejected}: {sl.checkout.couponReasons[rejected.reason] ?? rejected.reason}</p>}
      </fieldset>
      <Button onClick={pay} disabled={state === "paying"} className="w-full">
        {state === "paying" ? copy.paying : copy.pay}
      </Button>
      <p className="checkout__test">{copy.test}</p>
      {state === "failed" ? <p role="alert" lang="sl">{sl.checkout.failed}</p> : null}
    </div>
  );
}
