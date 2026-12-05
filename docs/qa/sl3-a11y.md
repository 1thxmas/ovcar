# SL3 accessibility review (leftover brief B, 2026-12-05)

Scope: /, /kanal, /kanal/1-3, /pasti, /rentgen, /how, /checkout.

**Method and its limit.** At 23:02 UTC nothing was listening on http://localhost:3000 (curl to
localhost and 127.0.0.1 both got "connection refused", and no next/node process was running). The shared
rules forbid starting servers, so the live pass with puppeteer-core and google-chrome did not run, and
there are **no screenshots** in docs/qa/sl3-a11y/. This review is a static read of the routes, the shared
components and the CSS. Contrast ratios are WCAG 2.x values, worked out from the :root tokens in
src/app/layout.tsx and the kit grounds in public/assets/system.css. Each finding should be confirmed in a
browser once the production build is back up.

## Passes (checked in source)
- Every route in scope has a `<main id="top">`, one `<h1>`, a skip link (`.skip-link` becomes visible
  on :focus), `<nav aria-label="Glavna">` with `aria-current="page"`, and a footer landmark.
- Body text contrast passes: ink on bg is 11.4:1, muted on bg 5.3:1, muted on surface 4.7:1,
  inverse muted on inverse bg 5.7:1, white on the action colour 6.2:1.
- There is a global `:focus-visible` outline (2px, `--action`) and no `outline:none` on interactive
  elements. The one in globals.css:149 only affects pre/code/td/figure.
- The phone menu toggle has an aria-label, and system.js keeps aria-expanded in sync and closes it on Escape.
- The Radix Sheet has a Dialog.Title, a visible Close button and a focus trap.
- Job step icons are aria-hidden and the status is in sr-only text (task/parts.tsx, task1/flow.tsx).
- Checkout: the selects are wrapped in `<label>`, the demo controls sit in a `<fieldset>` with a
  `<legend>`, `lang` is set per market, and errors use role="alert". The motion kit honours
  prefers-reduced-motion. No unlabelled icon-only buttons and no `<img>` without alt.

## Findings, most severe first

### Medium
1. **Checkout: focus is lost after Pay, and the result may not be announced.** In src/app/checkout/form.tsx:130
   the Pay button is `disabled` while the request runs, so the browser drops focus to `<body>`. On success the
   whole form is replaced by `.checkout__card role="status"` (form.tsx:66), which is added to the page already
   holding its content. Many screen readers don't announce a live region that arrives with its content
   already in it. Result: keyboard and screen-reader users land at the top of the page with no
   confirmation. Fix: move focus to the "paid" h2 (tabIndex=-1), or keep one live region mounted and change
   only its text. Use aria-disabled instead of disabled.
2. **Job progress on /kanal/1-3 is silent.** The step lists in task/parts.tsx:44 and task1/flow.tsx:121 update
   by polling, but they have no aria-live. Across src/components only tour/driver.tsx and my-click.tsx have
   live regions. A screen-reader user who presses Run hears nothing when steps finish or fail. Fix: a polite
   live region that holds one summary line ("3/5 done", "failed at X").
3. **Form control borders are below 3:1 (WCAG 1.4.11).** The checkout selects (globals.css:113) and the
   /obiski token input use `--line-strong`, which is ink at 20% (about #bebdb8 on #dfdedb, roughly 1.4:1). The
   edge of the control is barely visible. Fix: use `--muted` or ink at 45% or more for control borders.
4. **"OK" green text fails contrast.** `--color-ok` #2f7a4b is 3.9:1 on bg and 3.5:1 on surface. It is used as
   text in task1/flow.tsx:161 (text-lg, so roughly large text, borderline) and task2/flow.tsx:107 (body-size
   `<p>`, a failure). Fix: darken it to about #276640 (≥4.5:1 on both).
5. **Scroll regions that can't be reached by keyboard.** `pre` blocks with `max-h-* overflow-auto` and no
   focusable content: rentgen/views.tsx:262 (raw payload) and task2/flow.tsx:88 (the CSV). The table
   wrappers at rentgen/views.tsx:28 and :159, kanal/[task]/page.tsx:32 and task2/flow.tsx:127 scroll
   horizontally on a phone. Without Chrome's focusable-scroller default (Firefox, Safari) they can't be
   scrolled from the keyboard. Fix: `tabIndex={0}` plus `role="region"` and `aria-label` on the wrapper.

### Low
6. **The tour bar re-reads everything.** tour/driver.tsx:145 puts `aria-live="polite"` on the whole
   `role="region"`, so each step announces the caption, the step counter and the button labels. Put the live
   region on the caption only.
7. **Data tables have no caption and no row headers.** rentgen/views.tsx:90, 160, 209 and 240: the
   first-column cells (ad or campaign name) are `<td>`, and there is no `<caption>` or `aria-labelledby` to
   the section h2. Make the first cell `<th scope="row">` and add `scope="col"` on the header row of the
   two-row header at :163-169.
8. **Accent on surface is 4.1:1.** `--p-accent` #2456d6 on `--p-surface` #d3d2ce fails 4.5:1. On bg it passes
   (4.6:1). `.link` text inside surface cards or `bg-surface` table heads would fail. Check in the browser.
   `--color-bad` on surface is also only 4.3:1.
9. **Duplicate link text.** On / and /kanal each of the three channel messages has the same two links
   ("by hand" and "take it", channel/message.tsx:14-15) pointing to different tasks. In a screen reader's
   link list they can't be told apart. Add the task number in sr-only text or use aria-describedby to the
   message.
10. **The checkout strip is outside every landmark.** `.checkout__strip` (checkout/page.tsx:33) sits outside
    `<main>`. Wrap it in `<header>` or move it into an `aside`/region with a label.

## Not checked (needs the live build)
Rendered focus order, focus visibility on the inverse #pasti ground and the tour bar, the Sheet's focus
return, 200% zoom and reflow at 320px, the real computed colours (the kit's color-mix grounds), and
screenshots.
