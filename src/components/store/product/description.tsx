import { Fragment, type ReactNode } from "react";
import { looksLikeMarkdown, parseMarkdown, type MdBlock, type MdInline } from "@/lib/markdown";

/**
 * Product description body. Markdown descriptions are rendered as React elements (no HTML
 * injection); plain-text descriptions keep the original pre-line rendering unchanged.
 * Headings never become an <h1>: the section already has an <h2>, so the top Markdown level
 * maps to <h3> and any deeper level to <h4>.
 */
export function ProductDescription({ text }: { text: string }) {
  if (!looksLikeMarkdown(text)) {
    return <div className="mt-4 whitespace-pre-line leading-relaxed text-foreground/85">{text}</div>;
  }
  const blocks = parseMarkdown(text);
  const levels = [...new Set(collectLevels(blocks))].sort((a, b) => a - b);
  const tagFor = (level: number) => (levels.indexOf(level) <= 0 ? "h3" : "h4");
  return <div className="mt-4 space-y-3 leading-relaxed text-foreground/85">{renderBlocks(blocks, tagFor)}</div>;
}

function collectLevels(blocks: MdBlock[]): number[] {
  return blocks.flatMap((b) => (b.type === "heading" ? [b.level] : b.type === "quote" ? collectLevels(b.blocks) : []));
}

function renderBlocks(blocks: MdBlock[], tagFor: (level: number) => "h3" | "h4"): ReactNode[] {
  return blocks.map((b, i) => {
    switch (b.type) {
      case "heading": {
        const Tag = tagFor(b.level);
        return (
          <Tag key={i} className={Tag === "h3" ? "pt-2 text-lg font-bold text-navy" : "pt-1 text-base font-semibold text-navy"}>
            {renderInline(b.children)}
          </Tag>
        );
      }
      case "paragraph":
        return (
          <p key={i}>
            {b.lines.map((line, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {renderInline(line)}
              </Fragment>
            ))}
          </p>
        );
      case "list": {
        const items = b.items.map((it, j) => <li key={j}>{renderInline(it)}</li>);
        return b.ordered ? (
          <ol key={i} start={b.start} className="list-decimal space-y-1 ps-5">
            {items}
          </ol>
        ) : (
          <ul key={i} className="list-disc space-y-1 ps-5">
            {items}
          </ul>
        );
      }
      case "quote":
        return (
          <blockquote key={i} className="space-y-3 border-s-4 border-border ps-4 text-foreground/75">
            {renderBlocks(b.blocks, tagFor)}
          </blockquote>
        );
      case "rule":
        return <hr key={i} className="border-border" />;
    }
  });
}

function renderInline(nodes: MdInline[]): ReactNode[] {
  return nodes.map((n, i) => {
    if (n.type === "text") return <Fragment key={i}>{n.text}</Fragment>;
    if (n.type === "strong")
      return (
        <strong key={i} className="font-semibold text-foreground">
          {renderInline(n.children)}
        </strong>
      );
    return <em key={i}>{renderInline(n.children)}</em>;
  });
}
