Goal: act as the reader on a phone. Using only README.md and the URL, walk the two-minute path and report what is broken, confusing, slow or overclaiming. Say what you think this product is after five seconds on the first screen.
Source: README.md and http://localhost:3000 (the local production build; QA_URL is not set), in headless Chrome at 390×664 and 1440×900.
Don't: read src/, PLAN.md, the build log or tests; fix anything; guess at intent; skip a step because it looks fine.
Proof: docs/qa/ship-1.md listing each issue with severity (blocker, major, minor), step, expected, seen and a screenshot path, plus one screenshot per step in docs/qa/ship-1/ and any Slovenian string that reads wrong.
