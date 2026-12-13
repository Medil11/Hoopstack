import * as d3 from "npm:d3";
import {html} from "npm:htl";

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Number that counts to its new value
export function tween(el, value, format) {
  const from = el.__value ?? value;
  el.__value = value;
  d3.select(el).transition().duration(reduceMotion ? 0 : 650).ease(d3.easeCubicOut)
    .tween("text", () => {
      const i = d3.interpolateNumber(from, value);
      return (t) => (el.textContent = format(i(t)));
    });
}

// A stat tile that stays on the page: numbers count to each new value, text swaps in place
export function tile(label) {
  const value = html`<span class="big">—</span>`, note = html`<span class="sub"></span>`;
  const head = html`<h3>${label}</h3>`;
  const node = html`<div class="card tile">${head}${value}${note}</div>`;
  return {
    node,
    set(v, {format, note: n = "", label: l} = {}) {
      if (l !== undefined) head.textContent = l;
      if (format && Number.isFinite(v)) tween(value, v, format);
      else (value.textContent = v ?? "—"), (value.__value = undefined), (value.title = v ?? "");
      note.textContent = n;
    }
  };
}

// +3.2 / −1.5, with a real minus sign
export const signed = (v, digits = 1) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(digits);
export const record = (w, l) => `${w}–${l}`;
// .615, the way standings print a win percentage
export const winPct = (p) => p.toFixed(3).replace(/^0/, "");
