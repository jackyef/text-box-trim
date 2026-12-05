/**
 * Debug guides for a flex icon + label row.
 *
 * The line box is the label's border box (what align-items: center uses).
 * Cap height and x-height come from the CSS cap and ex units, so they match
 * text-box-edge. The baseline is a zero-size inline-block aligned to it.
 * The icon center is the bounding-box center, transforms included.
 */

export interface RowMetrics {
  deltaCap: number;
  deltaEx: number;
}

export interface RowBinding {
  measure: () => RowMetrics | null;
  setVisible: (on: boolean) => void;
}

function ensureProbe(label: HTMLElement): HTMLElement {
  const found = label.querySelector(":scope > .probe");
  if (found instanceof HTMLElement) return found;
  const probe = document.createElement("span");
  probe.className = "probe";
  probe.setAttribute("aria-hidden", "true");
  label.append(probe);
  return probe;
}

function unitHeight(el: HTMLElement, unit: string): number {
  const probe = document.createElement("span");
  probe.setAttribute("aria-hidden", "true");
  probe.style.cssText = `position:absolute;left:0;top:0;width:0;height:${unit};pointer-events:none`;
  el.append(probe);
  const height = probe.getBoundingClientRect().height;
  probe.remove();
  return height;
}

function localY(row: HTMLElement, viewportY: number): number {
  const rect = row.getBoundingClientRect();
  const border = Number.parseFloat(getComputedStyle(row).borderTopWidth) || 0;
  return viewportY - rect.top - border;
}

export function bindRow(row: HTMLElement): RowBinding {
  const guides = document.createElement("div");
  guides.className = "guides";
  guides.setAttribute("aria-hidden", "true");
  guides.innerHTML = `
    <div class="g g-box"></div>
    <div class="g g-line g-cap"></div>
    <div class="g g-line g-base"></div>
    <div class="g g-line g-mid"></div>
    <div class="g g-line g-x"></div>
    <div class="g g-line g-icon"></div>
    <div class="g g-bracket"><span></span></div>
  `;
  row.append(guides);

  const box = guides.querySelector(".g-box") as HTMLElement;
  const cap = guides.querySelector(".g-cap") as HTMLElement;
  const base = guides.querySelector(".g-base") as HTMLElement;
  const mid = guides.querySelector(".g-mid") as HTMLElement;
  const ex = guides.querySelector(".g-x") as HTMLElement;
  const iconLine = guides.querySelector(".g-icon") as HTMLElement;
  const bracket = guides.querySelector(".g-bracket") as HTMLElement;
  const bracketLabel = bracket.querySelector("span") as HTMLElement;
  let visible = true;

  const place = (el: HTMLElement, y: number) => {
    el.style.top = `${y.toFixed(2)}px`;
  };

  function measure(): RowMetrics | null {
    const label = row.querySelector(":scope > .label");
    const icon = row.querySelector(":scope > .icon, :scope > svg, :scope > [data-valign-icon]");
    if (!(label instanceof HTMLElement) || !(icon instanceof Element)) {
      guides.hidden = true;
      return null;
    }
    const probe = ensureProbe(label);
    const labelRect = label.getBoundingClientRect();
    const iconRect = icon.getBoundingClientRect();
    const baseline = probe.getBoundingClientRect().top;
    const capPx = unitHeight(label, "1cap");
    const exPx = unitHeight(label, "1ex");
    if (!(capPx > 0) || !(labelRect.height > 0) || !(iconRect.height > 0)) {
      guides.hidden = true;
      return null;
    }

    const capTop = localY(row, baseline - capPx);
    const baseY = localY(row, baseline);
    const capMid = localY(row, baseline - capPx / 2);
    const exTop = localY(row, baseline - exPx);
    const exMid = (exTop + baseY) / 2;
    const iconMid = localY(row, iconRect.top + iconRect.height / 2);
    const deltaCap = iconMid - capMid;
    const deltaEx = iconMid - exMid;

    guides.hidden = !visible;
    if (visible) {
      const top = localY(row, labelRect.top);
      box.style.top = `${top.toFixed(2)}px`;
      box.style.height = `${labelRect.height.toFixed(2)}px`;
      place(cap, capTop);
      place(base, baseY);
      place(mid, capMid);
      place(ex, exMid);
      place(iconLine, iconMid);

      const mode = row.dataset.bracket === "ex" ? "ex" : "cap";
      const delta = mode === "ex" ? deltaEx : deltaCap;
      const showBracket = row.hasAttribute("data-bracket") && Math.abs(delta) >= 0.6;
      bracket.hidden = !showBracket;
      if (showBracket) {
        const y0 = Math.min(mode === "ex" ? exMid : capMid, iconMid);
        bracket.style.top = `${y0.toFixed(2)}px`;
        bracket.style.height = `${Math.abs(delta).toFixed(2)}px`;
        const dir = delta > 0 ? "low" : "high";
        bracketLabel.textContent = `${Math.abs(delta).toFixed(1)}px ${dir}`;
      }
    }

    return { deltaCap, deltaEx };
  }

  return {
    measure,
    setVisible(on: boolean) {
      visible = on;
      guides.hidden = !on;
    },
  };
}
