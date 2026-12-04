import { createHmac, timingSafeEqual } from "node:crypto";

const mac = (secret: string, kind: string, value: string) =>
  createHmac("sha256", secret).update(`${kind}:${value}`).digest("base64url").slice(0, 22);

/** `<uuid>.<mac>`: tamper-evident, carries no personal data. */
export function sign(secret: string, kind: "click" | "visitor", value: string): string {
  return `${value}.${mac(secret, kind, value)}`;
}

export function verify(secret: string, kind: "click" | "visitor", token: string | null | undefined): string | null {
  if (!token) return null;
  const i = token.lastIndexOf(".");
  if (i <= 0) return null;
  const value = token.slice(0, i);
  const given = Buffer.from(token.slice(i + 1));
  const want = Buffer.from(mac(secret, kind, value));
  if (given.length !== want.length || !timingSafeEqual(given, want)) return null;
  return /^[0-9a-f-]{36}$/.test(value) ? value : null;
}
