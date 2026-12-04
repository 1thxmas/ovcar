# Platform ids are strings

Rule: campaign, ad set and ad ids (18 digits) are strings everywhere: built by concatenation, stored as
text, compared as text. Never add to them or pass them through Number().
Why: 18 digits exceed Number.MAX_SAFE_INTEGER. In SL1 the Task 1 grid built sample ad ids by addition and
25 breeds collapsed onto three ad ids; fresh-eyes QA caught it, no test did.
Enforced by: text columns for sub1-sub3 and ad_id; trap ad ids derive from simRunId as strings.
source: SL1 QA round 2
