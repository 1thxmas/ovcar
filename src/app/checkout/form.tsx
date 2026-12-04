"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { sl } from "@/messages/sl";
import type { CheckoutCopy } from "./page";

type Paid = { orderId: string; attribution: { clickId: string | null; reason: string; level: string } };

export function CheckoutForm(props: { m: string; p: string; pk: string; ovc: string; copy: CheckoutCopy; shop: string; myClick: string }) {
  const { copy } = props;
  const [key] = useState(() => crypto.randomUUID()); // one key per page: a double submit pays once
  const [state, setState] = useState<"idle" | "paying" | "failed">("idle");
  const [paid, setPaid] = useState<Paid | null>(null);
  async function pay() {
    setState("paying");
    try {
      const r = await fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ m: props.m, p: props.p, pk: props.pk, ovc: props.ovc, key }),
      });
      if (!r.ok) throw new Error(String(r.status));
      setPaid(await r.json());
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
            {copy.number}: <code>{paid.orderId.slice(0, 8)}</code>
          </p>
          <a href={props.shop}>{copy.back}</a>
        </div>
        <div className="checkout__ovcar" lang="sl">
          <h2>{sl.checkout.attribution}: {sl.checkout.level[paid.attribution.level] ?? paid.attribution.level}</h2>
          <p>
            {sl.checkout.reason}: {sl.checkout.reasons[paid.attribution.reason] ?? paid.attribution.reason}
            {paid.attribution.clickId ? <> · {sl.checkout.clickId}: <code>{paid.attribution.clickId.slice(0, 8)}</code></> : null}
          </p>
          <a href={props.myClick}>{sl.checkout.myClick}</a>
        </div>
      </>
    );
  return (
    <div className="checkout__pay">
      <Button onClick={pay} disabled={state === "paying"} className="w-full">
        {state === "paying" ? copy.paying : copy.pay}
      </Button>
      <p className="checkout__test">{copy.test}</p>
      {state === "failed" ? <p role="alert" lang="sl">{sl.checkout.failed}</p> : null}
    </div>
  );
}
