# DESIGN

The design read, the deal, tokens, conflicts and waivers. On what gets built the brief wins; on how it
looks the skill (`design-taste-frontend`) wins. UI subagents read this file and invoke the skill for its
rules; they never deal and never run the gate.

## Read

Two kinds live in one app, and the skill treats them differently:

- **Ovčar** (the tool) is software: an internal tool for a marketing team, shown as a demo. Page type
  `software`, site-kind `software`. Full skill treatment on `/`, `/how`, `/prva-dva-tedna`.
- **Pfotik landers** are a physical product (dog supplements). Page type `product`, site-kind `other`:
  flat grounds, type and colour, no effects. They are server-rendered HTML that load the kit files
  directly from `/assets`.
- Tool screens (Pasti, task and job screens, Rentgen, checkout, admin) follow the skill's redirect to
  a real design system: shadcn-style components on Radix with Tailwind v4 and lucide icons, under the
  skill's type, colour, copy and anti-slop rules and on the same tokens.

## The deal (once, P2; `.taste-skill/` holds the history)

- Gate armed: `gate.mjs --start http://localhost:3000/ --kind software --category "internal tracking
  tool for marketing requests" --primary "Pokaži mi · 90 s"` (3 rounds, max 5 waivers).
- Hero: dealt `triptych` first; its use (a product with many outputs, a collage that changes every
  2.8 s, the button under the collage at 390) does not fit a channel whose first message must stay
  readable and tappable, so dealt again per the skill's rule: **`centred`** (pill, centred h1, grey
  line, buttons, then one window rising out of a lit frame). The window is the work: the
  `#dev-marketing` channel with message 1 and its two buttons.
- Palette **`stone-blueprint`** (warm stone ground #dfdedb, ink #26251e, blue accent #2456d6): a
  developer tool's room of paper and blueprints; blue is the one action colour.
- Type **`host`**: Host Grotesk (display 500, text 400/500) + JetBrains Mono. Covers č, š, ž.
- Radius **`sharp`** (the skill's rule for developer tools). Buttons **`tonal`**. Mark **`ring`**.
- Nav dealt `nav-mega`; its panel needs link columns and a picture card that the tool does not have
  (two to four plain words), so dealt again from the rest: `nav-cards` needs photographs, so per the
  skill's rule it becomes **`nav-centre`**.
- Footer **`footer-statement`** (the lit ground). Close **`close-word`**. Rhythm **`space`**.
- Moment (1): **`line-carries-colour`** on the section that sits on a new ground (the Pasti teaser on
  `/`).
- Landers (Pfotik): the brand's own colours through `start.mjs brand --page product` (a brand's colours
  are not a deal; the skill routes a client's own colours through `brand`). One flat brand band.

## Tokens (one source)

`src/app/globals.css` carries the `:root` block exactly as `start.mjs css` printed it. The kit's CSS is
loaded as plain files from `/public/assets` (unchanged copies; the gate's kit-edited check compares
them). Tailwind's theme variables map onto the kit tokens (`--bg`, `--surface`, `--ink`, `--muted`,
`--action`, `--line`, radii), so shadcn components and the kit draw from the same values. The kit's CSS
is unlayered and Tailwind's is layered, so kit element rules win: tool screens set headings through the
kit's sizes and use Tailwind for layout only. The shadcn Button renders the kit's `.btn` classes, so the
app has one button look.

## Conflicts with the brief (brief wins on what, skill on how)

- **First screen.** The brief fixes it: wordmark + badge, h1, sub-line, framing line, one primary
  button, the start of message 1 with its two buttons, nothing else, at 390×664. The skill wants the
  hero alone on the first screen, one quieter level of small text and an h1 with a noun naming the
  category. Resolution: message 1 is the hero's picture (the work), so the hero stays one screen. The
  sub-line is the lead; the framing line is the one quieter level, under the button. The h1 is the
  brief's two-fragment sentence, used once.
- **Language.** All app copy is Slovenian (brief). copy-lint's word lists are English; its hits on
  Slovenian words are waived hit by hit with the brief as the reason.
- **Static export.** Not applicable: the app is dynamic (brief §4).
- **Photographs.** The network cannot reach photo libraries, so pages are type- and colour-led (brief
  §4). No hotlinks, no fake photographs.
- **Tool screens** are out of the skill's scope (it says so). If the gate fires on them, a waiver:
  "out of the skill's scope; design system used".

## Waivers

Every waiver is logged here and in docs/BUILD_LOG.md with its reason (`.taste-skill/waivers.json`).
- container-edges, `section#pasti > div.mo-lc__stage`: the moment's own stage, injected by the kit's moment.js.
- hero-lines, `section.hero h1`: the h1 is the brief's verbatim 58-character sentence; three balanced lines at 1440.

Lit ground dealt: **sand** (`<html data-ground="sand">`). Fonts self-hosted in public/fonts (brief: offline assets).
