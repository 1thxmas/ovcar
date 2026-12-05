/**
 * The one email normalisation: trim, lower-case, drop a "+tag" from the local part. A coupon rule keyed
 * on email is only as strong as this, so "Lena.Berger+neu@Kunden.example " is the same person.
 */
export function normEmail(raw: string): string {
  const e = raw.trim().toLowerCase();
  const at = e.lastIndexOf("@");
  if (at <= 0 || at === e.length - 1) throw new Error("normEmail: not an email address");
  const local = e.slice(0, at).split("+")[0] ?? "";
  if (!local) throw new Error("normEmail: empty local part");
  return `${local}@${e.slice(at + 1)}`;
}
