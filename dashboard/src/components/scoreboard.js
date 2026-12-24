import {html} from "npm:htl";
import {logo, headshotUrl} from "./ui.js";
import {boxScore, period, periodName} from "./story.js";

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const COLUMNS = [
  ["PTS", (d) => d.pts, "Points"], ["REB", (d) => d.reb, "Rebounds"], ["AST", (d) => d.ast, "Assists"],
  ["FG", (d) => `${d.fgm}–${d.fga}`, "Field goals made and tried"], ["3PM", (d) => d.tpm, "Threes made"], ["FT", (d) => `${d.ftm}–${d.fta}`, "Free throws made and tried"],
  ["STL", (d) => d.stl, "Steals"], ["BLK", (d) => d.blk, "Blocks"], ["TO", (d) => d.tov, "Turnovers"]
];
const head = ([short, , long]) => html`<th title=${long}>${short}</th>`;

// Points by quarter and both teams' players for one game. show(k, {ms}) sets every number to what it was after play k.
// teams: {home: {abbr, name}, away: {abbr, name}}
export function scoreboard(plays, teams, periods) {
  const sides = ["away", "home"], numbers = Array.from({length: periods}, (_, k) => k + 1);
  const quarters = Object.fromEntries(sides.map((s) => [s, numbers.map(() => html`<td></td>`)]));
  const totals = Object.fromEntries(sides.map((s) => [s, html`<td class="total"></td>`]));
  const heads = numbers.map((p) => html`<th>${periodName(p)}</th>`);
  const line = html`<table class="board line-score">
    <thead><tr><th class="l">Team</th>${heads}<th>Total</th></tr></thead>
    <tbody>${sides.map((s) => html`<tr><td class="l team"><span class="who">${logo(teams[s].abbr, {size: 24})}${teams[s].name}</span></td>${quarters[s]}${totals[s]}</tr>`)}</tbody>
  </table>`;

  // one row per player with a number by the end of the game, so the table keeps its height while it plays
  const everyone = [...boxScore(plays, plays.length - 1).players.values()];
  const rows = new Map(everyone.map((d) => {
    const cells = COLUMNS.map((_, k) => html`<td class=${k ? "" : "total"}></td>`);
    const photo = html`<img src=${headshotUrl(d.id, 56)} alt="" loading="lazy" onerror=${(e) => e.target.remove()}>`;
    return [d.id, {home: d.home, cells, tr: html`<tr><td class="l team"><span class="who"><span class="face" style="--s:24px">${photo}</span><a class="plink" href=${`./player?id=${d.id}`}>${d.player}</a></span></td>${cells}</tr>`}];
  }));
  const bodies = Object.fromEntries(sides.map((s) => [s, html`<tbody></tbody>`]));
  const none = {pts: 0, reb: 0, ast: 0, fgm: 0, fga: 0, tpm: 0, ftm: 0, fta: 0, stl: 0, blk: 0, tov: 0};
  const node = html`<div>
    <div class="table-scroll">${line}</div>
    <div class="box-scores">${sides.map((s) => html`<div class=${`table-scroll box ${s}`}><table class="board"><thead><tr><th class="l">${teams[s].name}</th>${COLUMNS.map(head)}</tr></thead>${bodies[s]}</table></div>`)}</div>
  </div>`;

  function show(k, {ms = 0} = {}) {
    const now = plays[k], box = boxScore(plays, k), current = period(now.t) - 1;
    for (const s of sides) {
      quarters[s].forEach((td, p) => (td.textContent = p > current ? "–" : box.periods[p]?.[s] ?? 0));
      totals[s].textContent = s === "home" ? now.h : now.a;
    }
    for (const cells of [heads, quarters.away, quarters.home]) cells.forEach((el, p) => el.classList.toggle("current", p === current));

    const glide = ms >= 250 && !reduceMotion, before = new Map();
    for (const [id, {tr, cells}] of rows) {
      if (glide) before.set(tr, tr.offsetTop);
      const d = box.players.get(id) ?? none;
      COLUMNS.forEach(([, value], c) => (cells[c].textContent = value(d)));
      tr.classList.toggle("idle", d === none);
      tr.classList.toggle("now", id === now.id);
    }
    // best scorer first; equal players keep the order they came in
    const points = (id) => box.players.get(id)?.pts ?? -1;
    for (const s of sides) {
      const order = [...rows].filter(([, r]) => r.home === (s === "home")).sort(([a], [b]) => points(b) - points(a)).map(([, r]) => r.tr);
      if (order.some((tr, n) => bodies[s].children[n] !== tr)) bodies[s].replaceChildren(...order);
    }
    for (const [tr, top] of before) {
      const dy = top - tr.offsetTop;
      if (dy) tr.animate([{transform: `translateY(${dy}px)`}, {transform: "none"}], {duration: Math.min(450, ms), easing: "cubic-bezier(0.2, 0.7, 0.2, 1)"});
    }
  }
  return {node, show};
}
