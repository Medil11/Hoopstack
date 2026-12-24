import {html} from "npm:htl";

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const EASE = "cubic-bezier(0.2, 0.7, 0.2, 1)";

// a quick fade and rise when content is swapped in place
export const settle = (el) =>
  reduceMotion || el.animate([{opacity: 0, transform: "translateY(4px)"}, {opacity: 1, transform: "none"}], {duration: 400, easing: EASE});

// The light sky panel at the top of every page: a kicker, a big title, a lede, a word (the season) set huge
// along the bottom edge, and up to three cards on the right. It stays on the page; set() swaps content in place.
// cards: [{src, round, label, name, value, sub}]: round for a player's face, square for a team logo.
export function hero({kicker = "", title = "", lede = ""} = {}) {
  const t = html`<h1 class="hero-title">${title}</h1>`, k = html`<p class="hero-kicker">${kicker}</p>`, l = html`<p class="hero-lede">${lede}</p>`, giant = html`<div class="hero-giant" aria-hidden="true"></div>`;
  const cards = html`<div class="hero-cards"></div>`;
  const node = html`<section class="hero">${giant}<div class="hero-text">${k}${t}${l}</div>${cards}</section>`;

  function card() {
    const img = html`<img alt="" onerror=${(e) => (e.target.style.visibility = "hidden")}>`;
    const parts = {label: html`<span class="hero-label"></span>`, name: html`<b></b>`, value: html`<span class="hero-value"></span>`, sub: html`<span class="hero-sub"></span>`};
    const el = html`<div class="hero-card"><span class="hero-img">${img}</span><div class="hero-info">${Object.values(parts)}</div></div>`;
    el.__set = (c) => {
      img.style.visibility = "";
      if (img.getAttribute("src") !== c.src) img.src = c.src;
      el.classList.toggle("round", !!c.round);
      for (const k in parts) parts[k].textContent = c[k] ?? "";
      el.title = c.name ?? "";
    };
    return el;
  }

  return {
    node,
    set({title: newTitle, kicker: newKicker, lede: newLede, giant: g, cards: list = []} = {}) {
      if (newKicker != null) k.textContent = newKicker;
      if (newLede != null) l.replaceChildren(newLede); // text, or a node
      if (newTitle != null && newTitle !== t.textContent) (t.textContent = newTitle), settle(t);
      giant.textContent = g ?? "";
      while (cards.children.length > list.length) cards.lastChild.remove();
      list.forEach((c, k) => {
        const el = cards.children[k] ?? cards.appendChild(card());
        el.__set(c);
        settle(el);
      });
      node.classList.toggle("no-cards", !list.length);
    }
  };
}
