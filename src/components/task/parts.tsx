"use client";
import { CheckCircle2, Circle, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { JobView } from "@/jobs/runner";
import { sl } from "@/messages/sl";

export async function post<T>(url: string): Promise<T> {
  const r = await fetch(url, { method: "POST" });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

export const money = (minor: number, currency: string, locale: string) => new Intl.NumberFormat(locale, { style: "currency", currency }).format(minor / 100);

export function Card({ id, title, lead, children }: { id: string; title: string; lead: string; children: React.ReactNode }) {
  return (
    <section id={id} className="flex flex-col gap-4 border border-border-strong p-4 md:p-6" aria-labelledby={`${id}-h`}>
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
      {log && log.length > 0 && <pre className="overflow-x-auto whitespace-pre-wrap break-words font-mono text-[13px] text-muted-foreground">{log.join("\n")}</pre>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={onRetry} data-tour="retry">{sl.states.retry}</Button>
        <Button size="sm" variant="secondary" onClick={onManual}>{sl.states.manual}</Button>
      </div>
    </div>
  );
}

/** A job's steps with their status, last log line and attempts. */
export function Steps({ job, pumping, titles }: { job: JobView; pumping: boolean; titles: Record<string, string> }) {
  const t = sl.task1;
  return (
    <ol className="flex flex-col" aria-live="polite" aria-relevant="additions text">
      {job.steps.map((s) => (
        <li key={s.key} className="[display:grid] grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2 border-t border-border py-2">
          <span className="pt-0.5" aria-hidden="true">
            {s.status === "done" ? <CheckCircle2 size={18} className="text-ok" /> : s.status === "failed" ? <XCircle size={18} className="text-bad" /> : pumping ? <Loader2 size={18} className="animate-spin text-muted-foreground" /> : <Circle size={18} className="text-muted-foreground" />}
          </span>
          <span className="flex flex-col">
            <span className="text-sm font-medium">{titles[s.key.replace(/_\d+$/, "")] ?? s.title}{/_\d+$/.test(s.key) ? ` ${s.key.split("_").at(-1)}` : ""} <span className="sr-only">({s.status === "done" ? t.stepDone : s.status === "failed" ? t.stepFailedShort : t.stepPending})</span></span>
            {s.log.length > 0 && <span lang="en" className="break-words font-mono text-[13px] text-muted-foreground">{s.log.at(-1)}</span>}
            {s.attempts > 1 && <span className="text-[13px] text-muted-foreground">{t.attempts}: {s.attempts}</span>}
          </span>
        </li>
      ))}
      {job.steps.some((s) => s.log.length > 0) && <li className="border-t border-border pt-2 text-[13px] text-muted-foreground">{t.logNote}</li>}
    </ol>
  );
}
