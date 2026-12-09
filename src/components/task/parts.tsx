"use client";
import { CheckCircle2, Circle, Loader2, XCircle } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import type { JobView } from "@/jobs/runner";
import { sl } from "@/messages/sl";

export async function post<T>(url: string): Promise<T> {
  const r = await fetch(url, { method: "POST" });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

export const money = (minor: number, currency: string, locale: string) => new Intl.NumberFormat(locale, { style: "currency", currency }).format(minor / 100);

/** Label of every closed technical disclosure (docs/copy/new-strings-b.md: states.details). */
export const DETAILS = sl.states.details;

/** Technical detail (log lines, IDs, check names, raw data) stays closed by default (voice rule 8). */
export function Details({ children, label = DETAILS }: { children: React.ReactNode; label?: string }) {
  return (
    <details className="border border-border">
      <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium">{label}</summary>
      <div className="flex flex-col gap-2 border-t border-border p-3">{children}</div>
    </details>
  );
}

/**
 * Bring a result the visitor just asked for into view when it lands outside the viewport (on a phone the
 * result renders below the fold and the button seems to do nothing). Only after a click on this page:
 * `armed` is set by the click handler, so a result loaded on page open does not move the page.
 */
export function useReveal(show: unknown, armedRef: React.RefObject<boolean>) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!show || !armedRef.current || !ref.current) return;
    armedRef.current = false;
    const r = ref.current.getBoundingClientRect();
    if (r.top < 0 || r.top > innerHeight - 120) {
      const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
      ref.current.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "auto" });
    }
  }, [show, armedRef]);
  return ref;
}

export function Card({ id, title, lead, children }: { id: string; title: string; lead: string; children: React.ReactNode }) {
  return (
    <section id={id} className="flex scroll-mt-20 flex-col gap-4 border border-border-strong p-4 md:p-6" aria-labelledby={`${id}-h`}>
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-h`} className="t-h3">{title}</h2>
        <p className="max-w-[60ch] text-muted-foreground">{lead}</p>
      </div>
      {children}
    </section>
  );
}

export function ErrorCard({ onRetry, onManual, log }: { onRetry: () => void; onManual: () => void; log?: string[] }) {
  return (
    <div role="alert" className="flex flex-col gap-3 border border-bad p-4" data-tour="error-card">
      <p className="font-medium">{sl.states.stepFailed}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={onRetry} data-tour="retry">{sl.states.retry}</Button>
        <Button size="sm" variant="secondary" onClick={onManual}>{sl.states.manual}</Button>
      </div>
      {log && log.length > 0 && (
        <Details>
          <pre lang="en" className="overflow-x-auto whitespace-pre-wrap break-words font-mono text-[13px] text-muted-foreground">{log.join("\n")}</pre>
        </Details>
      )}
    </div>
  );
}

const base = (key: string) => key.replace(/_\d+$/, "");

/**
 * A job's steps: the plain-language title and a status icon stay visible; the server's log lines and
 * retry counts sit in one closed "Podrobnosti" below. Repeated steps are numbered "1/5".
 */
export function Steps({ job, pumping, titles }: { job: JobView; pumping: boolean; titles: Record<string, string> }) {
  const t = sl.task1;
  const of = (key: string) => job.steps.filter((s) => base(s.key) === base(key)).length;
  const label = (key: string, title: string) => `${titles[base(key)] ?? title}${/_\d+$/.test(key) ? ` ${key.split("_").at(-1)}/${of(key)}` : ""}`;
  const logged = job.steps.filter((s) => s.log.length > 0 || s.attempts > 1);
  const current = job.steps.findIndex((s) => s.status !== "done");
  const finished = !pumping && job.steps.every((s) => s.status === "done");
  const list = (
      <ol className="flex flex-col" aria-live="polite" aria-relevant="additions text">
        {job.steps.map((s, i) => (
          <li key={s.key} className="[display:grid] grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2 border-t border-border py-2">
            <span className="pt-0.5" aria-hidden="true">
              {s.status === "done" ? <CheckCircle2 size={18} className="text-ok" /> : s.status === "failed" ? <XCircle size={18} className="text-bad" /> : pumping && i === current ? <Loader2 size={18} className="animate-spin text-muted-foreground" /> : <Circle size={18} className="text-muted-foreground" />}
            </span>
            <span className="text-sm font-medium">{label(s.key, s.title)} <span className="sr-only">({s.status === "done" ? t.stepDone : s.status === "failed" ? t.stepFailedShort : t.stepPending})</span></span>
          </li>
        ))}
      </ol>
  );
  return (
    <div className="flex flex-col gap-3">
      {/* a finished run is one line; the step list stays one click away */}
      {finished ? (
        <p className="flex items-center gap-2 text-sm font-medium"><CheckCircle2 size={18} className="text-ok" aria-hidden="true" />{t.allSteps}</p>
      ) : list}
      {finished && <Details label={t.stepsLabel}>{list}</Details>}
      {!finished && logged.length > 0 && (
        <Details>
          <ul className="flex flex-col gap-2">
            {logged.map((s) => (
              <li key={s.key} className="flex flex-col text-[13px]">
                <span className="font-medium">{label(s.key, s.title)}</span>
                {s.log.length > 0 && <span lang="en" className="break-words font-mono text-muted-foreground">{s.log.at(-1)}</span>}
                {s.attempts > 1 && <span className="text-muted-foreground">{t.attempts}: {s.attempts}</span>}
              </li>
            ))}
          </ul>
          <p className="text-[13px] text-muted-foreground">{t.logNote}</p>
        </Details>
      )}
    </div>
  );
}
