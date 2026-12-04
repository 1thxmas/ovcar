import type { Db } from "@/db/client";
import type { Profile } from "./browser";

/**
 * Frozen contract for the nine traps. One definition per trap, used by Vitest and by the Run button
 * (POST /api/traps/{no}/run). Both arms really run through the real handlers; only the destination,
 * hop or data shape differs ("by hand" vs "fenced").
 */
export type ArmKind = "by_hand" | "fenced";

/** Display keys; the UI maps them to Slovenian strings in src/messages/sl.ts. */
export type Outcome =
  | "attributed_ad" // Nakup pripisan oglasu
  | "attributed_channel" // channel only, no ad
  | "unattributed" // Nakup brez oglasa
  | "flag_raised"
  | "no_flag"
  | "rows_split"
  | "rows_merged"
  | "lint_rejected"
  | "lint_passed"
  | "params_lost"
  | "params_kept";

export interface TimelineEntry {
  /** Virtual time, ms since epoch. */
  t: number;
  /** Short English label: "GET /go/de-jf → 302", "cookie ovc_vid on shop.example", "order 3980 EUR". */
  label: string;
  /** Hostname the step happened on, when there is one. */
  host?: string;
}

export interface RowWritten {
  table: string;
  id: string;
  summary: string;
}

export interface ArmResult {
  arm: ArmKind;
  outcome: Outcome;
  /** True when this arm behaved as the scenario predicts (by hand: it breaks; fenced: it holds). */
  asExpected: boolean;
  /** Key facts for the drawer, e.g. { clickIdOnOrder: false, attributionLevel: "none" }. */
  facts: Record<string, string | number | boolean | null>;
  timeline: TimelineEntry[];
  rows: RowWritten[];
}

export interface TrapResult {
  trapNo: number;
  simRunId: string;
  profile: Profile["name"] | "none";
  byHand: ArmResult;
  fenced: ArmResult;
  /** Flags raised in this run (traps 5–8), as stored in `flags`. */
  flags: { kind: string; subject: string; detail: unknown }[];
}

export interface TrapCtx {
  db: Db;
  /** Unique per run; every row the run writes carries it with origin = synthetic. */
  simRunId: string;
  secret: string;
}

export interface TrapDef {
  no: number;
  profile: Profile["name"] | "none";
  run(ctx: TrapCtx): Promise<TrapResult>;
}

/** Synthetic hosts: traps always cross origins, even when the deployment has no CHECKOUT_ORIGIN. */
export const TRAP_SHOP = "https://shop.pfotik.example";
export const TRAP_CHECKOUT = "https://checkout.pfotik.example";
