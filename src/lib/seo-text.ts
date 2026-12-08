/**
 * Fallback SEO titles and meta descriptions for product and category pages.
 *
 * Used only when the owner has not written an SEO title or description in admin.
 * Pure functions (no server or Convex imports) so the rules can be checked in isolation.
 *
 * Rules
 * - Titles: at most 60 characters, never cut inside a word. "Prix Maroc" (FR) /
 *   "السعر في المغرب" (AR) is added when it fits; the store name only if there is room left.
 * - Descriptions: 140 to 160 characters when the source allows, plain text (no newlines,
 *   bullets or markdown), cut on a word boundary, always ending with delivery + cash on delivery.
 */

export type SeoLocale = "fr" | "ar";

export const TITLE_MAX = 60;
export const DESC_MIN = 140;
export const DESC_MAX = 160;

const CTA = {
  fr: "Livraison partout au Maroc, paiement à la livraison.",
  ar: "التوصيل إلى جميع مدن المغرب والدفع عند الاستلام.",
} as const;

const PRICE_TERM = {
  fr: "Prix Maroc",
  ar: "السعر في المغرب",
} as const;

const ARABIC = /[\u0600-\u06FF]/;
const ELLIPSIS = "…";

/* ------------------------------- Text helpers ------------------------------- */

const collapse = (s: string) => s.replace(/\s+/g, " ").trim();

/** Short words that should not end a cut text. */
const DANGLING =
  /[\s,;:–—\-/(&+]+$|\s+(?:de|du|des|d'|d’|la|le|les|l'|l’|et|ou|à|a|au|aux|en|avec|pour|sur|par|un|une|sans|dans|son|sa|ses|votre|vos|من|في|على|مع|و|إلى|عن)$/i;

/** Cut `text` to at most `max` characters on a word boundary (no mid-word cut). */
export function cutAtWord(text: string, max: number, ellipsis = false): string {
  const s = collapse(text);
  if (s.length <= max) return s;
  const room = ellipsis ? max - 1 : max;
  let cut = s.slice(0, room + 1);
  const lastSpace = cut.lastIndexOf(" ");
  cut = lastSpace > 0 ? cut.slice(0, lastSpace) : "";
  let prev = "";
  while (cut && cut !== prev) {
    prev = cut;
    cut = cut.replace(DANGLING, "").trim();
  }
  if (!cut) return "";
  return ellipsis ? `${cut.replace(/[.,;:!?]+$/, "")}${ELLIPSIS}` : cut;
}

/** Keep whole spec items ("volume 275 L, couleur silver") within `max` characters. */
function cutAtItem(text: string, max: number): string {
  const items = text.split(", ");
  let out = "";
  for (const item of items) {
    const next = out ? `${out}, ${item}` : item;
    if (next.length > max) break;
    out = next;
  }
  return out || cutAtWord(text, max, true);
}

/** Plain text from supplier/admin text: no markdown, no bullets, no tabs or newlines. */
export function plainText(raw: string | undefined | null): string {
  if (!raw) return "";
  const lines = raw
    .replace(/\r/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") // markdown links
    .replace(/<[^>]+>/g, " ") // stray html
    .split("\n")
    .map((l) =>
      l
        .replace(/^\s*#{1,6}\s.*$/, "") // markdown headings (usually repeat the product name)
        .replace(/^\s*(?:[-*•·▪►✓✔]+|\d+[.)])\s*/, "") // bullets and list numbers
        .replace(/[*_`~]{1,3}/g, "")
        .replace(/\t+/g, " : ")
        .trim(),
    )
    .filter(Boolean);
  let out = "";
  for (const line of lines) {
    if (!out) out = line;
    else out += /[.!?:;,،؛]$/.test(out) ? ` ${line}` : `, ${line}`;
  }
  return collapse(out.replace(/\s+([,.])/g, "$1").replace(/\s*:\s*/g, " : "));
}

/* ------------------------------ Name clean-up ------------------------------ */

/** Upper-case words that stay upper-case (units, standards, acronyms). */
const KEEP_UPPER = new Set([
  "TV", "HD", "UHD", "FHD", "QLED", "OLED", "LED", "LCD", "BTU", "USB", "HDMI", "WIFI", "DP", "TR",
  "LG", "TCL", "JVC", "AEG", "HP", "XL", "XXL", "UV", "CD", "DVD", "GPS",
]);
/** Abbreviations used by suppliers, expanded to readable French. */
const EXPAND: Record<string, string> = {
  MAL: "machine à laver",
  REF: "réfrigérateur",
  REFRIGERATEUR: "réfrigérateur",
  REFREGIRATEUR: "réfrigérateur",
  CONGELATEUR: "congélateur",
  ELECTRIQUE: "électrique",
  RECHAUD: "réchaud",
  TELEVISEUR: "téléviseur",
  CUISINIERE: "cuisinière",
  SECHE: "sèche",
  PETRIN: "pétrin",
};
const FR_SMALL = new Set(["EN", "DE", "DU", "LA", "LE", "ET", "AU", "UN", "OU", "SUR", "LES", "DES", "AUX", "UNE", "PAR", "BOL", "NET", "SAC"]);

/** Readable brand name: "Lg" -> "LG", "WHIRLPOOL" -> "Whirlpool", "cuisi max" -> "Cuisi Max". */
export function displayBrand(name: string | undefined | null): string {
  const s = collapse(name ?? "");
  if (!s) return "";
  if (/^[a-z]{2,3}$/i.test(s)) return s.toUpperCase();
  return s
    .split(" ")
    .map((w) => {
      if (w === w.toUpperCase() && w.length > 3) return w[0] + w.slice(1).toLowerCase();
      if (w[0] === w[0].toLowerCase()) return w[0].toUpperCase() + w.slice(1);
      return w;
    })
    .join(" ");
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Lower-case copy of `s` without accents, the same length as `s` (one character per
 * UTF-16 unit), so match positions found in it are valid in `s`: "Génial" -> "genial".
 */
function fold(s: string): string {
  let out = "";
  for (const c of s.split("")) {
    const f = c.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    out += f.length === 1 ? f : c;
  }
  return out;
}

/**
 * Turns a supplier name ("REFREGIRATEUR LG 2 PORTES STATIQUE 275L NET INOX") into readable
 * case ("Réfrigérateur LG 2 portes statique 275L net inox"). Model codes (any word with a digit),
 * known acronyms and mixed-case words are kept as written. Arabic text is returned unchanged.
 */
export function readableName(raw: string, brand?: string | null): string {
  let s = collapse(raw ?? "");
  if (!s || ARABIC.test(s)) return s;
  const brandName = displayBrand(brand);
  const brandRe = brandName ? new RegExp(`^${escapeRe(brandName)}$`, "i") : null;

  const words = s.split(" ").map((token) => {
    if (/\d/.test(token)) return token; // model codes, capacities: GR-B302PQCF, 275L, 8KG
    return token.replace(/[A-Za-zÀ-ÖØ-öø-ÿ]+/g, (w) => {
      if (brandRe && brandRe.test(w)) return brandName;
      if (w.length < 2 || w !== w.toUpperCase()) return w; // mixed case or single letter: as written
      if (EXPAND[w]) return EXPAND[w];
      if (KEEP_UPPER.has(w)) return w;
      if (w.length === 2 && !FR_SMALL.has(w)) return w; // likely an acronym or model letters
      return w.toLowerCase();
    });
  });
  s = words.join(" ");
  // "machine a laver" -> "machine à laver"
  s = s.replace(/\b(machine|machines)\s+a\s+(laver|café|cafe)\b/gi, "$1 à $2");
  // Drop a repeated brand ("Samsung … Samsung"), ignoring accents and case ("Hüst … Hust").
  if (brandName) {
    const re = new RegExp(`\\b${escapeRe(fold(brandName))}\\b`, "g");
    const folded = fold(s);
    let out = "";
    let last = 0;
    let seen = false;
    for (const m of folded.matchAll(re)) {
      if (!seen) {
        seen = true;
        continue;
      }
      out += s.slice(last, m.index);
      last = m.index + m[0].length;
    }
    s = collapse(out + s.slice(last));
  }
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/**
 * Name plus the brand when the name does not already contain it. Accents and case are
 * ignored, so "Réfrigérateur Génial …" with brand "Genial" does not repeat the brand.
 */
function nameWithBrand(name: string, brand: string) {
  if (!brand) return name;
  const has = new RegExp(`(^|[^\\p{L}])${escapeRe(fold(brand))}([^\\p{L}]|$)`, "u").test(fold(name));
  return has ? name : `${name} ${brand}`;
}

/** First segment of a name like "Climatiseur … 24000 BTU - Refroidissement et chauffage". */
function mainSegment(name: string) {
  const seg = name.split(/\s[-–—|]\s|,\s/)[0].trim();
  return seg.length >= 15 ? seg : name;
}

/* ------------------------------ Model number ------------------------------ */

/** Labels that name the manufacturer's model number ("Modèle", "Référence", "Model", "MPN"). */
const MODEL_LABEL = /^(?:mod[eè]le|model|r[ée]f[ée]rence|r[ée]f\.?|mpn|num[ée]ro de mod[eè]le)$/i;
/** A model code: letters and digits, no spaces (GR-B302PQCF, CBE50, WMA-10KG1004-TL.PLC). */
const MODEL_CODE = /^(?=[^\s]*\p{L})(?=[^\s]*\d)[\p{L}\d][\p{L}\d./_-]{1,38}[\p{L}\d]$/u;

function cleanModel(value: string, sku: string | undefined) {
  const v = collapse(value.replace(/[*_`]/g, "")).replace(/[.,;]+$/, "");
  if (!MODEL_CODE.test(v)) return undefined;
  if (/^ED-/i.test(v) || (sku && v.toLowerCase() === sku.toLowerCase())) return undefined; // internal code
  return v;
}

/**
 * The manufacturer's model number, only when the product record states it: a spec row
 * labelled "Modèle"/"Référence"/…, else a "Modèle : …" line in the description.
 * Supplier references ("Référence fournisseur") and the internal ED- code are never used.
 * Returns undefined when there is none, or when the record gives two different ones.
 */
export function productModelNumber(input: {
  specs?: { labelFr: string; valueFr: string }[];
  description?: string | null;
  sku?: string;
}): string | undefined {
  const found = new Set<string>();
  for (const spec of input.specs ?? []) {
    if (!MODEL_LABEL.test(collapse(spec.labelFr.replace(/[*_:`]/g, "")))) continue;
    const v = cleanModel(spec.valueFr, input.sku);
    if (v) found.add(v);
  }
  if (found.size === 0 && input.description) {
    for (const raw of input.description.replace(/\r/g, "").split("\n")) {
      const line = raw.replace(/^\s*(?:[-*•·]+\s*)?/, "").replace(/[*_`]/g, "").trim();
      const m = line.match(/^(mod[eè]le|model|r[ée]f[ée]rence|mpn)\s*(?::|\t)?\s*(\S+)$/i);
      if (!m) continue;
      const v = cleanModel(m[2], input.sku);
      if (v) found.add(v);
    }
  }
  if (found.size !== 1) return undefined;
  return [...found][0];
}

/* --------------------------------- Titles --------------------------------- */

function firstFit(candidates: string[], max = TITLE_MAX) {
  return candidates.find((c) => c && c.length <= max);
}

/**
 * Fallback product title (absolute, store name included only when it fits).
 * FR: "Réfrigérateur LG 2 portes statique 275L net inox – Prix Maroc"
 * AR: "… – السعر في المغرب | Electro-Ikram"
 */
export function productSeoTitle(input: {
  name: string;
  brand?: string | null;
  locale: SeoLocale;
  store: string;
}): string {
  const brand = displayBrand(input.brand);
  const name = readableName(input.name, input.brand);
  const full = nameWithBrand(name, brand);
  const main = nameWithBrand(mainSegment(name), brand);
  const pm = ` – ${PRICE_TERM[input.locale]}`;
  const st = ` | ${input.store}`;
  const fit = firstFit([
    full + pm + st,
    full + pm,
    main + pm + st,
    main + pm,
    full + st,
    full,
    main + st,
    main,
  ]);
  if (fit) return fit;
  // Very long name: keep "Prix Maroc" when at least ~35 characters of the name survive.
  const room = TITLE_MAX - pm.length;
  const short = cutAtWord(main, room);
  if (short.length >= 35) return short + pm;
  return cutAtWord(main, TITLE_MAX);
}

/**
 * Fallback category title.
 * FR: "Réfrigérateurs Alaska, Siera – Prix au Maroc | Electro-Ikram"
 * AR: "أسعار الثلاجات في المغرب – Alaska وSiera | Electro-Ikram"
 */
export function categorySeoTitle(input: {
  name: string;
  brands?: string[];
  locale: SeoLocale;
  store: string;
}): string {
  const name = collapse(input.name);
  const brands = (input.brands ?? []).map(displayBrand).filter(Boolean).slice(0, 3);
  const st = ` | ${input.store}`;
  const build = (k: number, store: boolean) => {
    const b = brands.slice(0, k);
    const core =
      input.locale === "ar"
        ? `أسعار ${name} في المغرب${b.length ? ` – ${joinAr(b)}` : ""}`
        : `${name}${b.length ? ` ${b.join(", ")}` : ""} – Prix au Maroc`;
    return store ? core + st : core;
  };
  const candidates: string[] = [];
  for (let k = brands.length; k >= 0; k--) candidates.push(build(k, true));
  for (let k = brands.length; k >= 0; k--) candidates.push(build(k, false));
  return firstFit(candidates) ?? cutAtWord(build(0, false), TITLE_MAX);
}

function joinAr(items: string[]) {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join("، ")} و${items[items.length - 1]}`;
}

function joinFr(items: string[]) {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} et ${items[items.length - 1]}`;
}

/* ------------------------------ Descriptions ------------------------------ */

/** Supplier lines that add nothing to a snippet. */
const JUNK =
  /^(plus d[’']information|marque|brand|sous-état|reference fournisseur|référence fournisseur|fonction du produit|unité interne|unité externe|ugs|sku|catégories|catégorie)\b/i;

/** Readable spec or prose snippet from a product description. */
export function descriptionSnippet(raw: string | undefined | null): { text: string; kind: "spec" | "prose" } {
  if (!raw) return { text: "", kind: "prose" };
  const lines = raw.replace(/\r/g, "").split("\n").map((l) => l.trim()).filter(Boolean);
  const specLines = lines.filter((l) => /\t|\s:\s|^[^:]{2,40}:\s?\S/.test(l));
  if (lines.length >= 3 && specLines.length >= Math.ceil(lines.length / 2)) {
    const specs = specLines
      .map((l) => plainText(l.replace(/^\s*[-*•]+\s*/, "")))
      .map((l) => l.split(" : ").map((p) => p.trim()).filter(Boolean))
      .filter((parts) => parts.length >= 2 && !JUNK.test(parts[0]))
      .map(([k, ...v]) => {
        const key = k === k.toUpperCase() ? k.toLowerCase() : k[0].toLowerCase() + k.slice(1);
        const value = v.join(" ");
        const val = value === value.toUpperCase() && /[A-Z]{4}/.test(value) && !/\d/.test(value) ? value.toLowerCase() : value;
        return `${key} ${val}`.replace(/\s+/g, " ");
      });
    return { text: specs.join(", "), kind: "spec" };
  }
  return { text: plainText(lines.filter((l) => !JUNK.test(l)).join("\n")), kind: "prose" };
}

/** Assemble lead + optional snippet + fillers + CTA, aiming for 140–160 characters. */
function assemble(lead: string, snippet: { text: string; kind: "spec" | "prose" }, fillers: string[][], cta: string, ar: boolean) {
  const leadEnd = lead.replace(/[.\s]+$/, "");
  const parts: string[] = [];
  let body = `${leadEnd}.`;
  const sep = snippet.kind === "spec" ? (ar ? "، " : " : ") : " ";
  if (snippet.text) {
    const budget = DESC_MAX - cta.length - 1 - leadEnd.length - sep.length - 1; // last 1 = final "."
    if (budget >= 25) {
      const cut = snippet.kind === "spec" ? cutAtItem(snippet.text, budget) : cutAtWord(snippet.text, budget, true);
      if (cut) {
        body = snippet.kind === "spec" ? `${leadEnd}${sep}${cut}` : `${leadEnd}.${sep}${cut}`;
        if (!/[.!?…]$/.test(body)) body += ".";
      }
    }
  }
  parts.push(body);
  // Each group holds alternatives (longest first); take the first one that still fits.
  for (const group of fillers) {
    if ([...parts, cta].join(" ").length >= DESC_MIN) break;
    const f = group.find((alt) => [...parts, alt, cta].join(" ").length <= DESC_MAX);
    if (f) parts.push(f);
  }
  const out = [...parts, cta].join(" ");
  return out.length <= DESC_MAX ? out : cutAtWord(out, DESC_MAX);
}

/**
 * Fallback product meta description: name + key spec/benefit + delivery and cash on delivery.
 * Arabic pages with no Arabic product text get an Arabic sentence instead of French specs.
 */
export function productSeoDescription(input: {
  name: string;
  brand?: string | null;
  description?: string | null;
  warranty?: string | null;
  category?: string | null;
  locale: SeoLocale;
  store: string;
}): string {
  const ar = input.locale === "ar";
  const brand = displayBrand(input.brand);
  const name = nameWithBrand(readableName(input.name, input.brand), brand);
  // Long names ("… 24000 BTU - Refroidissement et chauffage") keep only their main part,
  // so the snippet still has room.
  const lead = name.length > TITLE_MAX ? nameWithBrand(mainSegment(readableName(input.name, input.brand)), brand) : name;
  const warranty = collapse(plainText(input.warranty));
  const fillers: string[][] = [];
  let snippet = descriptionSnippet(input.description);

  if (ar && !ARABIC.test(snippet.text)) snippet = { text: "", kind: "prose" };
  if (ar) {
    if (warranty && ARABIC.test(warranty)) fillers.push([`الضمان: ${warranty}.`]);
    fillers.push(
      [`اكتشف المواصفات والسعر في المغرب على ${input.store}.`, `السعر في المغرب على ${input.store}.`],
      ["اطلبه الآن عبر الإنترنت.", "اطلبه الآن."],
    );
  } else {
    if (warranty) fillers.push([`Garantie : ${warranty}.`]);
    fillers.push([`Prix et caractéristiques sur ${input.store}.`, `Prix sur ${input.store}.`], ["Commandez en ligne."]);
  }
  return assemble(lead, snippet, fillers, CTA[input.locale], ar);
}

/**
 * Fallback category meta description from the category name and the brands it really contains.
 */
export function categorySeoDescription(input: {
  name: string;
  brands?: string[];
  locale: SeoLocale;
  store: string;
}): string {
  const ar = input.locale === "ar";
  const name = collapse(input.name);
  const lower = /^\p{Lu}\p{Ll}/u.test(name) ? name[0].toLowerCase() + name.slice(1) : name;
  const brands = (input.brands ?? []).map(displayBrand).filter(Boolean).slice(0, 4);
  const cta = CTA[input.locale];
  const build = (k: number) => {
    const b = brands.slice(0, k);
    if (ar) {
      const head = `تسوّق ${name} في المغرب على ${input.store}`;
      return b.length ? `${head}: قارن أسعار ${joinAr(b)}.` : `${head} وقارن الأسعار والمواصفات.`;
    }
    const head = `${name} au Maroc : comparez les prix`;
    return b.length ? `${head} des modèles ${joinFr(b)} sur ${input.store}.` : `${head} et les caractéristiques des ${lower} sur ${input.store}.`;
  };
  const fillers = ar
    ? [["اختر الموديل المناسب لك واطلبه عبر الإنترنت.", "اطلب عبر الإنترنت."]]
    : [["Choisissez votre modèle et commandez en ligne.", "Commandez en ligne."]];
  for (let k = brands.length; k >= 0; k--) {
    const body = build(k);
    if (body.length + 1 + cta.length <= DESC_MAX) return assemble(body, { text: "", kind: "prose" }, fillers, cta, ar);
  }
  return assemble(cutAtWord(build(0), DESC_MAX - cta.length - 2), { text: "", kind: "prose" }, [], cta, ar);
}
