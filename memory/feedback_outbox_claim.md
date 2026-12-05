# An outbox row is claimed before it is sent

Rule: drainOutbox moves a row from pending to sending with a conditional update before calling the vendor; a drain that loses the claim skips the row.
Why: a double submit at checkout runs two drains at once, and both sent the same CAPI Purchase (the mock sink counted server: 2). Meta would dedup it; Klaviyo events would not.
Enforced by: "two concurrent drains send a row once" in src/vendors/klaviyo/klaviyo.test.ts (fails on the old drain), and the smoke check "pixel and CAPI dedup on one event_id".
Caught: by the SL2 smoke check, fixed in b0abaea.
Open: a process killed mid-send leaves the row in sending; nothing re-queues it yet.
source: agent-caught
