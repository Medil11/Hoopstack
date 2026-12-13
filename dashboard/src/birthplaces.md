---
title: Birthplaces
toc: false
---

```js
import {feature} from "npm:topojson-client";
import {seasonLabel, giantSeason} from "./components/season.js";
import {tile, headshotUrl} from "./components/ui.js";
import {hero} from "./components/hero.js";
import {atlasName, continentOf, stateName} from "./components/places.js";
import {worldMap, US} from "./components/worldmap.js";

const world = await fetch(import.meta.resolve("npm:world-atlas/countries-110m.json")).then((r) => r.json());
const countries = feature(world, world.objects.countries).features.filter((d) => d.properties.name !== "Antarctica");
// longitude/latitude states (not the Albers-projected file), so they sit on the same world projection
const usAtlas = await fetch(import.meta.resolve("npm:us-atlas/states-10m.json")).then((r) => r.json());
const states = feature(usAtlas, usAtlas.objects.states).features;

const table = await FileAttachment("data/bios.arrow").arrow();
const rows = Array.from(table, (r) => ({...r.toJSON(), country: atlasName(r.birth_country, r.birth_city)}));
const seasons = Array.from(new Set(rows.map((d) => d.season))).sort();
const pct = d3.format(".0%"), pct1 = d3.format(".1%"), num = d3.format(",");
```

```js
const banner = hero({
  kicker: "Birthplaces · from each player's ESPN bio",
  title: "Where NBA players are born",
  lede: "Every player who played a regular-season game since 2021-22, by birthplace. Then a few common assumptions about NBA talent, checked against the data."
});
```

<div class="hero-slot">${banner.node}</div>

```js
const seasonInput = Inputs.radio([0, ...seasons.toReversed()], {format: (s) => (s ? seasonLabel(s) : "All seasons"), value: 0});
const season = Generators.input(seasonInput);
const measures = new Map([["Players", "players"], ["Points scored", "points"], ["Minutes played", "minutes"]]);
const measureInput = Inputs.radio(measures, {value: "players"});
const measure = Generators.input(measureInput);
const tiles = {players: tile("Players"), abroad: tile("Born outside the US"), countries: tile("Countries"), top: tile("Biggest source abroad")};
```

<div class="controls"><div class="pills">${seasonInput}</div></div>
<div class="controls"><div class="pills">${measureInput}</div></div>

```js
// One entry per player in the chosen season(s); a player's team is the last one in the range
const players = d3.rollups(
  rows.filter((d) => !season || d.season === season),
  (v) => ({...v.at(-1), games: d3.sum(v, (d) => d.games), minutes: d3.sum(v, (d) => d.minutes), points: d3.sum(v, (d) => d.points), players: 1}),
  (d) => d.athlete_id
).map(([, d]) => d);
const known = players.filter((d) => d.country);
const byMeasure = (a, b) => b[measure] - a[measure] || b.points - a.points;
const total = d3.sum(known, (d) => d[measure]);
const byCountry = d3.rollups(known, (v) => ({value: d3.sum(v, (d) => d[measure]), players: v.sort(byMeasure)}), (d) => d.country)
  .map(([name, d]) => ({name, ...d}))
  .sort((a, b) => b.value - a.value);
const countryValue = new Map(byCountry.map((d) => [d.name, d]));
const usBorn = known.filter((d) => d.country === US);
const byState = d3.rollups(usBorn.filter((d) => d.birth_state), (v) => ({value: d3.sum(v, (d) => d[measure]), players: v.sort(byMeasure)}), (d) => stateName(d.birth_state))
  .map(([name, d]) => ({name, ...d}))
  .sort((a, b) => b.value - a.value);
const stateValue = new Map(byState.map((d) => [d.name, d]));
// birth cities with coordinates (from OpenStreetMap): "Compton, CA", "Paris, France"
const cities = d3.rollups(known.filter((d) => d.birth_lat != null), (v) => ({value: d3.sum(v, (d) => d[measure]), players: v.sort(byMeasure)}), (d) => [d.birth_city, d.birth_state, d.birth_country].join("|"))
  .map(([key, d]) => {
    const p = d.players[0];
    return {key, ...d, name: [p.birth_city, p.birth_state ?? p.birth_country].join(", "), country: p.country, state: p.country === US && p.birth_state ? stateName(p.birth_state) : null, lat: p.birth_lat, lon: p.birth_lon};
  });
const abroad = byCountry.filter((d) => d.name !== US);
const unit = measure === "players" ? "players" : measure === "points" ? "points" : "minutes";
const names = (d) => d.players.slice(0, 3).map((p) => p.player).join(", ") + (d.players.length > 3 ? ", …" : "");
```

```js
{
  const abroadValue = d3.sum(abroad, (d) => d.value);
  tiles.players.set(players.length, {format: num, note: `${players.length - known.length} without a birthplace on ESPN`});
  tiles.abroad.set(abroadValue / total, {format: pct1, note: `of the ${unit}`});
  tiles.countries.set(byCountry.length, {format: num, note: "USA included"});
  // the two top scorers born outside the US, in the chosen season(s)
  const stars = known.filter((d) => d.country !== US).sort((a, b) => b.points - a.points).slice(0, 2);
  banner.set({
    giant: giantSeason(season, seasons),
    cards: stars.map((d) => ({src: headshotUrl(d.athlete_id), round: true, label: `Born in ${[d.birth_city, d.birth_country].filter(Boolean).join(", ")}`, name: d.player, value: num(d.points), sub: `points · ${d.team}`}))
  });
  tiles.top.set(abroad[0]?.name ?? "—", {note: abroad[0] ? `${num(abroad[0].value)} ${unit} · ${pct1(abroad[0].value / total)}` : ""});
}
```

<div class="tiles">${Object.values(tiles).map((t) => t.node)}</div>

```js
const legendTitle = [...measures].find(([, v]) => v === measure)[0];
// the map stays on the page: season and measure changes recolor it, the zoom and selection are kept
const map = worldMap({countries, states, dark});
```

```js
map.update({countries: countryValue, states: stateValue, cities, unit, total, measure});
```

<div class="card">
  <h2>The world</h2>
  <h3>${legendTitle}, log scale. Each dot is a birth city. Click a country, a state or a city to fly there and see its players; click a US state and its cities turn into faces. Drag to pan, Ctrl + scroll or the buttons to zoom.</h3>
  ${map.node}
  ${missing.length ? html`<p class="muted small">Not on this map (too small, or a country that no longer exists): ${missing.map((d) => `${d.name} (${num(d.value)})`).join(", ")}.</p>` : ""}
</div>

```js
const drawn = new Set(countries.map((f) => f.properties.name));
const missing = byCountry.filter((d) => !drawn.has(d.name));
```

<div class="grid grid-cols-2">
  <div class="card">
    <h2>Top countries outside the US</h2>
    <h3>${legendTitle}, share of the league</h3>
    ${ranking(abroad.slice(0, 12))}
  </div>
  <div class="card">
    <h2>Top US states</h2>
    <h3>US-born players only, by state of birth</h3>
    ${ranking(byState.slice(0, 12))}
  </div>
</div>

```js
function ranking(list) {
  const max = d3.max(list, (d) => d.value) ?? 1;
  return html`<div class="ranking">${list.map((d, k) => html`<div class="rrow rise" style=${`--i:${k}`} title=${names(d)}>
    <span class="rank">${k + 1}</span><span class="rname">${d.name}</span>
    <span class="bar"><span style=${`width:${(100 * d.value) / max}%`}></span></span>
    <span class="rval">${num(d.value)}</span><span class="rshare">${pct1(d.value / total)}</span>
  </div>`)}</div>`;
}
```

## Six assumptions, checked

<p class="lede">Each claim is tested on ${season ? seasonLabel(season) : "all seasons since 2021-22"}, except the first, which compares seasons. Change the season above and the verdicts follow.</p>

```js
// 1. share of international players and points, season by season
const trend = seasons.map((s) => {
  const v = rows.filter((d) => d.season === s && d.country);
  const intl = v.filter((d) => d.country !== US);
  return {season: s, players: intl.length / v.length, points: d3.sum(intl, (d) => d.points) / d3.sum(v, (d) => d.points)};
});
const first = trend[0], last = trend.at(-1);

// 2. stars: top 25 scoring seasons (points per game, at least half the most games anyone played that season)
const maxGames = d3.rollup(rows, (v) => d3.max(v, (d) => d.games), (d) => d.season);
const qualified = rows.filter((d) => d.country && (!season || d.season === season) && d.games >= maxGames.get(d.season) / 2);
const stars = qualified.toSorted((a, b) => b.points / b.games - a.points / a.games).slice(0, 25);
const intlShare = (v) => v.filter((d) => d.country !== US).length / v.length;

// 3. continents of the players born abroad
const continents = d3.rollups(known.filter((d) => d.country !== US), (v) => v.length, (d) => continentOf(d.country)).sort((a, b) => b[1] - a[1]);
const abroadCount = d3.sum(continents, (d) => d[1]);

// 4. height
const tall = (v) => d3.mean(v.filter((d) => d.height_in), (d) => d.height_in);
const intlHeight = tall(known.filter((d) => d.country !== US)), usHeight = tall(usBorn);
const feet = (inches) => `${Math.floor(inches / 12)}′${(inches % 12).toFixed(1)}″`;

// 5. five states
const usPlayers = usBorn.filter((d) => d.birth_state).length;
const statePlayers = d3.rollups(usBorn.filter((d) => d.birth_state), (v) => v.length, (d) => stateName(d.birth_state)).sort((a, b) => b[1] - a[1]);
const top5 = statePlayers.slice(0, 5), top5Share = d3.sum(top5, (d) => d[1]) / usPlayers;

// 6. Canada
const abroadPlayers = d3.rollups(known.filter((d) => d.country !== US), (v) => v.length, (d) => d.country).sort((a, b) => b[1] - a[1]);

const verdict = (holds) => html`<span class=${`verdict ${holds ? "yes" : "no"}`}>${holds ? "✓ Holds" : "✗ Doesn't hold"}</span>`;
```

<div class="claims">
  <div class="card claim">
    ${verdict(last.players > first.players)}
    <h2>“The league keeps getting more international.”</h2>
    <p>Players born outside the US: <b>${pct1(first.players)}</b> in ${seasonLabel(first.season)}, <b>${pct1(last.players)}</b> in ${seasonLabel(last.season)}. Their share of the points went from ${pct1(first.points)} to ${pct1(last.points)}.</p>
    ${resize((width) => Plot.plot({
      width, height: 150, marginRight: 60,
      y: {percent: true, grid: true, label: null, ticks: 4},
      x: {label: null, tickFormat: seasonLabel, ticks: seasons},
      marks: [
        Plot.lineY(trend, {x: "season", y: "players", stroke: "var(--theme-foreground-focus)", strokeWidth: 2, marker: "circle"}),
        Plot.lineY(trend, {x: "season", y: "points", stroke: "var(--hot)", strokeWidth: 2, marker: "circle"}),
        Plot.text([last], {x: "season", y: "players", text: () => "players", dx: 8, textAnchor: "start", fill: "var(--theme-foreground-focus)"}),
        Plot.text([last], {x: "season", y: "points", text: () => "points", dx: 8, textAnchor: "start", fill: "var(--hot)"})
      ]
    }))}
  </div>
  <div class="card claim">
    ${verdict(intlShare(stars) > intlShare(qualified))}
    <h2>“The stars come from abroad more than the rest.”</h2>
    <p>Of the 25 best scoring seasons (points per game), <b>${stars.filter((d) => d.country !== US).length}</b> belong to players born outside the US: <b>${pct(intlShare(stars))}</b>, against ${pct(intlShare(qualified))} of all regular players.</p>
    <p class="muted small">${[...new Set(stars.filter((d) => d.country !== US).map((d) => `${d.player} (${d.country === "United Kingdom" ? "UK" : d.country})`))].join(", ")}</p>
  </div>
  <div class="card claim">
    ${verdict(continents[0]?.[0] === "Europe")}
    <h2>“Europe sends the most players.”</h2>
    <p>Of the ${num(abroadCount)} players born outside the US, by continent of birth:</p>
    <div class="ranking">${continents.map(([name, n]) => html`<div class="rrow"><span class="rname">${name}</span><span class="bar"><span style=${`width:${(100 * n) / continents[0][1]}%`}></span></span><span class="rval">${n}</span><span class="rshare">${pct(n / abroadCount)}</span></div>`)}</div>
  </div>
  <div class="card claim">
    ${verdict(intlHeight - usHeight >= 0.5)}
    <h2>“Players from abroad are taller.”</h2>
    <p>Average listed height: <b>${feet(intlHeight)}</b> born abroad, <b>${feet(usHeight)}</b> born in the US, a gap of ${(intlHeight - usHeight).toFixed(1)} inches. The claim holds if the gap is at least half an inch.</p>
  </div>
  <div class="card claim">
    ${verdict(top5Share >= 0.5)}
    <h2>“Half of US-born players come from just five states.”</h2>
    <p>${top5.map(([s]) => s).join(", ")}: <b>${pct(top5Share)}</b> of the ${num(usPlayers)} US-born players. Those are also among the most populous states, so this says as much about population as about basketball.</p>
  </div>
  <div class="card claim">
    ${verdict(abroadPlayers[0]?.[0] === "Canada")}
    <h2>“Canada is the top source of players after the US.”</h2>
    <p>${abroadPlayers.slice(0, 4).map(([c, n]) => `${c} ${n}`).join(" · ")}.</p>
  </div>
</div>

<p class="muted small">Birthplace is not nationality: some players are born abroad to American parents, others move to the US as children. Heights and birthplaces are as ESPN lists them; ${players.length - known.length} players have no birthplace there.</p>

<style>
.controls + .controls { margin-top: 0; }
.small { font-size: 12px; }
.ranking { display: grid; gap: 0.4rem; margin-top: 0.75rem; }
.rrow { display: grid; grid-template-columns: 1.5rem minmax(7rem, 11rem) 1fr 3.5rem 3rem; align-items: center; gap: 0.6rem; font-size: 13px; font-variant-numeric: tabular-nums; }
.claim .rrow { grid-template-columns: minmax(5rem, 8rem) 1fr 2.5rem 2.5rem; }
.rname { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rval { text-align: right; font-weight: 600; }
.rshare { text-align: right; color: var(--theme-foreground-muted); font-size: 12px; }
.claims { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 1rem; margin: 1rem 0; }
.claims .card { margin: 0; }
.claim h2 { font-size: 16px !important; margin: 0.6rem 0 0.4rem; }
.claim p { font-size: 13px; margin: 0.4rem 0; }
.verdict { display: inline-block; font: 600 12px var(--sans-serif); padding: 0.2rem 0.6rem; border-radius: 999px; }
.verdict.yes { background: var(--theme-foreground-focus); color: #fff; }
.verdict.no { border: 1px solid var(--theme-foreground-faint); color: var(--theme-foreground-muted); }
/* the map takes the full width; the panel sits under it, its rows in columns */
.worldmap { display: grid; gap: 1.25rem; margin-top: 1rem; }
.wm-map { position: relative; border-radius: 10px; overflow: hidden; background: var(--theme-background); }
.wm-map svg { display: block; width: 100%; height: auto; cursor: grab; touch-action: none; }
.wm-map svg:active { cursor: grabbing; }
.wm-sphere { fill: var(--theme-background); stroke: var(--theme-foreground-faint); vector-effect: non-scaling-stroke; }
.wm-country, .wm-state { stroke: var(--theme-background-alt); stroke-width: 0.6px; vector-effect: non-scaling-stroke; cursor: pointer; transition: opacity 500ms var(--ease); }
.wm-country:hover, .wm-state:hover { stroke: var(--theme-foreground); stroke-width: 1.2px; }
.wm-country.dim { opacity: 0.35; }
.wm-state.dim { opacity: 0.55; }
.wm-country.active, .wm-state.active { stroke: var(--theme-foreground-focus); stroke-width: 2px; }
.wm-tip {
  position: absolute; pointer-events: none; max-width: 240px; padding: 0.5rem 0.7rem; border-radius: 8px; font: 12px var(--sans-serif);
  background: var(--theme-background-alt); border: 1px solid var(--theme-foreground-faintest); box-shadow: 0 6px 24px rgba(0, 0, 0, 0.25);
  transition: opacity 120ms;
}
.wm-tip .head { font-weight: 600; margin-bottom: 0.15rem; }
.wm-tip .names { color: var(--theme-foreground-muted); margin-top: 0.2rem; }
.wm-buttons { position: absolute; top: 0.6rem; right: 0.6rem; display: grid; gap: 0.3rem; }
.wm-buttons button, .wm-crumbs button {
  font: 600 14px var(--sans-serif); cursor: pointer; border-radius: 8px; color: var(--theme-foreground);
  border: 1px solid var(--theme-foreground-faint); background: var(--theme-background-alt); transition: border-color 150ms;
}
.wm-buttons button { width: 2rem; height: 2rem; }
.wm-buttons button:hover, .wm-crumbs button:hover { border-color: var(--theme-foreground-focus); }
.wm-legend { position: absolute; left: 0.75rem; bottom: 0.6rem; font: 11px var(--sans-serif); color: var(--theme-foreground-muted); width: 200px; }
.wm-ramp { display: block; height: 8px; border-radius: 4px; }
.wm-scale { display: flex; justify-content: space-between; margin-top: 0.2rem; }
.wm-panel { display: flex; flex-direction: column; max-height: 520px; overflow: hidden; }
.wm-crumbs { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; font-size: 13px; margin-bottom: 0.6rem; }
.wm-crumbs button { font-size: 12px; padding: 0.2rem 0.6rem; border-radius: 999px; }
.wm-crumbs span { color: var(--theme-foreground-muted); }
.wm-hint { font-size: 12px; color: var(--theme-foreground-muted); margin: 0 0 0.6rem; }
.wm-total { font-size: 12px; color: var(--theme-foreground-muted); margin-bottom: 0.6rem; }
.wm-total .big { font-size: 1.8rem; font-weight: 700; color: var(--theme-foreground); font-variant-numeric: tabular-nums; }
.wm-list { flex: 1 1 auto; min-height: 0; overflow-y: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); align-content: start; gap: 0.15rem 1.5rem; padding-right: 0.25rem; }
.wm-row {
  display: grid; grid-template-columns: 1.4rem 32px minmax(0, 1fr) 2.8rem 4.6rem; align-items: center; gap: 0.5rem; text-align: left;
  font: 13px var(--sans-serif); font-variant-numeric: tabular-nums; color: var(--theme-foreground);
  padding: 0.35rem 0.4rem; border: 0; border-radius: 6px; background: none; transition: background 150ms;
}
button.wm-row { grid-template-columns: 1.4rem minmax(0, 1fr) 4.6rem; cursor: pointer; }
.wm-row:hover { background: var(--theme-foreground-faintest); }
.wm-name { display: flex; flex-direction: column; min-width: 0; }
.wm-name b, .wm-name small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.wm-name b { font-weight: 500; }
.wm-name small { color: var(--theme-foreground-muted); font-size: 11px; }
.wm-val { text-align: right; font-weight: 600; }
.wm-row .abbr { margin: 0; min-width: 0; width: 100%; }
.wm-city { fill: var(--hot); fill-opacity: 0.85; stroke: var(--theme-background); stroke-width: 1px; vector-effect: non-scaling-stroke; cursor: pointer; transition: opacity 300ms; }
.wm-city:hover { fill-opacity: 1; stroke: var(--theme-foreground); }
.wm-city.faced { opacity: 0; }
.wm-city.active { stroke: var(--theme-foreground); stroke-width: 2px; }
.wm-faces { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.wm-face {
  position: absolute; transform: translate(-50%, -50%); padding: 0; border: 0; background: none; cursor: pointer; pointer-events: auto;
  animation: pop 350ms var(--ease) both; transition: transform 150ms;
}
.wm-face:hover, .wm-face.active { transform: translate(-50%, -50%) scale(1.35); z-index: 2; }
.wm-face .face { border: 2px solid var(--hot); box-shadow: 0 2px 10px rgba(0, 0, 0, 0.35); }
.wm-face.active .face { border-color: var(--theme-foreground); }
.wm-count {
  position: absolute; right: -6px; top: -6px; min-width: 18px; height: 18px; padding: 0 4px; border-radius: 9px;
  font: 700 10px/18px var(--sans-serif); color: #fff; background: var(--theme-foreground-focus);
}
@keyframes pop { from { opacity: 0; transform: translate(-50%, -50%) scale(0.3); } to { opacity: 1; transform: translate(-50%, -50%) scale(1); } }
.wm-tipfaces { display: flex; gap: 4px; margin: 0.35rem 0 0.1rem; }
.wm-dotkey { display: flex; align-items: center; gap: 0.35rem; margin-top: 0.3rem; }
.wm-dotkey i { width: 8px; height: 8px; border-radius: 50%; background: var(--hot); }
.wm-chips { display: flex; flex-wrap: wrap; gap: 0.3rem; margin-bottom: 0.6rem; }
.wm-chips button {
  font: 12px var(--sans-serif); padding: 0.15rem 0.55rem; border-radius: 999px; cursor: pointer; color: var(--theme-foreground);
  border: 1px solid var(--theme-foreground-faint); background: none; transition: border-color 150ms;
}
.wm-chips button:hover { border-color: var(--hot); }
.wm-chips span { color: var(--theme-foreground-muted); }
@media (prefers-reduced-motion: reduce) { .wm-country, .wm-state { transition: none; } .wm-face { animation: none; } }
</style>
