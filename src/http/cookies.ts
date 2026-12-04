export function readCookie(req: Request, name: string): string | null {
  const raw = req.headers.get("cookie");
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

/** Server-set, HttpOnly, first-party. Safari's 7-day cap applies to script-set cookies, not to this one. */
export function visitorCookie(name: string, value: string, secure: boolean): string {
  return [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${60 * 60 * 24 * 180}`,
    secure ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

export function uaFamily(ua: string | null): string {
  if (!ua) return "unknown";
  if (/Instagram/i.test(ua)) return "instagram-inapp";
  if (/FBAN|FBAV/i.test(ua)) return "facebook-inapp";
  if (/Edg\//.test(ua)) return "edge";
  if (/Firefox\//.test(ua)) return "firefox";
  if (/Chrome\//.test(ua) || /CriOS/.test(ua)) return "chrome";
  if (/Safari\//.test(ua)) return "safari";
  return "other";
}

export function referrerHost(req: Request): string | null {
  const r = req.headers.get("referer");
  if (!r) return null;
  try {
    return new URL(r).host;
  } catch {
    return null;
  }
}
