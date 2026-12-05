/** Browsers ask for /favicon.ico whatever the head says; answer with the same mark as public/favicon.svg. */
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#dfdedb"/><circle cx="16" cy="16" r="9" fill="none" stroke="#26251e" stroke-width="4"/></svg>`;

export function GET() {
  return new Response(SVG, { headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=86400" } });
}
