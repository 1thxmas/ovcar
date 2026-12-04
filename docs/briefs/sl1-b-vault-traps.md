Goal: Click vault, redirects and browser profiles hardened, and traps 1, 2, 3, 4 and 9 built in both arms on scenario-local fixtures through the real handlers.
Source: docs/BRIEF.md §9 (path, profiles, traps 1–4 and 9); CLAUDE.md; frozen contracts src/traps/types.ts, src/traps/browser.ts, src/http/*, src/tracking/*.
Don't: touch src/app, src/messages, src/audit, src/chaos, src/jobs, src/sim, traps 5–8; change exported signatures in src/http or src/tracking; add dependencies; write rows with origin other than synthetic.
Proof: TEST_DATABASE_URL=…/ovcar_b_test pnpm test green with one test file per trap asserting the brief's assertion for both arms, and the trap-3 property test (any parameter set survives every redirect we own, byte for byte); typecheck and lint clean.
