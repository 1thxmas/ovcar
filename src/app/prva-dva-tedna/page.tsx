import fs from "node:fs";
import type { Metadata } from "next";
import { SiteHeader, ToolFooter } from "@/components/shell";
import { parseMarkdown } from "@/content/markdown";
import { sl } from "@/messages/sl";
import { repoPath } from "@/repo-path";

export const metadata: Metadata = { title: `${sl.footer.firstWeeks} · ${sl.brand}` };

/** Renders content/prva-dva-tedna.sl.md as written (brief §7: exact text, never rewritten). */
export default function FirstTwoWeeksPage() {
  const blocks = parseMarkdown(fs.readFileSync(repoPath("content", "prva-dva-tedna.sl.md"), "utf8"));
  return (
    <>
      <SiteHeader />
      <main id="top" className="tool">
        <article className="wrap prose-note">
          {blocks.map((b, i) =>
            b.kind === "ul" ? (
              <ul key={i}>{b.items.map((t) => <li key={t}>{t}</li>)}</ul>
            ) : b.kind === "h1" ? (
              <h1 key={i} className="t-h2">{b.text}</h1>
            ) : b.kind === "h2" ? (
              <h2 key={i}>{b.text}</h2>
            ) : (
              <p key={i} className="t-lead">{b.text}</p>
            ),
          )}
        </article>
      </main>
      <ToolFooter />
    </>
  );
}
