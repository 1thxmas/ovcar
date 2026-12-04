/** The one purchase value (brief §10): net of VAT, after discount, excluding shipping, in order currency. */
export function purchaseValue(o: { subtotalMinor: number; discountMinor: number; vatMinor: number }): number {
  return o.subtotalMinor - o.discountMinor - o.vatMinor;
}
