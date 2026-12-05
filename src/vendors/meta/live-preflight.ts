/**
 * Preflight for the live:* scripts (scripts/live-capi-test.ts, scripts/live-klaviyo-check.ts).
 * They are the only code that reaches a real vendor, they run by hand, and they refuse without keys.
 */
export const VM_NOTE =
  "These scripts cannot run from the build VM: it has no vendor keys and its network does not reach the vendor APIs. Run them from a machine with the keys in .env.local and outbound HTTPS.";

export type Preflight = { ok: true; values: Record<string, string> } | { ok: false; missing: string[]; message: string };

export function preflight(script: string, names: readonly string[], env: Record<string, string | undefined>): Preflight {
  const values: Record<string, string> = {};
  const missing: string[] = [];
  for (const n of names) {
    const v = env[n]?.trim();
    if (v) values[n] = v;
    else missing.push(n);
  }
  if (missing.length === 0) return { ok: true, values };
  return { ok: false, missing, message: `${script}: refusing to run, missing ${missing.join(", ")}.\n${VM_NOTE}` };
}

/** A network failure (DNS, refused, proxy block) gets the VM note rather than a stack trace. */
export function networkFailureMessage(script: string, err: unknown): string {
  const why = err instanceof Error ? (err.cause instanceof Error ? `${err.message} (${err.cause.message})` : err.message) : String(err);
  return `${script}: request failed: ${why}\n${VM_NOTE}`;
}
