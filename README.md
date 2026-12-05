# Centered on the box, not the letters

Live demo: [https://jackyef.github.io/text-box-trim/](https://jackyef.github.io/text-box-trim/)

An interactive essay for front-end and design engineers. `align-items: center` centers an icon on the font’s line box. The letters occupy a shorter region of that box, and the two midpoints are not the same line. [`text-box-trim`](https://developer.mozilla.org/en-US/docs/Web/CSS/text-box) makes the box tell the truth.

The page has three parts:

1. **The problem.** Icon and label rows — a specimen, a button, a list item, a nav item — set in four faces with different metrics: Josefin Sans, Playfair Display, Inter, and Courier Prime. A debug overlay draws the line box, the cap height, the baseline, the cap midline, the x-height midline, and the icon’s center. A size slider and a magnifier make the offset obvious. Switching `line-height` from 1 to 1.5 grows the box without moving the center.
2. **The fix.** The same rows, before and after `text-box: trim-both cap alphabetic`. Toggle `cap alphabetic` (labels like OK) and `ex alphabetic` (lowercase with descenders, like sync). Unsupported browsers get a notice.
3. **The helper.** A tiny module, [`src/valign.ts`](src/valign.ts), that applies the trim where it exists and measures a fallback where it does not. Toggle the helper, force the fallback, override `--valign-y` on one icon, and add a row to watch the `MutationObserver`.

## Run

```bash
npm install
npm run dev
```

The dev server listens on [http://127.0.0.1:4317/text-box-trim/](http://127.0.0.1:4317/text-box-trim/). Vite’s `base` is `/text-box-trim/`, the same prefix GitHub Pages uses for this repository. Fonts come from Google Fonts (absolute URLs). The favicon and built JS/CSS are prefixed with that base.

```bash
npm run build
npm run preview
```

Fonts are loaded from Google Fonts. The page needs a network connection for those files; everything else is local.

## GitHub Pages

Pushes to `main` run [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml). The workflow builds with `npm ci` and `npm run build`, then publishes `dist/` with `actions/configure-pages`, `actions/upload-pages-artifact`, and `actions/deploy-pages`.

The live site is [https://jackyef.github.io/text-box-trim/](https://jackyef.github.io/text-box-trim/). Pages has to use **GitHub Actions** as its source (Settings → Pages → Build and deployment → Source).

## Browser support

`text-box`, `text-box-trim`, and `text-box-edge` are Baseline since August 2026: Chrome 133+, Safari 18.2+, Firefox 154+. The page detects support with:

```css
@supports (text-box: trim-both cap alphabetic) { /* … */ }
```

## The helper

`src/valign.ts` is framework-agnostic. Calling `valign()` injects the CSS. Minified and gzipped it is about 1.3KB.

```ts
import { observe, valign } from "./valign";

valign(document, { edge: "cap" });

const stop = observe(nav, { edge: "cap" });

// canvas path, for older browsers or to preview it
valign(document, { edge: "cap", forceFallback: true });
```

```html
<button data-valign>
  <svg data-valign-icon><!-- icon --></svg>
  <span>Save</span>
</button>
```

The icon has to be a direct child. Bare text is wrapped in a span. Every direct text element is marked `data-valign-label` and trimmed.

Where `text-box-trim` exists, the helper only sets attributes. `cap` trims with `text-box: trim-both cap alphabetic`. `ex` uses `ex alphabetic`. Flexbox then centers the icon on that box.

Otherwise — or when `forceFallback` is set — it measures the font on a canvas:

- line-box center, up from the baseline: `(fontBoundingBoxAscent - fontBoundingBoxDescent) / 2`
- cap midline: `measureText("H").actualBoundingBoxAscent / 2`
- x-height midline: the same measurement of `"x"`

The difference is written to `--valign-y` in em and cached per computed font and edge. The icon uses `translate: 0 var(--valign-y)`, which is compositor-only and does not change layout. Half-leading is symmetric, so `line-height` is not part of the formula. A negative value moves the icon up.

The ink of H can sit a fraction of a pixel off the font’s cap-height metric (the `cap` unit, which is what `text-box-edge` uses).

Set `--valign-y` on an individual icon to override the nudge. `data-valign-lock` on a row tells the helper to leave the variable alone.

```css
.settings [data-valign-icon] {
  --valign-y: -0.04em;
}
```

## What this does not do

The center of a viewBox is not always the optical center of the drawing. A play triangle’s weight sits left of its box. `text-box-trim` fixes the font. It does not fix the asset.
