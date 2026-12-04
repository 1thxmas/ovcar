"use client";
import { useState } from "react";

export function CheckoutForm(props: { m: string; p: string; pk: string; ovc: string }) {
  const [result, setResult] = useState<string>("");
  const [key] = useState(() => crypto.randomUUID());
  async function pay() {
    const r = await fetch("/api/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...props, key }) });
    setResult(JSON.stringify(await r.json()));
  }
  return (
    <main>
      <h1>Checkout</h1>
      <button onClick={pay}>Pay (mock)</button>
      <pre>{result}</pre>
    </main>
  );
}
