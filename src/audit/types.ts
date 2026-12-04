import type { Vocabulary } from "@/domain/adname";

/** One audit check result. `id` names the check; every id has a mutant in src/chaos/. */
export interface CheckResult {
  id: string;
  ok: boolean;
  detail: string;
}

export interface LanderAudit {
  landerId: string;
  slug: string;
  checks: CheckResult[];
  passed: boolean;
}

/** The per-lander market audit (brief §8), in display order. */
export const CHECK_IDS = [
  "internal_links",
  "checkout_links",
  "prices",
  "lang_hreflang",
  "pixel_ids",
  "unresolved_tokens",
  "source_residue",
  "funnel_slot",
  "tracking_redirect",
  "legal_pages",
  "click_to_order",
  "ad_names",
] as const;
export type CheckId = (typeof CHECK_IDS)[number];

export interface MarketSnap {
  code: string;
  locale: string;
  currency: string;
  pathPrefix: string;
  metaPixelId: string;
  metaDatasetId: string;
  klaviyoListId: string;
}

/**
 * Everything the checks read, gathered once by collectAuditInput(). runChecks() is a pure function of
 * this snapshot, so a mutant (AuditInput → AuditInput) breaks exactly one fact and nothing else.
 */
export interface AuditInput {
  shopOrigin: string;
  checkoutOrigin: string;
  market: MarketSnap;
  /** Every other market, for "belongs to this market" comparisons. */
  otherMarkets: MarketSnap[];
  lander: { id: string; slug: string; productCode: string; type: string; breedCode: string | null };
  /** Server-rendered lander HTML, as the real handler returned it. */
  html: string;
  /** The click token the visitor arrived with; every checkout link must carry it. */
  clickToken: string | null;
  /** Current price list for this lander's product in this market. */
  prices: { pack: number; minor: number }[];
  /** Residue rules: patterns a derived market's transform must have removed; words of other languages. */
  residue: { patterns: string[]; foreignWords: string[] };
  /** The funnel whose slot points at this lander (latest version), if any. */
  funnel: { slug: string; slotVersionId: string; slotLanderId: string | null; slotOpen: boolean } | null;
  /** First hop of the ad destination: GET /go/{funnel}. */
  go: { status: number; location: string | null } | null;
  legal: { page: string; status: number }[];
  /** Synthetic click-to-order run through the real handlers (origin synthetic). */
  order: {
    marketCode: string;
    currency: string;
    attributionReason: string;
    attributionLevel: string;
    clickLanderId: string | null;
    capiCurrency: string;
    capiDatasetId: string | null;
    klaviyoListId: string | null;
  } | null;
  /** Ad names pointing at this lander: the planned name plus any ingested ads for its product and breed. */
  adNames: string[];
  vocab: Vocabulary;
}
