/**
 * valign — center an icon on the cap height or the x-height, not the line box.
 *
 * Native path (Chrome 133+, Safari 18.2+, Firefox 154+):
 *   Mark the row with `data-valign="cap"` or `data-valign="ex"`. The injected
 *   rule trims the text with `text-box: trim-both cap|ex alphabetic`, and
 *   flexbox centers the icon on that shorter box.
 *
 * Fallback path (no support, or `{ forceFallback: true }`):
 *   Measure the font once per computed font + edge. The line-box center sits
 *   `(fontBoundingBoxAscent - fontBoundingBoxDescent) / 2` above the baseline.
 *   The cap midline is `measureText("H").actualBoundingBoxAscent / 2`, and the
 *   x-height midline uses `"x"`. The difference, in em, is written to
 *   `--valign-y` on the row. The icon applies `translate: 0 var(--valign-y)`.
 *   Half-leading is symmetric, so line-height is not part of the formula.
 *   Negative means the icon moves up. Cached per font string and edge.
 *
 * Override the nudge by setting `--valign-y` on the icon itself (it wins over
 * the inherited value). `data-valign-lock` on a row leaves the variable alone.
 *
 * The icon must be a direct child (`svg` or `[data-valign-icon]`). Bare text
 * is wrapped in a span. Call `observe` to catch rows added later.
 */

export type ValignEdge = "cap" | "ex";

export interface ValignOptions {
  /** Default edge. Applied to every row this call touches. */
  edge?: ValignEdge;
  /** Measure and translate even when text-box-trim is supported. */
  forceFallback?: boolean;
}

const STYLE_ID = "valign-css";
const RULES =
  "[data-valign]{display:flex;align-items:center}" +
  "[data-valign]>[data-valign-label]{text-box:trim-both cap alphabetic}" +
  "[data-valign=ex]>[data-valign-label]{text-box:trim-both ex alphabetic}" +
  "[data-valign]>[data-valign-icon]{translate:0 var(--valign-y,0);flex:none}" +
  "[data-valign-fallback]>[data-valign-label]{text-box:normal!important}";

const cache = new Map<string, number>();

export function supportsTextBoxTrim(): boolean {
  return typeof globalThis.CSS !== "undefined" && CSS.supports("text-box", "trim-both cap alphabetic");
}

export function clearMeasureCache(): void {
  cache.clear();
}

function inject(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = RULES;
  document.head.appendChild(style);
}

/** Em translation that moves the icon from the line-box center onto the midline. */
export function measureOffsetEm(font: string, edge: ValignEdge, fontSizePx: number): number {
  const key = `${font}\n${edge}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx || !(fontSizePx > 0)) return 0;
  ctx.font = font;
  const box = ctx.measureText(edge === "cap" ? "H" : "x");
  const ascent = box.fontBoundingBoxAscent;
  const descent = box.fontBoundingBoxDescent;
  const ink = box.actualBoundingBoxAscent;
  if (!(ascent > 0) || !(ink > 0)) return 0;
  const em = Math.round(((ascent - descent - ink) / 2 / fontSizePx) * 10000) / 10000;
  try {
    if (document.fonts.check(font)) cache.set(key, em);
  } catch {
    /* keep the value, skip the cache */
  }
  return em;
}

function fontOf(el: Element): { font: string; size: number } {
  const cs = getComputedStyle(el);
  return {
    font: `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`,
    size: Number.parseFloat(cs.fontSize),
  };
}

function iconOf(row: HTMLElement): Element | null {
  return row.querySelector(":scope > svg, :scope > [data-valign-icon]");
}

/** Direct text elements, wrapping bare text nodes. Skips icons and guide layers. */
function textKids(row: HTMLElement): HTMLElement[] {
  const labels: HTMLElement[] = [];
  for (const node of [...row.childNodes]) {
    if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
      const span = document.createElement("span");
      node.before(span);
      span.append(node);
      labels.push(span);
    } else if (
      node instanceof HTMLElement &&
      !node.matches("svg, [data-valign-icon], .guides") &&
      node.textContent?.trim()
    ) {
      labels.push(node);
    }
  }
  return labels;
}

function candidates(root: ParentNode): HTMLElement[] {
  const rows = new Set<HTMLElement>();
  root.querySelectorAll("svg, [data-valign-icon]").forEach((icon) => {
    const parent = icon.parentElement;
    if (parent) rows.add(parent);
  });
  if (root instanceof HTMLElement) rows.add(root);
  root.querySelectorAll("[data-valign]").forEach((el) => {
    if (el instanceof HTMLElement) rows.add(el);
  });
  return [...rows];
}

function applyRow(row: HTMLElement, options: ValignOptions): void {
  if (row.classList.contains("guides")) return;
  const display = getComputedStyle(row).display;
  const flex = display === "flex" || display === "inline-flex" || row.hasAttribute("data-valign");
  const icon = iconOf(row);
  const labels = flex && icon ? textKids(row) : [];
  const label = labels[0];
  if (!label || !icon) return;
  const edge: ValignEdge = options.edge ?? (row.getAttribute("data-valign") === "ex" ? "ex" : "cap");
  row.setAttribute("data-valign", edge);
  for (const el of labels) el.setAttribute("data-valign-label", "");
  icon.setAttribute("data-valign-icon", "");
  const native = supportsTextBoxTrim() && !options.forceFallback;
  if (native) {
    row.removeAttribute("data-valign-fallback");
    if (!row.hasAttribute("data-valign-lock")) row.style.removeProperty("--valign-y");
    return;
  }
  row.setAttribute("data-valign-fallback", "");
  if (row.hasAttribute("data-valign-lock")) return;
  const { font, size } = fontOf(label);
  row.style.setProperty("--valign-y", `${measureOffsetEm(font, edge, size)}em`);
}

/** Find icon + text rows under `root` and align their icons. */
export function valign(root: ParentNode = document, options: ValignOptions = {}): void {
  inject();
  for (const row of candidates(root)) applyRow(row, options);
}

/**
 * Align current rows, then watch `root` for added ones.
 * Returns a disconnect function. Options are read when the observer fires.
 */
export function observe(root: ParentNode = document, options: ValignOptions = {}): () => void {
  valign(root, options);
  let queued = false;
  const observer = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      observer.disconnect();
      valign(root, options);
      observer.observe(root, { childList: true, subtree: true });
    });
  });
  observer.observe(root, { childList: true, subtree: true });
  return () => observer.disconnect();
}
