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
  const fmt = (minor: number, currency: string) => new Intl.NumberFormat(props.locale, { style: "currency", currency }).format(minor / 100);
  async function pay() {
    setState("paying");
    setRejected(null);
    try {
      // A buyer or coupon change makes a different order: the key carries both.
      const r = await fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ m: props.m, p: props.p, pk: props.pk, ovc: props.ovc, key: `${key}:${buyer}:${coupon}`.slice(0, 80), visit: key.slice(0, 80), buyer, coupon }),
      });
      if (r.status === 422) {
        const j = (await r.json()) as { error: string; coupon?: Coupon };
        if (j.coupon) { setRejected(j.coupon); setState("idle"); return; }
      }
      if (!r.ok) throw new Error(String(r.status));
      const p = (await r.json()) as Paid;
      // The browser half of the dedup: the stub posts the same event_id and value to the mock pixel sink.
      if (p.pixel) void fetch("/api/mock/pixel", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: p.pixel }).catch(() => {});
      setPaid(p);
      setState("idle");
    } catch {
      setState("failed");
    }
  }
  if (paid)
    return (
      <>
        <div className="checkout__card" role="status">
          <h2>{copy.paid}</h2>
          <p>
            {copy.number}: <code>{paid.orderId.slice(0, 8)}</code> · {copy.total}: {fmt(paid.totalMinor, paid.currency)}
          </p>
        </div>
        <div className="checkout__ovcar" lang="sl">
          <h2>{sl.checkout.attribution}: {sl.checkout.level[paid.attribution.level] ?? paid.attribution.level}</h2>
          <p>
            {sl.checkout.reason}: {sl.checkout.reasons[paid.attribution.reason] ?? paid.attribution.reason}
            {paid.attribution.clickId ? <> · {sl.checkout.clickId}: <code>{paid.attribution.clickId.slice(0, 8)}</code></> : null}
          </p>
          {paid.coupon?.accepted && <p>{sl.checkout.discount}: {fmt(paid.coupon.discountMinor, paid.currency)} ({sl.checkout.couponReasons.ok}) · {sl.checkout.beforeDiscount}</p>}
          {paid.pixel && <p>{sl.checkout.pixel}</p>}
          {paid.ad && (
            <p>
              {sl.checkout.ad}: <code>{paid.ad.adName ?? paid.ad.adId}</code>
            </p>
          )}
          <a href={props.myClick}>{sl.checkout.myClick}</a>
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
            {props.buyers.map((b) => <option key={b.id} value={b.id}>{b.firstName}: {sl.checkout.roles[b.role] ?? b.role}</option>)}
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
