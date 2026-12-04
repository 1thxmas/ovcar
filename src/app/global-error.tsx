"use client";
import { sl } from "@/messages/sl";

/** Last resort when the root layout itself fails: plain HTML, no kit, no data. */
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="sl">
      <body style={{ font: "16px/1.5 system-ui, sans-serif", margin: "15vh auto", maxWidth: 560, padding: "0 20px", background: "#dfdedb", color: "#26251e" }}>
        <h1 style={{ fontSize: 28 }}>{sl.errors.title}</h1>
        <p>{sl.errors.generic} {sl.errors.dbHint}</p>
        <button onClick={reset} style={{ minHeight: 44, padding: "0 16px", background: "#2456d6", color: "#fff", border: 0 }}>{sl.states.retry}</button>
      </body>
    </html>
  );
}
