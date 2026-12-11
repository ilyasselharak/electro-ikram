/**
 * Minimal, safe Markdown support for product descriptions (EIK-021).
 *
 * Some descriptions are written in Markdown (headings, **bold**, lists, > quotes). This module
 * parses that subset into a small tree that React renders as elements, so no HTML string is ever
 * injected: any raw HTML in the source stays plain text. Text without Markdown signals is left
 * exactly as written (the page keeps its current plain-text rendering for it).
 *
 * Pure functions, no imports: checked by `node --test src/lib/markdown.test.mjs`.
 */

export type MdInline =
  | { type: "text"; text: string }
  | { type: "strong"; children: MdInline[] }
  | { type: "em"; children: MdInline[] };

export type MdBlock =
  | { type: "heading"; level: number; children: MdInline[] }
  | { type: "paragraph"; lines: MdInline[][] }
  | { type: "list"; ordered: boolean; start: number; items: MdInline[][] }
  | { type: "quote"; blocks: MdBlock[] }
  | { type: "rule" };

const HEADING = /^ {0,3}(#{1,6})[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/;
const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const BULLET = /^[ \t]*[-*+•▪►✓✔][ \t]+(.*)$/;
const ORDERED = /^[ \t]*(\d{1,3})[.)][ \t]+(.*)$/;
const QUOTE = /^ {0,3}>[ \t]?(.*)$/;
const STAR_BULLET = /^[ \t]*\*[ \t]+\S/;
const BOLD_PAIR = /\*\*\S(?:[^\n]*?\S)?\*\*|__\S(?:[^\n]*?\S)?__/;

/** True when the text uses Markdown (headings, bold, "* " bullets or "> " quotes). */
export function looksLikeMarkdown(raw: string | null | undefined): boolean {
  if (!raw) return false;
  if (BOLD_PAIR.test(raw)) return true;
  return raw.split(/\r?\n/).some((l) => HEADING.test(l) || STAR_BULLET.test(l) || QUOTE.test(l));
}

/* --------------------------------- Inline --------------------------------- */

// **strong** | __strong__ | *em* | _em_ | [text](url) | `code`
const INLINE =
  /\*\*(?=\S)([^\n]*?\S)\*\*|(?<![\p{L}\p{N}])__(?=\S)([^\n]*?\S)__(?![\p{L}\p{N}])|(?<![\p{L}\p{N}*])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?![\p{L}\p{N}*])|(?<![\p{L}\p{N}_])_(?=[^\s_])([^_\n]*?[^\s_])_(?![\p{L}\p{N}_])|\[([^\]\n]+)\]\([^)\s]*\)|`([^`\n]+)`/u;

function pushText(out: MdInline[], text: string) {
  // A lone, unmatched "**" is a typo in the source: never show it.
  const t = text.replace(/\*\*+/g, "");
  if (!t) return;
  const last = out[out.length - 1];
  if (last?.type === "text") last.text += t;
  else out.push({ type: "text", text: t });
}

export function parseInline(src: string): MdInline[] {
  const out: MdInline[] = [];
  let rest = src;
  while (rest) {
    const m = INLINE.exec(rest);
    if (!m) {
      pushText(out, rest);
      break;
    }
    pushText(out, rest.slice(0, m.index));
    const [, strong, strong2, em, em2, link, code] = m;
    if (strong !== undefined || strong2 !== undefined) out.push({ type: "strong", children: parseInline(strong ?? strong2) });
    else if (em !== undefined || em2 !== undefined) out.push({ type: "em", children: parseInline(em ?? em2) });
    else pushText(out, link ?? code ?? "");
    rest = rest.slice(m.index + m[0].length);
  }
  return out;
}

/* --------------------------------- Blocks --------------------------------- */

export function parseMarkdown(raw: string): MdBlock[] {
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  const blocks: MdBlock[] = [];
  let para: MdInline[][] | null = null;
  let list: Extract<MdBlock, { type: "list" }> | null = null;
  const close = () => {
    para = null;
    list = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) {
      close();
      continue;
    }
    if (QUOTE.test(line)) {
      close();
      const inner: string[] = [];
      while (i < lines.length && QUOTE.test(lines[i])) inner.push(lines[i++].replace(QUOTE, "$1"));
      i--;
      blocks.push({ type: "quote", blocks: parseMarkdown(inner.join("\n")) });
      continue;
    }
    if (RULE.test(line)) {
      close();
      blocks.push({ type: "rule" });
      continue;
    }
    const h = HEADING.exec(line);
    if (h) {
      close();
      blocks.push({ type: "heading", level: h[1].length, children: parseInline(h[2]) });
      continue;
    }
    const b = BULLET.exec(line);
    const o = b ? null : ORDERED.exec(line);
    if (b || o) {
      const ordered = !!o;
      const text = (b ? b[1] : o![2]).trim();
      const current = list as Extract<MdBlock, { type: "list" }> | null;
      if (current && current.ordered === ordered) {
        current.items.push(parseInline(text));
      } else {
        para = null;
        const next: Extract<MdBlock, { type: "list" }> = {
          type: "list",
          ordered,
          start: o ? Number(o[1]) : 1,
          items: [parseInline(text)],
        };
        blocks.push(next);
        list = next;
      }
      continue;
    }
    const current = list as Extract<MdBlock, { type: "list" }> | null;
    if (current && /^[ \t]+\S/.test(line)) {
      // Indented continuation of the last list item.
      const item = current.items[current.items.length - 1];
      item.push({ type: "text", text: " " }, ...parseInline(line.trim()));
      continue;
    }
    list = null;
    const p = para as MdInline[][] | null;
    if (p) p.push(parseInline(line.trim()));
    else {
      const next: MdInline[][] = [parseInline(line.trim())];
      blocks.push({ type: "paragraph", lines: next });
      para = next;
    }
  }
  return blocks;
}

/* ------------------------------- Plain text ------------------------------- */

export function inlineText(nodes: MdInline[]): string {
  return nodes.map((n) => (n.type === "text" ? n.text : inlineText(n.children))).join("");
}

function blocksText(blocks: MdBlock[]): string {
  return blocks
    .map((b) => {
      switch (b.type) {
        case "heading":
          return inlineText(b.children);
        case "paragraph":
          return b.lines.map(inlineText).join("\n");
        case "list":
          return b.items.map((it, i) => `${b.ordered ? `${b.start + i}.` : "-"} ${inlineText(it)}`).join("\n");
        case "quote":
          return blocksText(b.blocks);
        case "rule":
          return "";
      }
    })
    .filter((s) => s.trim())
    .join("\n\n");
}

/**
 * Plain text for JSON-LD and other text-only outputs: Markdown markers removed, headings,
 * paragraphs and list items kept on their own lines. Text without Markdown is returned as is.
 */
export function markdownToPlainText(raw: string | null | undefined): string {
  if (!raw) return "";
  if (!looksLikeMarkdown(raw)) return raw;
  return blocksText(parseMarkdown(raw)).trim();
}
