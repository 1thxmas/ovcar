/** Click parameters the click path understands. Everything else passes through untouched. */
export const PLATFORM_CLICK_IDS = ["fbclid", "gclid", "gbraid", "wbraid", "ttclid", "msclkid"] as const;
export const UTM = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;
export const SUBS = ["sub1", "sub2", "sub3", "sub4", "sub5"] as const;
export const GOOGLE_CLICK_IDS = ["gclid", "gbraid", "wbraid"] as const;

/** Our own parameter carrying the signed click token across origins. */
export const CLICK_TOKEN_PARAM = "ovc";
export const VISITOR_COOKIE = "ovc_vid";

export type PlatformClickId = (typeof PLATFORM_CLICK_IDS)[number];

export function hasPlatformClickId(q: URLSearchParams): boolean {
  return PLATFORM_CLICK_IDS.some((k) => (q.get(k) ?? "") !== "");
}

/**
 * Merge `incoming` into `target`'s query without re-encoding either: raw `k=v` pairs are kept byte
 * for byte, incoming wins on duplicate keys (trap 3's property test checks this). Keys compare as
 * the reader decodes them, so `%6Fvc=x` in the target cannot shadow an incoming `ovc`.
 */
export function mergeRawQuery(targetQuery: string, incomingQuery: string): string {
  const pairs = (q: string) => (q.startsWith("?") ? q.slice(1) : q).split("&").filter(Boolean);
  const keyOf = (p: string) => new URLSearchParams(p.split("=", 1)[0] ?? "").keys().next().value ?? "";
  const incoming = pairs(incomingQuery);
  const incomingKeys = new Set(incoming.map(keyOf));
  const kept = pairs(targetQuery).filter((p) => !incomingKeys.has(keyOf(p)));
  const all = [...kept, ...incoming];
  return all.length ? `?${all.join("&")}` : "";
}

export const rawQuery = (url: string) => {
  const i = url.indexOf("?");
  if (i < 0) return "";
  const h = url.indexOf("#", i);
  return url.slice(i, h < 0 ? undefined : h);
};
