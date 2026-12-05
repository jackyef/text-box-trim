import "./style.css";
import {
  Bell,
  Check,
  Clock,
  Download,
  Folder,
  RefreshCw,
  Settings,
  createElement,
} from "lucide";
import { bindRow, type RowBinding, type RowMetrics } from "./overlay.ts";
import {
  clearMeasureCache,
  observe,
  supportsTextBoxTrim,
  valign,
  type ValignEdge,
  type ValignOptions,
} from "./valign.ts";

const ICONS = {
  check: Check,
  bell: Bell,
  settings: Settings,
  sync: RefreshCw,
  folder: Folder,
  download: Download,
  clock: Clock,
};

interface SpecimenFont {
  id: string;
  label: string;
  family: string;
  weight: number;
  note: string;
}

const FONTS: SpecimenFont[] = [
  {
    id: "josefin",
    label: "Josefin Sans",
    family: '"Josefin Sans", sans-serif',
    weight: 500,
    note: "Josefin Sans parks a deep descender under the baseline, so the capitals sit high in the em square. A centered icon looks low next to OK.",
  },
  {
    id: "playfair",
    label: "Playfair Display",
    family: '"Playfair Display", serif',
    weight: 500,
    note: "Playfair Display leaves more room above the cap height than below the baseline. A centered icon looks high, and lowercase sits even lower.",
  },
  {
    id: "inter",
    label: "Inter",
    family: "Inter, sans-serif",
    weight: 500,
    note: "Inter’s cap height is almost centered in the em square, so OK looks fine. The x-height is not — lowercase sits low, and the icon looks high next to sync.",
  },
  {
    id: "courier",
    label: "Courier Prime",
    family: '"Courier Prime", monospace',
    weight: 400,
    note: "Courier Prime is a typewriter face: deep descenders, capitals sitting high. The x-height, unusually, lands near the middle of the box.",
  },
];

const CIRCLE = `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75"><circle cx="12" cy="12" r="8"></circle><circle cx="12" cy="12" r="1.35" fill="currentColor" stroke="none"></circle></svg>`;

function fontById(id: string): SpecimenFont {
  return FONTS.find((font) => font.id === id) ?? FONTS[0];
}

function mountIcons(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>("[data-icon]").forEach((slot) => {
    const name = slot.dataset.icon ?? "";
    const node = name in ICONS ? ICONS[name as keyof typeof ICONS] : undefined;
    if (!node) return;
    const svg = createElement(node, {
      width: "1em",
      height: "1em",
      "stroke-width": "1.75",
      "aria-hidden": "true",
    });
    svg.setAttribute("class", "icon");
    slot.replaceWith(svg);
  });
}

function rowMarkup(kind: "cap" | "ex" | "settings" | "button" | "list" | "nav"): string {
  if (kind === "cap") {
    return `<div class="row row-specimen" data-bracket="cap">${CIRCLE}<span class="label">OK<span class="probe" aria-hidden="true"></span></span></div>`;
  }
  if (kind === "ex") {
    return `<div class="row row-specimen" data-bracket="ex"><span data-icon="sync"></span><span class="label">sync<span class="probe" aria-hidden="true"></span></span></div>`;
  }
  if (kind === "settings") {
    return `<div class="row row-nav"><span data-icon="settings"></span><span class="label">Settings<span class="probe" aria-hidden="true"></span></span></div>`;
  }
  if (kind === "button") {
    return `<div class="example"><p class="example-kicker">Button</p><div class="row row-btn"><span data-icon="check"></span><span class="label">Save<span class="probe" aria-hidden="true"></span></span></div></div>`;
  }
  if (kind === "list") {
    return `<div class="example"><p class="example-kicker">List item</p><div class="row row-list"><span data-icon="bell"></span><span class="label">Notifications<span class="probe" aria-hidden="true"></span></span><span class="meta">3</span></div></div>`;
  }
  return `<div class="example"><p class="example-kicker">Nav item</p><div class="row row-nav" id="nudge-row"><span data-icon="settings" id="nudge-slot"></span><span class="label">Settings<span class="probe" aria-hidden="true"></span></span></div></div>`;
}

function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function hiCss(src: string): string {
  return src
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      if (trimmed.startsWith("/*")) return `<span class="tok-cmt">${esc(line)}</span>`;
      const match = /^(\s*)([a-zA-Z-]+)(\s*:\s*)([^;]*)(;?)\s*$/.exec(line);
      if (!match) return esc(line);
      return `${esc(match[1])}<span class="tok-prop">${esc(match[2])}</span>${esc(match[3])}<span class="tok-val">${esc(match[4])}</span>${esc(match[5])}`;
    })
    .join("\n");
}

function hiTs(src: string): string {
  return esc(src).replace(
    /(\/\/.*$|&quot;.*?&quot;|&#39;.*?&#39;|\b(?:import|from|const|export|function|return|type|true|false)\b)/gm,
    (token) => {
      if (token.startsWith("//")) return `<span class="tok-cmt">${token}</span>`;
      if (token.startsWith("&")) return `<span class="tok-val">${token}</span>`;
      return `<span class="tok-kw">${token}</span>`;
    },
  );
}

function hiHtml(src: string): string {
  return esc(src)
    .replace(/(&lt;\/?)([\w-]+)/g, '$1<span class="tok-kw">$2</span>')
    .replace(
      /([\w:-]+)(=)(&quot;.*?&quot;)/g,
      '<span class="tok-prop">$1</span>$2<span class="tok-val">$3</span>',
    );
}

async function copyText(text: string, button: HTMLButtonElement): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    document.body.append(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
  const previous = button.textContent;
  button.textContent = "Copied";
  window.setTimeout(() => {
    button.textContent = previous;
  }, 1200);
}

function mountCode(
  host: HTMLElement,
  files: { name: string; code: string; lang: "css" | "ts" | "html" }[],
): void {
  host.replaceChildren();
  for (const file of files) {
    const figure = document.createElement("figure");
    figure.className = "code";
    const header = document.createElement("header");
    const name = document.createElement("span");
    name.textContent = file.name;
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Copy";
    button.addEventListener("click", () => {
      void copyText(file.code, button);
    });
    header.append(name, button);
    const pre = document.createElement("pre");
    const html =
      file.lang === "css" ? hiCss(file.code) : file.lang === "ts" ? hiTs(file.code) : hiHtml(file.code);
    pre.innerHTML = html;
    figure.append(header, pre);
    host.append(figure);
  }
}

function describe(delta: number, target: string): string {
  if (Math.abs(delta) < 0.45) return `meets the ${target}`;
  const direction = delta > 0 ? "below" : "above";
  return `${Math.abs(delta).toFixed(1)}px ${direction} the ${target}`;
}

function cell(delta: number): string {
  const hit = Math.abs(delta) < 0.45;
  const text = hit ? "aligned" : `${Math.abs(delta).toFixed(1)}px ${delta > 0 ? "low" : "high"}`;
  return `<td class="${hit ? "is-hit" : ""}">${text}</td>`;
}

function signed(delta: number): string {
  if (Math.abs(delta) < 0.45) return "aligned";
  return `${Math.abs(delta).toFixed(1)}px ${delta > 0 ? "low" : "high"}`;
}

function bindGroup(
  group: HTMLElement,
  attribute: string,
  onChange: (value: string) => void,
): void {
  group.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest("button");
    if (!(button instanceof HTMLButtonElement) || !group.contains(button)) return;
    const value = button.getAttribute(attribute);
    if (!value) return;
    group.querySelectorAll("button").forEach((item) => {
      item.setAttribute("aria-pressed", String(item === button));
    });
    onChange(value);
  });
}

function applyType(el: HTMLElement, font: SpecimenFont, size: number, lineHeight: string): void {
  el.style.setProperty("--family", font.family);
  el.style.setProperty("--weight", String(font.weight));
  el.style.setProperty("--size", `${size}px`);
  el.style.setProperty("--lh", lineHeight);
  el.style.fontFamily = font.family;
  el.style.fontWeight = String(font.weight);
  el.style.fontSize = `${size}px`;
  el.style.lineHeight = lineHeight;
}

const problemStack = document.querySelector<HTMLElement>("#problem-stack")!;
const problemDelta = document.querySelector<HTMLElement>("#problem-delta")!;
const fontNote = document.querySelector<HTMLElement>("#font-note")!;
const metricStrip = document.querySelector<HTMLElement>("#metric-strip")!;
const samplesRoot = document.querySelector<HTMLElement>("#metric-samples")!;
const sizeProblem = document.querySelector<HTMLInputElement>("#size-problem")!;
const sizeProblemOut = document.querySelector<HTMLOutputElement>("#size-problem-out")!;
const guidesProblem = document.querySelector<HTMLButtonElement>("#guides-problem")!;
const magnifyProblem = document.querySelector<HTMLButtonElement>("#magnify-problem")!;

const fixType = document.querySelector<HTMLElement>("#fix-type")!;
const compare = document.querySelector<HTMLElement>("#compare")!;
const beforeStack = document.querySelector<HTMLElement>("#before-stack")!;
const afterStack = document.querySelector<HTMLElement>("#after-stack")!;
const afterCaption = document.querySelector<HTMLElement>("#after-caption")!;
const fixScore = document.querySelector<HTMLElement>("#fix-score")!;
const fixSnippet = document.querySelector<HTMLElement>("#fix-snippet")!;
const sizeFix = document.querySelector<HTMLInputElement>("#size-fix")!;
const sizeFixOut = document.querySelector<HTMLOutputElement>("#size-fix-out")!;
const guidesFix = document.querySelector<HTMLButtonElement>("#guides-fix")!;
const support = document.querySelector<HTMLElement>("#support")!;

const helperDemo = document.querySelector<HTMLElement>("#helper-demo")!;
const helperReadout = document.querySelector<HTMLElement>("#helper-readout")!;
const helperStatus = document.querySelector<HTMLElement>("#helper-status")!;
const helperOn = document.querySelector<HTMLButtonElement>("#helper-on")!;
const helperFallback = document.querySelector<HTMLButtonElement>("#helper-fallback")!;
const guidesHelper = document.querySelector<HTMLButtonElement>("#guides-helper")!;
const sizeHelper = document.querySelector<HTMLInputElement>("#size-helper")!;
const sizeHelperOut = document.querySelector<HTMLOutputElement>("#size-helper-out")!;
const helperSnippet = document.querySelector<HTMLElement>("#helper-snippet")!;
const nudge = document.querySelector<HTMLInputElement>("#nudge")!;
const nudgeOut = document.querySelector<HTMLOutputElement>("#nudge-out")!;
const nudgeReset = document.querySelector<HTMLButtonElement>("#nudge-reset")!;
const helperAdd = document.querySelector<HTMLButtonElement>("#helper-add")!;

let problemFont = fontById("josefin");
let problemLh = "1";
let problemGuides = true;
let fixFont = fontById("josefin");
let fixEdge: ValignEdge = "cap";
let fixGuides = true;
let helperFont = fontById("josefin");
let helperEdge: ValignEdge = "cap";
let helperEnabled = true;
let helperForce = false;
let helperGuides = true;

const narrow = window.matchMedia("(max-width: 800px)").matches;
if (narrow) {
  sizeProblem.value = "34";
  sizeFix.value = "32";
  sizeHelper.value = "28";
  sizeProblemOut.textContent = "34px";
  sizeFixOut.textContent = "32px";
  sizeHelperOut.textContent = "28px";
}

mountIcons(document);

const problemRows = [...problemStack.querySelectorAll<HTMLElement>(".row")].map((row) => bindRow(row));

function fillColumn(stack: HTMLElement): RowBinding[] {
  stack.innerHTML = [rowMarkup("cap"), rowMarkup("ex"), rowMarkup("settings")].join("");
  mountIcons(stack);
  return [...stack.querySelectorAll<HTMLElement>(".row")].map((row) => bindRow(row));
}

const beforeRows = fillColumn(beforeStack);
const afterRows = fillColumn(afterStack);

helperDemo.innerHTML = [rowMarkup("button"), rowMarkup("list"), rowMarkup("nav")].join("");
mountIcons(helperDemo);
const nudgeSlot = helperDemo.querySelector<SVGElement>("#nudge-slot");
nudgeSlot?.removeAttribute("id");
const helperRows: RowBinding[] = [...helperDemo.querySelectorAll<HTMLElement>(".row")].map((row) =>
  bindRow(row),
);

const sampleRows: { font: SpecimenFont; binding: RowBinding }[] = FONTS.map((font) => {
  const row = document.createElement("div");
  row.className = "row";
  row.style.width = "max-content";
  row.innerHTML = `${CIRCLE}<span class="label">OK<span class="probe" aria-hidden="true"></span></span>`;
  samplesRoot.append(row);
  const binding = bindRow(row);
  binding.setVisible(false);
  return { font, binding };
});

function paint(bindings: RowBinding[], visible: boolean): (RowMetrics | null)[] {
  return bindings.map((binding) => {
    binding.setVisible(visible);
    return binding.measure();
  });
}

function renderStrip(activeId: string, size: number, lineHeight: string): void {
  metricStrip.replaceChildren();
  sampleRows.forEach((sample, index) => {
    const row = samplesRoot.children[index];
    if (row instanceof HTMLElement) {
      row.style.width = "max-content";
      applyType(row, sample.font, size, lineHeight);
    }
  });
  const metrics = sampleRows.map((sample) => sample.binding.measure());
  sampleRows.forEach((sample, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.font = sample.font.id;
    button.setAttribute("aria-pressed", String(sample.font.id === activeId));
    const metric = metrics[index];
    const cap = metric ? signed(metric.deltaCap) : "–";
    const ex = metric ? signed(metric.deltaEx) : "–";
    button.innerHTML = `<strong>${sample.font.label}</strong><span class="nums">cap ${cap}<br>x ${ex}</span>`;
    metricStrip.append(button);
  });
}

function renderProblem(): void {
  const size = Number(sizeProblem.value);
  sizeProblemOut.textContent = `${size}px`;
  applyType(problemStack, problemFont, size, problemLh);
  const metrics = paint(problemRows, problemGuides);
  const ok = metrics[0];
  const sync = metrics[1];
  fontNote.textContent = problemFont.note;
  if (ok && sync) {
    problemDelta.innerHTML = `At ${size}px, the icon on OK ${describe(ok.deltaCap, "cap midline")}, and the icon on sync ${describe(sync.deltaEx, "x-height midline")}.`;
  }
  renderStrip(problemFont.id, size, problemLh);
  loupe.sync();
}

function cssSample(edge: ValignEdge): string {
  const value = edge === "cap" ? "cap alphabetic" : "ex alphabetic";
  return `.label {\n  text-box: trim-both ${value};\n}\n\n/* the same thing, longhand */\n.label {\n  text-box-trim: trim-both;\n  text-box-edge: ${value};\n}`;
}

function renderFix(): void {
  const size = Number(sizeFix.value);
  sizeFixOut.textContent = `${size}px`;
  applyType(fixType, fixFont, size, "1");
  compare.dataset.edge = fixEdge;
  const value = fixEdge === "cap" ? "cap alphabetic" : "ex alphabetic";
  afterCaption.textContent = `text-box: trim-both ${value}`;
  const before = paint(beforeRows, fixGuides);
  const after = paint(afterRows, fixGuides);
  const okBefore = before[0];
  const syncBefore = before[1];
  const okAfter = after[0];
  const syncAfter = after[1];
  if (okBefore && syncBefore && okAfter && syncAfter) {
    fixScore.innerHTML = `<thead><tr><th></th><th>OK vs cap</th><th>sync vs x-height</th></tr></thead><tbody>
      <tr><th>Before</th>${cell(okBefore.deltaCap)}${cell(syncBefore.deltaEx)}</tr>
      <tr><th>After</th>${cell(okAfter.deltaCap)}${cell(syncAfter.deltaEx)}</tr>
    </tbody>`;
  }
  mountCode(fixSnippet, [{ name: "label.css", code: cssSample(fixEdge), lang: "css" }]);
}

const helperOptions: ValignOptions = { edge: "cap", forceFallback: false };
let stopObserve: (() => void) | null = null;

function syncHelper(): void {
  helperOptions.edge = helperEdge;
  helperOptions.forceFallback = helperForce;
  if (!helperEnabled) {
    stopObserve?.();
    stopObserve = null;
    helperDemo.querySelectorAll<HTMLElement>("[data-valign]").forEach((row) => {
      row.removeAttribute("data-valign");
      row.removeAttribute("data-valign-fallback");
      if (!row.hasAttribute("data-valign-lock")) row.style.removeProperty("--valign-y");
    });
    return;
  }
  if (!stopObserve) stopObserve = observe(helperDemo, helperOptions);
  else valign(helperDemo, helperOptions);
}

function renderHelper(): void {
  const size = Number(sizeHelper.value);
  sizeHelperOut.textContent = `${size}px`;
  applyType(helperDemo, helperFont, size, "1");
  syncHelper();
  const metrics = paint(helperRows, helperGuides);
  const ok = metrics[0];
  const target = helperEdge === "cap" ? "cap midline" : "x-height midline";
  const delta = ok ? (helperEdge === "cap" ? ok.deltaCap : ok.deltaEx) : null;
  const supported = supportsTextBoxTrim();
  const native = supported && helperEnabled && !helperForce;
  const y = helperDemo.querySelector<HTMLElement>("[data-valign]")?.style.getPropertyValue("--valign-y");
  const path = !helperEnabled ? "Helper off" : native ? "Native text-box" : "Canvas fallback";
  const detail =
    delta === null
      ? ""
      : ` Save’s icon ${describe(delta, target)}.`;
  const variable = !helperEnabled
    ? ""
    : native
      ? " --valign-y is unset."
      : ` --valign-y: ${y || "0em"}.`;
  helperReadout.textContent = `${path}.${detail}${variable}`;
  nudge.disabled = !helperEnabled;
}

function renderSupport(): void {
  const ok = supportsTextBoxTrim();
  support.dataset.ok = String(ok);
  support.innerHTML = ok
    ? "<strong>text-box-trim is supported here.</strong> The after column is the real property, not a polyfill. Force fallback in the next section to see the canvas path."
    : "<strong>This browser does not support text-box-trim.</strong> Baseline since August 2026 is Chrome 133+, Safari 18.2+, and Firefox 154+. The after column cannot move. The helper below falls back to a measured translate.";
  if (!ok) {
    helperForce = true;
    helperFallback.setAttribute("aria-pressed", "true");
    helperFallback.disabled = true;
  }
}

const EXTRA = [
  { icon: "folder", label: "Archive" },
  { icon: "download", label: "Downloads" },
  { icon: "clock", label: "History" },
];
let extraIndex = 0;

function renderAll(): void {
  renderProblem();
  renderFix();
  renderHelper();
}

let frame = 0;
function schedule(): void {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(renderAll);
}

bindGroup(document.querySelector("#font-problem")!, "data-font", (id) => {
  problemFont = fontById(id);
  schedule();
});
bindGroup(document.querySelector("#lh-problem")!, "data-lh", (value) => {
  problemLh = value;
  schedule();
});
bindGroup(document.querySelector("#font-fix")!, "data-font", (id) => {
  fixFont = fontById(id);
  schedule();
});
bindGroup(document.querySelector("#edge-fix")!, "data-edge", (value) => {
  fixEdge = value === "ex" ? "ex" : "cap";
  schedule();
});
bindGroup(document.querySelector("#font-helper")!, "data-font", (id) => {
  helperFont = fontById(id);
  schedule();
});
bindGroup(document.querySelector("#helper-edge")!, "data-edge", (value) => {
  helperEdge = value === "ex" ? "ex" : "cap";
  schedule();
});

sizeProblem.addEventListener("input", () => schedule());
sizeFix.addEventListener("input", () => schedule());
sizeHelper.addEventListener("input", () => schedule());

function toggle(button: HTMLButtonElement, apply: (on: boolean) => void): void {
  button.addEventListener("click", () => {
    const on = button.getAttribute("aria-pressed") !== "true";
    button.setAttribute("aria-pressed", String(on));
    apply(on);
    schedule();
  });
}

toggle(guidesProblem, (on) => {
  problemGuides = on;
});
toggle(guidesFix, (on) => {
  fixGuides = on;
});
toggle(guidesHelper, (on) => {
  helperGuides = on;
});
toggle(helperOn, (on) => {
  helperEnabled = on;
  helperStatus.textContent = on ? "Helper is tagging rows under this card." : "Helper off. Flex is centering on the line box again.";
});
toggle(helperFallback, (on) => {
  helperForce = on;
  clearMeasureCache();
});

metricStrip.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest("button");
  if (!(button instanceof HTMLButtonElement)) return;
  const id = button.dataset.font;
  if (!id) return;
  problemFont = fontById(id);
  document.querySelectorAll<HTMLButtonElement>("#font-problem button").forEach((item) => {
    item.setAttribute("aria-pressed", String(item.dataset.font === id));
  });
  schedule();
});

nudge.addEventListener("input", () => {
  const icon = helperDemo.querySelector<SVGElement>("#nudge-row .icon");
  icon?.style.setProperty("--valign-y", `${nudge.value}em`);
  nudgeOut.textContent = `${Number(nudge.value).toFixed(3)}em`;
  schedule();
});

nudgeReset.addEventListener("click", () => {
  helperDemo.querySelector<SVGElement>("#nudge-row .icon")?.style.removeProperty("--valign-y");
  nudge.value = "0";
  nudgeOut.textContent = "auto";
  schedule();
});

helperAdd.addEventListener("click", () => {
  const preset = EXTRA[extraIndex % EXTRA.length];
  extraIndex += 1;
  const row = document.createElement("div");
  row.className = "example";
  row.innerHTML = `<p class="example-kicker">Added</p><div class="row row-list"><span data-icon="${preset.icon}"></span><span class="label">${preset.label}<span class="probe" aria-hidden="true"></span></span></div>`;
  mountIcons(row);
  helperDemo.append(row);
  const live = row.querySelector<HTMLElement>(".row");
  if (live) helperRows.push(bindRow(live));
  helperStatus.textContent = helperEnabled
    ? `Added ${preset.label}. The observer tagged it.`
    : `Added ${preset.label}. Turn the helper on and it will be tagged.`;
  schedule();
});

document.querySelector<HTMLButtonElement>("#theme-toggle")?.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  localStorage.setItem("icons-aligned-theme", next);
  document.querySelector("#theme-color")?.setAttribute("content", next === "dark" ? "#131210" : "#f3efe6");
});

const USAGE_HTML = `<button data-valign>
  <svg data-valign-icon><!-- icon --></svg>
  <span>Save</span>
</button>`;

const USAGE_CSS = `/* wins over the helper's nudge, on this icon only */
.settings [data-valign-icon] {
  --valign-y: -0.04em;
}`;

const USAGE_TS = `import { observe, valign } from "./valign";

valign(document, { edge: "cap" });

const stop = observe(nav, { edge: "cap" });

// preview the canvas path, or support older browsers
valign(document, { edge: "cap", forceFallback: true });`;

mountCode(helperSnippet, [
  { name: "markup.html", code: USAGE_HTML, lang: "html" },
  { name: "override.css", code: USAGE_CSS, lang: "css" },
  { name: "usage.ts", code: USAGE_TS, lang: "ts" },
]);

function bindLoupe(wrap: HTMLElement, stack: HTMLElement, button: HTMLButtonElement): { sync: () => void } {
  const loupe = document.createElement("div");
  loupe.className = "loupe";
  loupe.hidden = true;
  loupe.setAttribute("aria-hidden", "true");
  const inner = document.createElement("div");
  inner.className = "loupe-inner";
  const badge = document.createElement("div");
  badge.className = "loupe-badge";
  badge.textContent = "2.6×";
  loupe.append(inner, badge);
  wrap.append(loupe);

  const scale = 2.6;
  const size = 188;
  let on = false;

  function sync(): void {
    if (!on) return;
    const clone = stack.cloneNode(true) as HTMLElement;
    clone.querySelectorAll("[id]").forEach((node) => node.removeAttribute("id"));
    clone.style.width = `${stack.getBoundingClientRect().width}px`;
    inner.replaceChildren(clone);
  }

  button.addEventListener("click", () => {
    on = !on;
    button.setAttribute("aria-pressed", String(on));
    if (!on) loupe.hidden = true;
    else sync();
  });

  wrap.addEventListener("pointermove", (event) => {
    if (!on || event.pointerType !== "mouse") return;
    const stackRect = stack.getBoundingClientRect();
    const x = event.clientX - stackRect.left;
    const y = event.clientY - stackRect.top;
    if (x < 0 || y < 0 || x > stackRect.width || y > stackRect.height) {
      loupe.hidden = true;
      return;
    }
    const wrapRect = wrap.getBoundingClientRect();
    loupe.hidden = false;
    loupe.style.left = `${event.clientX - wrapRect.left - size / 2}px`;
    loupe.style.top = `${event.clientY - wrapRect.top - size / 2}px`;
    inner.style.transform = `translate(${size / 2 - x * scale}px, ${size / 2 - y * scale}px) scale(${scale})`;
  });

  wrap.addEventListener("pointerleave", () => {
    loupe.hidden = true;
  });

  return { sync };
}

const loupe = bindLoupe(document.querySelector("#problem-wrap")!, problemStack, magnifyProblem);

renderSupport();

function boot(): void {
  clearMeasureCache();
  schedule();
}

if (document.fonts) {
  void document.fonts.ready.then(boot);
  document.fonts.addEventListener("loadingdone", boot);
} else {
  boot();
}

window.addEventListener("resize", () => schedule());
