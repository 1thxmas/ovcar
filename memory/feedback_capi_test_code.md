# No CAPI without a test code

Rule: the Meta CAPI adapter refuses to construct without a test_event_code. There is no live-send path.
Why: a public demo must never send events into a real dataset.
Enforced by: constructor guard plus its unit test (ship line 2).
source: brief
