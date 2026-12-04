"use client";
import { sl } from "@/messages/sl";

/** Every route's error state: a plain message and a retry, never a stack trace. */
export default function RouteError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="tool wrap flex flex-col gap-4" role="alert">
      <h1 className="t-h2">{sl.errors.title}</h1>
      <p className="max-w-[60ch]">{sl.errors.generic} {sl.errors.dbHint}</p>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn--primary min-h-11" onClick={reset}>{sl.states.retry}</button>
        <a className="btn btn--secondary min-h-11" href="/">{sl.errors.home}</a>
      </div>
    </main>
  );
}
