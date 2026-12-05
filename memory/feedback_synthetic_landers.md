# A trap's throwaway rows never enter a launch scope

Rule: every lander row has an origin; a trap writes synthetic, and any scope that copies or reports landers (Task 3 fenced and by hand) reads origin seed only.
Why: trap 9 inserts two landers into the source market. After "Poženi vse", Task 3 copied them into Italy, they failed the audit, and Italy stayed a draft on the shared demo.
Enforced by: "leaves a trap's synthetic source landers out of the launch scope" in src/jobs/task3.test.ts (fails without the filter); migration 0002 tags old t9-* rows.
Caught: by the ship-2 fresh-eyes QA (docs/qa/ship-2.md, blocker).
source: qa-caught
