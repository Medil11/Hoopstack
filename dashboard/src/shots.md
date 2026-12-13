---
title: Shot charts
toc: false
---

```js
import {seasonLabel} from "./components/season.js";
import {shotChart, hexTotals, tween, legend} from "./components/shotchart.js";

const columns = (t) => Object.fromEntries(t.schema.fields.map((f) => [f.name, t.getChild(f.name).toArray()]));
// rows are sorted by kind, id: one [start, end) range per team, player and the league ("0:0")
function ranges(c) {
  const out = new Map();
  for (let s = 0, r = 1; r <= c.kind.length; ++r) {
    if (r === c.kind.length || c.kind[r] !== c.kind[s] || c.id[r] !== c.id[s]) out.set(`${c.kind[s]}:${c.id[s]}`, [s, r]), (s = r);
  }
  return out;
}

const shots = columns(await FileAttachment("data/shots.arrow").arrow());
const zones = columns(await FileAttachment("data/zones.arrow").arrow());
const who = columns(await FileAttachment("data/shooters.arrow").arrow());
const shotRows = ranges(shots), zoneRows = ranges(zones);
const seasons = Array.from(new Set(zones.season)).sort();
const shooters = Array.from(who.kind, (kind, k) => ({kind, id: who.id[k], name: who.name[k], team: who.team[k], label: `${who.name[k]} (${who.team[k]})`}));
const players = shooters.filter((d) => d.kind === 2);
const teams = shooters.filter((d) => d.kind === 1).sort((a, b) => a.name.localeCompare(b.name));
const memory = {player: players.find((d) => d.name === "Stephen Curry") ?? players[0]};
```

# Shot charts

Where a player or team shoots from, and how well, against the whole league from the same spots. Every field goal since 2021-22.

```js
const modeInput = Inputs.radio(["Player", "Team"], {value: "Player"});
const mode = Generators.input(modeInput);
const seasonInput = Inputs.select([0, ...seasons.toReversed()], {format: (s) => (s ? seasonLabel(s) : "All seasons"), value: 0});
const season = Generators.input(seasonInput);
const playButton = html`<button class="play" type="button">▶ Play seasons</button>`;
```

```js
const pickInput =
  mode === "Player"
    ? Inputs.text({placeholder: "Search a player…", datalist: players.map((d) => d.label), value: memory.player.label, width: 280, autocomplete: "off"})
    : Inputs.select(teams, {format: (d) => d.name, value: teams.find((d) => d.team === "GS"), width: 280});
const pick = Generators.input(pickInput);
```

```js
// typing keeps the last player found, so a half-typed name doesn't blank the chart
function findPlayer(text) {
  const q = text.trim().toLowerCase();
  const byName = players.filter((d) => d.name.toLowerCase() === q);
  const hit = players.find((d) => d.label.toLowerCase() === q) ?? (byName.length === 1 ? byName[0] : null);
  if (hit) memory.player = hit;
  return memory.player;
}
const entity = mode === "Team" ? pick : findPlayer(pick);
```

<div class="controls">${modeInput}${pickInput}${seasonInput}${playButton}</div>

```js
const chart = shotChart({dark});
const title = html`<h2 class="chart-title"></h2>`;
const subtitle = html`<h3></h3>`;
const zoneNames = ["Restricted area", "Paint", "Mid-range", "Corner 3", "Above the break 3"];
const tiles = Object.fromEntries(
  ["fga", "pct", "pps", "three"].map((k) => [k, {value: html`<span class="big">—</span>`, note: html`<span class="sub"></span>`}])
);
const zoneTable = html`<div class="zones">${zoneNames.map(
  (name) => html`<div class="zone">
    <span class="zname">${name}</span>
    <span class="track"><span class="fill"></span><span class="tick"></span></span>
    <span class="zpct">—</span><span class="zdiff"></span>
  </div>`
)}</div>`;
```

<div class="shot-grid">
  <div class="card court-card">
    ${title}${subtitle}
    ${chart.node}
    ${legend(chart.color)}
  </div>
  <div class="side">
    <div class="tiles">
      <div class="card tile"><h3>Field goal attempts</h3>${tiles.fga.value}${tiles.fga.note}</div>
      <div class="card tile"><h3>Field goal %</h3>${tiles.pct.value}${tiles.pct.note}</div>
      <div class="card tile"><h3>Points per shot</h3>${tiles.pps.value}${tiles.pps.note}</div>
      <div class="card tile"><h3>Shots from three</h3>${tiles.three.value}${tiles.three.note}</div>
    </div>
    <div class="card">
      <h2>By zone</h2>
      <h3>Share of shots (bar) against the league (line), and FG%</h3>
      ${zoneTable}
    </div>
  </div>
</div>

```js
// Everything below the controls follows the selection; the chart and numbers animate to it
{
  const key = `${entity.kind}:${entity.id}`;
  const hexes = shotRows.has(key) ? hexTotals(shots, shotRows.get(key), season) : new Map();
  const league = hexTotals(shots, shotRows.get("0:0"), season);
  const z = zoneTotals(zoneRows.get(key), season), lz = zoneTotals(zoneRows.get("0:0"), season);
  const sum = (a, f) => a.reduce((s, d) => s + d[f], 0);
  const fga = sum(z, "fga"), fgm = sum(z, "fgm"), pts = sum(z, "pts");
  const lfga = sum(lz, "fga"), lfgm = sum(lz, "fgm"), lpts = sum(lz, "pts");
  const three = (a) => (a[3].fga + a[4].fga) / sum(a, "fga");

  title.textContent = entity.name;
  subtitle.textContent = fga
    ? `${season ? seasonLabel(season) : "All seasons"} · ${fga.toLocaleString("en-US")} shots`
    : `No shots in ${seasonLabel(season)}`;
  chart.update(hexes, league, fga);

  const pct = d3.format(".1%"), signed = (v, f) => `${v >= 0 ? "▲" : "▼"} ${f(Math.abs(v))} vs league`;
  set(tiles.fga, fga, d3.format(",.0f"), `${fgm.toLocaleString("en-US")} made`);
  set(tiles.pct, fgm / fga, pct, `${signed(fgm / fga - lfgm / lfga, (v) => (100 * v).toFixed(1) + " pts")} (${pct(lfgm / lfga)})`);
  set(tiles.pps, pts / fga, d3.format(".2f"), `${signed(pts / fga - lpts / lfga, d3.format(".2f"))} (${(lpts / lfga).toFixed(2)})`);
  set(tiles.three, three(z), pct, `League ${pct(three(lz))}`);

  const max = Math.max(...z.map((d) => d.fga / fga), ...lz.map((d) => d.fga / lfga));
  zoneTable.querySelectorAll(".zone").forEach((row, k) => {
    const share = fga ? z[k].fga / fga : 0;
    row.querySelector(".fill").style.width = `${(100 * share) / max}%`;
    row.querySelector(".tick").style.left = `${(100 * lz[k].fga) / lfga / max}%`;
    row.querySelector(".track").title = `${pct(share)} of shots, league ${pct(lz[k].fga / lfga)}`;
    row.querySelector(".zpct").textContent = z[k].fga ? pct(z[k].fgm / z[k].fga) : "—";
    const d = z[k].fga ? z[k].fgm / z[k].fga - lz[k].fgm / lz[k].fga : null;
    row.querySelector(".zdiff").textContent = d === null ? "" : `${d >= 0 ? "▲" : "▼"} ${(100 * Math.abs(d)).toFixed(1)}`;
  });
}

function set(tile, value, format, note) {
  if (!Number.isFinite(value)) return (tile.value.textContent = "—"), (tile.value.__value = undefined), (tile.note.textContent = "");
  tween(tile.value, value, format);
  tile.note.textContent = note;
}

function zoneTotals(range, season) {
  const out = d3.range(5).map(() => ({fga: 0, fgm: 0, pts: 0}));
  if (!range) return out;
  for (let r = range[0]; r < range[1]; ++r) {
    if (season && zones.season[r] !== season) continue;
    const d = out[zones.zone[r] - 1];
    d.fga += zones.fga[r], d.fgm += zones.fgm[r], d.pts += zones.pts[r];
  }
  return out;
}
```

```js
// Play: step through the seasons this player or team has shots in, then stop
{
  const key = `${entity.kind}:${entity.id}`;
  const [start, end] = zoneRows.get(key) ?? [0, 0];
  const own = Array.from(new Set(zones.season.subarray(start, end))).sort();
  let timer = null;
  const stop = () => (clearInterval(timer), (timer = null), (playButton.textContent = "▶ Play seasons"));
  const show = (s) => ((seasonInput.value = s), seasonInput.dispatchEvent(new Event("input", {bubbles: true})));
  playButton.disabled = own.length < 2;
  playButton.onclick = () => {
    if (timer) return stop();
    let k = 0;
    const step = () => (k < own.length ? show(own[k++]) : stop());
    playButton.textContent = "❚❚ Pause";
    step();
    timer = setInterval(step, 1800);
  };
  invalidation.then(stop);
}
```

Hexagons are 1.5 ft across the court. Size shows how often the shots come from there, color how well they go in against every NBA shot from the same spot. Small samples are pulled toward the league rate (8 shots' worth), so one lucky make doesn't light up a corner. Free throws and heaves from past 40 ft are left out.

<style>
.controls { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.5rem; margin: 1.5rem 0 1rem; }
.controls form { width: auto; margin: 0; }
.controls form > label { display: none; }
.play {
  font: 600 13px var(--sans-serif); padding: 0.45rem 0.9rem; border-radius: 999px; cursor: pointer;
  border: 1px solid var(--theme-foreground-faint); background: var(--theme-background-alt); color: var(--theme-foreground);
  transition: background 150ms, border-color 150ms;
}
.play:hover:not(:disabled) { border-color: var(--theme-foreground-focus); }
.play:disabled { opacity: 0.4; cursor: default; }
.shot-grid { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 1rem; }
@media (max-width: 900px) { .shot-grid { grid-template-columns: 1fr; } }
.shot-grid .card { margin: 0; }
.side { display: flex; flex-direction: column; gap: 1rem; }
.chart-title { font-size: 1.4rem; }
.shotchart { position: relative; margin-top: 0.75rem; }
.shotchart svg { display: block; width: 100%; height: auto; overflow: visible; }
.shotchart .court .line { fill: none; stroke: var(--theme-foreground-faint); stroke-width: 1.25px; vector-effect: non-scaling-stroke; }
.shotchart .court .dashed { stroke-dasharray: 4 4; }
.shotchart .court { pointer-events: none; }
.shotchart .hit { fill: transparent; pointer-events: all; }
.shotchart .mark { stroke-linejoin: round; transition: filter 150ms; }
.shotchart .hex:hover .mark { filter: brightness(1.25); stroke: var(--theme-foreground); stroke-width: 1.5px; vector-effect: non-scaling-stroke; }
.shotchart .hovercard {
  position: absolute; pointer-events: none; min-width: 150px; padding: 0.5rem 0.7rem; border-radius: 8px;
  background: var(--theme-background); border: 1px solid var(--theme-foreground-faintest);
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.25); font: 12px var(--sans-serif); transition: opacity 120ms;
}
.shotchart .hovercard .head { color: var(--theme-foreground-muted); margin-bottom: 0.25rem; }
.shotchart .hovercard .row { display: flex; justify-content: space-between; gap: 1rem; }
.shotchart .hovercard .row span:first-child { font-weight: 600; color: var(--theme-foreground); }
.shotchart .hovercard .row span:last-child { color: var(--theme-foreground-muted); }
.legend { display: block; width: 100%; max-width: 460px; margin: 0.75rem auto 0; overflow: visible; }
.legend text { font: 10px var(--sans-serif); fill: var(--theme-foreground-muted); }
.legend .swatch { fill: var(--theme-foreground-faint); }
.tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
.tile .big { display: block; font-size: 2rem; font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1.2; margin-top: 0.25rem; }
.tile .sub { font-size: 12px; color: var(--theme-foreground-muted); font-variant-numeric: tabular-nums; }
.zones { display: grid; gap: 0.6rem; margin-top: 0.75rem; }
.zone { display: grid; grid-template-columns: 8.5rem 1fr 3.5rem 3rem; align-items: center; gap: 0.75rem; font-size: 13px; font-variant-numeric: tabular-nums; }
.zone .zname { color: var(--theme-foreground); }
.zone .track { position: relative; height: 10px; border-radius: 5px; background: var(--theme-foreground-faintest); }
.zone .fill {
  position: absolute; inset: 0 auto 0 0; width: 0; border-radius: 5px; background: var(--theme-foreground-focus);
  transition: width 700ms cubic-bezier(0.65, 0, 0.35, 1);
}
.zone .tick {
  position: absolute; top: -3px; bottom: -3px; width: 2px; margin-left: -1px; border-radius: 1px; background: var(--theme-foreground);
  transition: left 700ms cubic-bezier(0.65, 0, 0.35, 1);
}
.zone .zpct { text-align: right; font-weight: 600; }
.zone .zdiff { color: var(--theme-foreground-muted); font-size: 12px; }
@media (prefers-reduced-motion: reduce) { .zone .fill, .zone .tick { transition: none; } }
</style>
