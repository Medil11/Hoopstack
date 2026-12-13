---
title: Draft to role
toc: false
---

```js
import {seasonLabel, giantSeason} from "./components/season.js";
import {tile, headshotUrl} from "./components/ui.js";
import {hero} from "./components/hero.js";
import {sankeyChart} from "./components/sankey.js";
import {face} from "./components/worldmap.js";

const table = await FileAttachment("data/bios.arrow").arrow();
const allRows = Array.from(table, (r) => r.toJSON());
const rows = allRows.filter((d) => !d.no_bio);
const noBio = new Set(allRows.filter((d) => d.no_bio).map((d) => d.athlete_id)).size;
const seasons = Array.from(new Set(rows.map((d) => d.season))).sort();
const latest = seasons.at(-1);

const SLOTS = ["Picks 1–5", "Picks 6–14", "Picks 15–30", "2nd round", "Undrafted"];
const ROLES = ["Starter", "Rotation", "Bench", "Deep bench"];
const OUT = "Out of the NBA";
// by pick number, not round: ESPN lists Koby Brea (2025, pick 41) as a first-rounder
const slotOf = (d) => (d.draft_pick == null ? "Undrafted" : d.draft_pick <= 5 ? SLOTS[0] : d.draft_pick <= 14 ? SLOTS[1] : d.draft_pick <= 30 ? SLOTS[2] : SLOTS[3]);
const mpg = (d) => d.minutes / d.games;
const roleOf = (d) => (2 * d.starts >= d.games ? "Starter" : mpg(d) >= 20 ? "Rotation" : mpg(d) >= 10 ? "Bench" : "Deep bench");
const byKey = new Map(rows.map((d) => [`${d.athlete_id}|${d.season}`, d]));
// one entry per player-season, with the role the season after (none yet for the season under way)
const seasonsPlayed = rows.map((d) => {
  const next = byKey.get(`${d.athlete_id}|${d.season + 1}`);
  return {...d, slot: slotOf(d), role: roleOf(d), next: d.season === latest ? null : next ? roleOf(next) : OUT};
});
const pct = d3.format(".0%"), num = d3.format(",");
```

```js
const banner = hero({
  kicker: "Draft to role · every regular-season player-season since 2021-22",
  title: "From draft night to the rotation",
  lede: "Where players were picked, what role they had that season, and what became of them the season after."
});
```

<div class="hero-slot">${banner.node}</div>

```js
const seasonInput = Inputs.radio([0, ...seasons.toReversed()], {format: (s) => (s ? seasonLabel(s) : `All seasons (to ${seasonLabel(latest - 1)})`), value: 0});
const season = Generators.input(seasonInput);
const tiles = {top: tile("Top-5 picks who start"), second: tile("2nd-rounders in the rotation"), undrafted: tile("Starters who went undrafted"), out: tile("Out of the NBA a year later")};
const picked = Mutable(null);
const setPicked = (x) => (picked.value = x);
const chart = sankeyChart({stages: ["Draft slot", "Role that season", "The season after"], onPick: setPicked});
```

<div class="controls"><div class="pills">${seasonInput}</div></div>

<div class="tiles">${Object.values(tiles).map((t) => t.node)}</div>

```js
// "All seasons" stops a season early: the season under way has no season after yet
const scope = seasonsPlayed.filter((d) => (season ? d.season === season : d.season < latest));
const withNext = scope.every((d) => d.next);
const share = (v, test) => (v.length ? v.filter(test).length / v.length : NaN);
{
  const top5 = scope.filter((d) => d.slot === SLOTS[0]), second = scope.filter((d) => d.slot === "2nd round");
  const starters = scope.filter((d) => d.role === "Starter");
  // the longest-playing 2nd-rounder and undrafted player in range: the ones who beat their draft slot
  const busiest = (v) => d3.greatest(v, (d) => d.minutes);
  const steal = (d, label) => d && {src: headshotUrl(d.athlete_id), round: true, label, name: d.player, value: `${mpg(d).toFixed(1)} min`, sub: `a game · ${d.team} · ${seasonLabel(d.season)}`};
  banner.set({
    giant: giantSeason(season, seasons.filter((s) => s < latest)),
    cards: [steal(busiest(second), "Most minutes, 2nd round"), steal(busiest(scope.filter((d) => d.slot === "Undrafted")), "Most minutes, undrafted")].filter(Boolean)
  });
  tiles.top.set(share(top5, (d) => d.role === "Starter"), {format: pct, note: `of ${num(top5.length)} player-seasons from picks 1–5`});
  tiles.second.set(share(second, (d) => d.role === "Starter" || d.role === "Rotation"), {format: pct, note: "start or play 20+ minutes a game"});
  tiles.undrafted.set(share(starters, (d) => d.slot === "Undrafted"), {format: pct, note: `of ${num(starters.length)} starter seasons`});
  tiles.out.set(withNext ? share(scope, (d) => d.next === OUT) : null, {format: pct, note: withNext ? "no game the next regular season" : "not known yet for this season"});
}
```

```js
const draftColors = d3.quantize(d3.interpolateLab(...(dark ? ["#8ec2ff", "#2b4670"] : ["#1f5fbf", "#a8c6ee"])), SLOTS.length);
const roleColors = dark ? ["#e0e0e0", "#a8a8a8", "#7a7a7a", "#565656"] : ["#2b2b2b", "#5f5f5f", "#929292", "#bdbdbd"];
const nodes = [
  ...SLOTS.map((name, k) => ({id: `d:${name}`, name, stage: 0, order: k, color: draftColors[k]})),
  ...ROLES.map((name, k) => ({id: `r:${name}`, name, stage: 1, order: k, color: roleColors[k]})),
  ...(withNext ? [...ROLES, OUT].map((name, k) => ({id: `n:${name}`, name, stage: 2, order: k, color: name === OUT ? "var(--hot)" : roleColors[k]})) : [])
];
// text on the two lightest segments is dark, on the others white
const labelInk = (k) => ((dark ? k < 2 : k >= 2) ? "#111" : "#fff");
const flows = (from, to) => d3.rollups(scope, (v) => v.length, from, to).flatMap(([s, v]) => v.map(([t, value]) => ({source: s, target: t, value})));
chart.update({
  nodes,
  links: [
    ...flows((d) => `d:${d.slot}`, (d) => `r:${d.role}`),
    ...(withNext ? flows((d) => `r:${d.role}`, (d) => `n:${d.next}`) : [])
  ]
});
```

<div class="card">
  <h2>Draft slot → role → the season after</h2>
  <h3>Starter: started at least half his games. Rotation: 20+ minutes a game. Bench: 10 to 20. Deep bench: under 10. Hover a flow, click a bar or a flow to see the players.</h3>
  ${chart.node}
</div>

```js
// the players behind the bar or flow clicked last, one card each (their latest season in range)
const matches = (id, d) => {
  const [stage, name] = [id.slice(0, 1), id.slice(2)];
  return stage === "d" ? d.slot === name : stage === "r" ? d.role === name : d.next === name;
};
const pickedRows = picked ? scope.filter((d) => (picked.node ? matches(picked.node, d) : matches(picked.source, d) && matches(picked.target, d))) : [];
const people = d3.rollups(pickedRows, (v) => v.at(-1), (d) => d.athlete_id).map(([, d]) => d).sort((a, b) => b.minutes - a.minutes);
const title = !picked ? "" : picked.node ? picked.node.slice(2) : `${picked.source.slice(2)} → ${picked.target.slice(2)}`;
```

<div class="card">
  <h2>${picked ? `${title}: ${num(pickedRows.length)} player-seasons, ${num(people.length)} players` : "The players"}</h2>
  <h3>${picked ? "Sorted by minutes played; each with his latest season in the range." : "Click a bar or a flow in the chart above."}</h3>
  <div class="people">${people.slice(0, 48).map((p, k) => html`<div class="person rise" style=${`--i:${Math.min(k, 24)}`}>
    ${face(p, 44)}
    <span class="pname"><b>${p.player}</b><small>${p.team} · ${seasonLabel(p.season)} · ${mpg(p).toFixed(1)} min · ${p.draft_pick ? `pick ${p.draft_pick}, ${p.draft_year}` : "undrafted"}</small></span>
  </div>`)}</div>
  ${people.length > 48 ? html`<p class="muted small">And ${num(people.length - 48)} more.</p>` : ""}
</div>

## Role by draft slot

<p class="lede">The same numbers as shares, to compare slots at a glance.</p>

<div class="card">
  <div class="legend-row">${ROLES.map((r, k) => html`<span><i style=${`background:${roleColors[k]}`}></i>${r}</span>`)}</div>
  <div class="mix">${SLOTS.map((slot) => {
    const v = scope.filter((d) => d.slot === slot);
    return html`<div class="mrow"><span class="mname">${slot}</span><span class="mbar">${ROLES.map((r, k) => {
      const s = share(v, (d) => d.role === r);
      return html`<span style=${`width:${100 * s}%; background:${roleColors[k]}; color:${labelInk(k)}`} title=${`${r}: ${pct(s)}`}>${s >= 0.08 ? pct(s) : ""}</span>`;
    })}</span><span class="mn">${num(v.length)}</span></div>`;
  })}</div>
</div>

<p class="muted small">Roles use regular-season games only. "Out of the NBA" means no regular-season game the season after: retired, cut, playing elsewhere, or injured all year. ${num(noBio)} players without an ESPN bio are left out. Small slots and seasons cut short by injury can swing a lot.</p>

<style>
.controls + .controls { margin-top: 0; }
.small { font-size: 12px; }
.sankey { position: relative; margin-top: 0.75rem; }
.sankey svg { display: block; width: 100%; height: auto; overflow: visible; }
.sk-heads text { font: 600 12px var(--sans-serif); fill: var(--theme-foreground-muted); text-transform: none; }
.sk-links path { fill: none; stroke-opacity: 0.35; cursor: pointer; transition: stroke-opacity 200ms; }
.sk-links path:hover, .sk-links path.picked { stroke-opacity: 0.7; }
.sk-links path.faded { stroke-opacity: 0.08; }
.sankey rect { cursor: pointer; stroke: var(--theme-background-alt); }
.sankey rect.picked { stroke: var(--theme-foreground); stroke-width: 2px; }
.sk-labels text { font: 12px var(--sans-serif); fill: var(--theme-foreground); pointer-events: none; }
.sk-labels .sk-val { fill: var(--theme-foreground-muted); font-variant-numeric: tabular-nums; }
.sk-tip {
  position: absolute; pointer-events: none; max-width: 260px; padding: 0.5rem 0.7rem; border-radius: 8px; font: 12px/1.45 var(--sans-serif);
  background: var(--theme-background-alt); border: 1px solid var(--theme-foreground-faintest); box-shadow: 0 6px 24px rgba(0, 0, 0, 0.25); transition: opacity 120ms;
}
.sk-tip span { color: var(--theme-foreground-muted); }
.people { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 0.5rem; margin-top: 0.75rem; }
.person { display: flex; align-items: center; gap: 0.6rem; padding: 0.4rem; border-radius: 8px; transition: background 150ms; }
.person:hover { background: var(--theme-foreground-faintest); }
.pname { display: flex; flex-direction: column; min-width: 0; font-size: 13px; }
.pname b { font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pname small { color: var(--theme-foreground-muted); font-size: 11px; }
.legend-row { display: flex; flex-wrap: wrap; gap: 1rem; font-size: 12px; color: var(--theme-foreground-muted); }
.legend-row i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 0.35rem; vertical-align: -1px; }
.mix { display: grid; gap: 0.5rem; margin-top: 0.9rem; }
.mrow { display: grid; grid-template-columns: 7rem 1fr 3rem; align-items: center; gap: 0.75rem; font-size: 13px; }
.mbar { display: flex; height: 22px; border-radius: 5px; overflow: hidden; gap: 2px; }
.mbar span { display: grid; place-items: center; font: 600 11px var(--sans-serif); transition: width 700ms var(--ease); min-width: 0; overflow: hidden; }
.mn { text-align: right; color: var(--theme-foreground-muted); font-variant-numeric: tabular-nums; }
</style>
