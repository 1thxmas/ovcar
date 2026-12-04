# Money is never a float

Rule: amounts are integer minor units plus an ISO currency. Vendor string decimals ("12.34") go through
`parseDecimal()`; parseFloat and Number() on money are banned.
Why: float rounding drifts in sums and VAT splits and makes store vs platform values disagree by cents.
Enforced by: src/domain/money.test.ts (parser cases, VAT split sums back) and a lint rule banning
parseFloat in src/.
source: brief
