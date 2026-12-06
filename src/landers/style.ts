/**
 * Pfotik's own brand stylesheet for landers, inlined in the head so a lander is one self-contained HTML
 * response (offline, no font or image requests). A fictional client's shop page, not an Ovčar tool screen,
 * so it carries its own small palette instead of the tool's tokens. Holds no price: CSS only.
 */
export const LANDER_CSS = `
:root{--bg:#fbf6ee;--ink:#2a2118;--muted:#6b5d4f;--line:#e6dccd;--card:#fffdf9;--act:#a8461f;--act-ink:#fff;--leaf:#2f5d3a}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.l-brand{display:flex;justify-content:center;padding:14px 20px;border-bottom:1px solid var(--line);font-weight:700;letter-spacing:.02em;color:var(--leaf)}
.l-hero,main,.l-footer{max-width:680px;margin:0 auto;padding:0 20px}
.l-hero{padding-top:36px}
h1{font:700 clamp(30px,6vw,46px)/1.1 ui-serif,Georgia,serif;margin:0 0 16px;letter-spacing:-.01em}
.l-hero p{font-size:19px;margin:0 0 8px;color:var(--ink)}
.l-product{margin:20px 0 0;padding:16px 0 4px;background:var(--card);border:1px solid var(--line);border-radius:14px}
.l-product svg{display:block;width:100%;max-width:360px;height:auto;margin:0 auto}
h2{font:700 24px/1.2 ui-serif,Georgia,serif;margin:36px 0 10px}
.l-breed p{margin:0}
.l-benefits ul{list-style:none;padding:0;margin:28px 0 0;display:grid;gap:12px}
.l-benefits li{padding:14px 16px 14px 44px;background:var(--card);border:1px solid var(--line);border-radius:10px;position:relative}
.l-benefits li::before{content:"";position:absolute;left:16px;top:21px;width:14px;height:8px;border:solid var(--leaf);border-width:0 0 3px 3px;transform:rotate(-45deg)}
.l-offer ul{list-style:none;padding:0;margin:32px 0 0;display:grid;gap:10px}
.l-offer a{display:flex;min-height:56px;align-items:center;padding:12px 18px;background:var(--card);border:2px solid var(--line);border-radius:10px;color:var(--ink);text-decoration:none;font-weight:600}
.l-offer a:hover{border-color:var(--act)}
.l-cta{margin:20px 0 40px}
.l-cta a{display:flex;justify-content:center;align-items:center;min-height:56px;padding:14px 20px;border-radius:10px;background:var(--act);color:var(--act-ink);font-weight:700;text-decoration:none;text-align:center}
.l-cta a:hover{filter:brightness(1.08)}
.l-footer{padding-top:20px;padding-bottom:40px;border-top:1px solid var(--line);font-size:14px;color:var(--muted)}
.l-footer a{color:var(--muted);display:inline-block;padding:10px 0;min-height:44px}
`.replace(/\n/g, "");
