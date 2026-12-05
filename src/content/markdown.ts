/** The few markdown shapes our content files use: #, ## headings, "- " lists and paragraphs. */
export type MdBlock = { kind: "h1" | "h2" | "p"; text: string } | { kind: "ul"; items: string[] };

export function parseMarkdown(src: string): MdBlock[] {
  const out: MdBlock[] = [];
  for (const raw of src.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const last = out.at(-1);
    if (line.startsWith("## ")) out.push({ kind: "h2", text: line.slice(3) });
    else if (line.startsWith("# ")) out.push({ kind: "h1", text: line.slice(2) });
    else if (line.startsWith("- ")) {
      if (last?.kind === "ul") last.items.push(line.slice(2));
      else out.push({ kind: "ul", items: [line.slice(2)] });
    } else out.push({ kind: "p", text: line });
  }
  return out;
}
