// Run: node --test src/lib/markdown.test.mjs   (Node 22.18+/24 strips the TypeScript types)
import { test } from "node:test";
import assert from "node:assert/strict";
import { looksLikeMarkdown, parseInline, parseMarkdown, markdownToPlainText } from "./markdown.ts";

test("plain text is not treated as Markdown and is returned unchanged", () => {
  const plain = [
    "Pétrin de haute performance avec une puissance de 1000 watts",
    "- Variateur de vitesse électronique + fonction impulsion",
    "• Bol inox 5 L",
    "4. Caractéristiques techniques",
    "Modèle : WMA_10KG, 5*2 programmes, <b>pas du HTML</b>",
  ].join("\n");
  assert.equal(looksLikeMarkdown(plain), false);
  assert.equal(markdownToPlainText(plain), plain);
  assert.equal(markdownToPlainText(""), "");
  assert.equal(markdownToPlainText(undefined), "");
});

test("detects headings, bold, star bullets and quotes", () => {
  assert.ok(looksLikeMarkdown("### Titre\ntexte"));
  assert.ok(looksLikeMarkdown("Le **chauffe-eau** Daiko"));
  assert.ok(looksLikeMarkdown("* **Marque :** Daiko"));
  assert.ok(looksLikeMarkdown("> citation"));
  assert.ok(!looksLikeMarkdown("#1 des ventes"));
});

test("inline: bold, italic, links and code become nodes or text, no markers left", () => {
  assert.deepEqual(parseInline("**Marque :** Daiko"), [
    { type: "strong", children: [{ type: "text", text: "Marque :" }] },
    { type: "text", text: " Daiko" },
  ]);
  assert.deepEqual(parseInline("un *bon* choix"), [
    { type: "text", text: "un " },
    { type: "em", children: [{ type: "text", text: "bon" }] },
    { type: "text", text: " choix" },
  ]);
  assert.deepEqual(parseInline("voir [ici](https://x.ma) et `CEG-652EK`"), [{ type: "text", text: "voir ici et CEG-652EK" }]);
  // snake_case model codes and a stray ** are not emphasis; the stray ** is dropped.
  assert.deepEqual(parseInline("WMA_10KG_TL **oops"), [{ type: "text", text: "WMA_10KG_TL oops" }]);
  // HTML stays text (React escapes it).
  assert.deepEqual(parseInline("<img src=x onerror=alert(1)>"), [{ type: "text", text: "<img src=x onerror=alert(1)>" }]);
});

test("blocks: headings, paragraphs with line breaks, lists, quotes, rules", () => {
  const md = [
    "# Titre",
    "",
    "Ligne 1",
    "Ligne 2",
    "## Avantages",
    "* **Marque :** Daiko",
    "* Débit : 6 L/min",
    "  suite de l'item",
    "1. Un",
    "2. Deux",
    "---",
    "> **Citation**",
  ].join("\n");
  const blocks = parseMarkdown(md);
  assert.deepEqual(
    blocks.map((b) => b.type),
    ["heading", "paragraph", "heading", "list", "list", "rule", "quote"],
  );
  assert.equal(blocks[0].level, 1);
  assert.equal(blocks[1].lines.length, 2);
  assert.equal(blocks[3].ordered, false);
  assert.equal(blocks[3].items.length, 2);
  assert.equal(blocks[4].ordered, true);
  assert.equal(blocks[4].start, 1);
});

test("plain-text output keeps the words and drops every marker", () => {
  const md = "### Chauffe-eau Daiko\n\nLe **chauffe-eau** est *pratique*.\n\n* **Marque :** Daiko\n* **Modèle :** CEG-652EK\n\n---\n\n> **Note**";
  const out = markdownToPlainText(md);
  assert.equal(out, "Chauffe-eau Daiko\n\nLe chauffe-eau est pratique.\n\n- Marque : Daiko\n- Modèle : CEG-652EK\n\nNote");
  assert.ok(!/[*#>]/.test(out));
});

test("Arabic text is handled the same way", () => {
  const out = markdownToPlainText("## سخان الماء دايكو\n\n**القدرة:** 1500 واط");
  assert.equal(out, "سخان الماء دايكو\n\nالقدرة: 1500 واط");
});
