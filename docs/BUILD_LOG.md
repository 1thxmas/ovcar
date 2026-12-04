# Build log

Facts only, per phase: what was built, how it was split, what failed, how it was caught.

## P0 (main thread)
- Confirmed `.claude/skills/design-taste-frontend/SKILL.md` exists. Saved the brief verbatim to docs/BRIEF.md.
- PLAN.md (decisions D1–D13), CLAUDE.md (44 lines), memory/ seeded from the brief (6 files), four repo skill stubs.
- Postgres 16 started; roles and databases `ovcar`, `ovcar_test` created. Next 16.5, TypeScript 6.0.3 (eslint-config-next caps TS below 6.1).

## P1 (main thread): contracts and walking skeleton
- Schema (src/db/schema.ts, one migration). Market config (config/markets/*.json, Zod), money, Clock, PRNG, ad-name grammar, job runner.
- Click path as plain handlers: /go, /s, lander (server-rendered HTML), legal pages, POST /api/checkout with mock payment. Next route files are thin wrappers.
- In-process router plus a synthetic browser with one cookie jar per host.
- Seed: DE, AT, CH with one generic JF lander each (AT/CH by locale transform from config), funnels, the `prijava` funnel and shortlink. Each market goes live only by passing the lander audit; the schema enforces it.
- Proof: tests/skeleton.test.ts drives ad URL → /go → lander → checkout on a second origin → order attributed at ad level with fbc `fb.1.{ms}.{fbclid}`. Real HTTP check against `next start` with CHECKOUT_ORIGIN on 127.0.0.1: token order attributed (ad), tokenless order unattributed.
- Caught by the architecture test on first run: market literals in src/ (locale transform names in src/landers/locale.ts, a de-DE fallback in the breed-name lookup, a hard-coded filter in the seed). Fixed by moving transforms to config/locale-transforms.json and adding `seededLive` to market config.

## P2 (main thread): design foundation
- Skill invoked; dealt once (hero triptych re-dealt to centred, nav-mega re-dealt to nav-centre, lit ground sand). docs/DESIGN.md holds the deal and conflicts.
- Kit CSS/JS copied unchanged to public/assets (ui/ui.js added after a 404). Fonts self-hosted from Google Fonts (latin + latin-ext) in public/fonts, per the brief's offline rule.
- Kit JS loads after hydration (dynamic import in a client component) so it never edits DOM React is hydrating.
- `/`: centred hero whose window is the #dev-marketing channel; channel + "Tvoj klik" split; Pasti teaser on the inverse ground with the line-carries-colour moment and a still of trap 3 in both arms; footer-statement with close-word, repo link, commit, modes.
- 390×664 first screen measured: headline, sub-line, button, framing line, message 1 and both its buttons end at y=620.
- Gate runs against `next start` on :3000 (`gate.mjs http://localhost:3000/`):
  - Round 1: FAIL 18. Real fixes: lead contrast, footer row on the grid, channel marked as a UI fragment (`.ui`), splits for #kanal and #pasti, trap-3 picture added, the inverse ground leaking into the card's tokens.
  - Round 2: FAIL 6. Fixes: hero window `data-visual` (cards.md), lead contrast selector, close-word line height, "Tvoj klik" card in #kanal, #pasti two phone screens.
  - Round 3: GATE: OPEN 7 (rounds used up, non-blocking). Open: close__word "Ovčar" caron reported cut; hero window's second message ends 7px under the 1440 content line; #pasti/footer gap at 390; "Tvoj klik" card text inset 17px from the wrap line (edge-left ×3); #kanal sparse at 1440 (47%). Carried to the ship-line pass.
  - Waivers (2 of 5): container-edges on the moment's own injected stage; hero-lines on the brief's verbatim h1.
