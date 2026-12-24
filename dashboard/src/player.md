---
title: Player profile
toc: false
---

```js
import {seasonLabel, giantSeason} from "./components/season.js";
import {tile, logo, headshotUrl} from "./components/ui.js";
import {hero} from "./components/hero.js";

const banner = hero({kicker: "Player profile"});
```

```js
const profiles = Array.from(await FileAttachment("data/profiles.arrow").arrow(), (r) => r.toJSON());
const games = new Map(Array.from(await FileAttachment("data/games.arrow").arrow(), (r) => [Number(r.game_id), r.toJSON()]));
const log = await FileAttachment("data/player_games.arrow").arrow(); // sorted by player, then date
const ids = log.getChild("athlete_id").toArray();
const gamesOf = (id) => Array.from(log.slice(d3.bisectLeft(ids, id), d3.bisectRight(ids, id)), (r) => {
  const d = r.toJSON(), g = games.get(d.game_id);
  return {...d, g, team: d.home ? g.home : g.away, opp: d.home ? g.away : g.home, won: g.winner === (d.home ? g.home : g.away)};
});
const regular = (d) => d.g.season_type === "Regular Season" && !d.g.is_cup_final; // same rule as the leaders page
// the player in the link (player?id=…), or this season's top scorer
const latest = d3.max(games.values(), (g) => g.season);
const topScorer = (() => {
  const points = new Map(), pts = log.getChild("pts").toArray(), gameIds = log.getChild("game_id").toArray();
  ids.forEach((id, k) => games.get(gameIds[k]).season === latest && points.set(id, (points.get(id) ?? 0) + pts[k]));
  return d3.greatest(points, (d) => d[1])[0];
})();
const asked = Number(new URLSearchParams(location.search).get("id"));
```

<div class="hero-slot">${banner.node}</div>

```js
const player = profiles.find((p) => p.id === asked) ?? profiles.find((p) => p.id === topScorer);
history.replaceState(null, "", `?id=${player.id}`); // the address bar always links to the player shown
const all = gamesOf(player.id);
const seasons = [...new Set(all.map((d) => d.g.season))].sort((a, b) => b - a);
const seasonInput = Inputs.radio(seasons, {format: seasonLabel, value: seasons[0]});
const season = Generators.input(seasonInput);
```

<div class="controls"><div class="pills">${seasonInput}</div></div>

```js
const sum = (v, k) => d3.sum(v, (d) => d[k]);
const pct = (made, tried) => (tried ? (100 * made) / tried : null);
// averages of a list of games, the way the leaders page computes them
const averages = (v) => ({
  games: v.length, starts: v.filter((d) => d.starter).length,
  ...Object.fromEntries(["min", "pts", "reb", "ast", "stl", "blk", "tov"].map((k) => [k, sum(v, k) / v.length])),
  fg: pct(sum(v, "fgm"), sum(v, "fga")), fg3: pct(sum(v, "fg3m"), sum(v, "fg3a")), ft: pct(sum(v, "ftm"), sum(v, "fta"))
});
const inSeason = all.filter((d) => d.g.season === season);
const reg = inSeason.filter(regular), avg = reg.length ? averages(reg) : null;
const one = (v) => (v == null ? "—" : v.toFixed(1));
```

```js
{
  const p = player, born = p.birth_date ? new Date(p.birth_date + "T12:00") : null;
  const age = born ? Math.floor((Date.now() - born) / (365.2425 * 864e5)) : null;
  const where = [p.birth_city, p.birth_state ?? p.birth_country].filter(Boolean).join(", ");
  const facts = [
    ["Born", where], ["Age", age && `${age} years`],
    ["Height · weight", p.height_in && `${Math.floor(p.height_in / 12)}′${p.height_in % 12}″${p.weight_lb ? ` · ${p.weight_lb} lb` : ""}`],
    [`Draft ${p.draft_year}`, p.draft_year && `Round ${p.draft_round} · Pick ${p.draft_pick}`]
  ].filter(([, v]) => v);
  const team = inSeason.at(-1)?.team ?? p.team;
  banner.set({
    kicker: ["Player profile", p.team_name, p.jersey ? `#${p.jersey}` : "", p.position].filter(Boolean).join(" · "),
    lede: html`<dl class="facts">${facts.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>`,
    title: p.name,
    giant: giantSeason(season),
    cards: [{src: headshotUrl(p.id, 320), round: true, label: `${seasonLabel(season)} · ${team}`, name: p.name, value: avg ? one(avg.pts) : "—", sub: "points per game"}]
  });
}
```

```js
const tiles = {pts: tile("Points"), reb: tile("Rebounds"), ast: tile("Assists"), min: tile("Minutes"), fg: tile("Field goals"), fg3: tile("Threes")};
```

<div class="tiles">${Object.values(tiles).map((t) => t.node)}</div>

```js
{
  const f = (v) => v.toFixed(1);
  for (const k of ["pts", "reb", "ast", "min"]) {
    const note = !avg ? "No regular season game" : k === "pts" ? `${avg.games} games, ${avg.starts} starts` : "per game";
    avg ? tiles[k].set(avg[k], {format: f, note}) : tiles[k].set("—", {note});
  }
  const shoot = (t, v, made, tried) => (v == null ? t.set("—", {note: "No attempt"}) : t.set(v, {format: (x) => `${x.toFixed(1)}%`, note: `${sum(reg, made)} of ${sum(reg, tried)}`}));
  shoot(tiles.fg, avg?.fg, "fgm", "fga");
  shoot(tiles.fg3, avg?.fg3, "fg3m", "fg3a");
}
```

```js
const chartSlot = html`<div></div>`;
const chartWidth = Generators.width(chartSlot);
```

<div class="card">
  <h2>Points, game by game</h2>
  <h3>${seasonLabel(season)}, every game played, playoffs included. The line is the average of the last 10 games. Click a dot to replay that game.</h3>
  ${chartSlot}
</div>

```js
if (chartWidth) {
  const day = (iso) => new Date(iso + "T12:00");
  const plot = Plot.plot({
    width: chartWidth,
    height: 260,
    marginLeft: 32,
    x: {label: null, type: "utc"},
    y: {label: null, grid: true, nice: true, domain: [0, Math.max(10, d3.max(inSeason, (d) => d.pts))]},
    marks: [
      Plot.ruleY([0], {stroke: "var(--theme-foreground-faint)"}),
      Plot.dot(inSeason, {x: (d) => day(d.g.game_date), y: "pts", r: 4, fill: "var(--theme-foreground-faint)", stroke: "var(--theme-background-alt)", strokeWidth: 1.5}),
      Plot.lineY(inSeason, Plot.windowY({k: 10, anchor: "end", strict: false}, {x: (d) => day(d.g.game_date), y: "pts", stroke: "var(--hot)", strokeWidth: 2, curve: "monotone-x"})),
      Plot.dot(inSeason, Plot.pointerX({x: (d) => day(d.g.game_date), y: "pts", r: 6, fill: "var(--hot)", stroke: "var(--theme-background-alt)", strokeWidth: 2})),
      Plot.tip(inSeason, Plot.pointerX({
        x: (d) => day(d.g.game_date), y: "pts",
        title: (d) => `${day(d.g.game_date).toLocaleDateString("en-US", {month: "short", day: "numeric"})} · ${d.home ? "vs" : "@"} ${d.opp} · ${d.won ? "W" : "L"} ${d.home ? `${d.g.home_score}–${d.g.away_score}` : `${d.g.away_score}–${d.g.home_score}`}\n${d.pts} pts · ${d.reb} reb · ${d.ast} ast · ${d.min} min`
      }))
    ]
  });
  plot.style.cursor = "pointer";
  plot.addEventListener("click", () => plot.value && (location.href = `./replay?game=${plot.value.game_id}`));
  chartSlot.replaceChildren(plot);
}
```

<div class="card">
  <h2>Game log</h2>
  <h3>${seasonLabel(season)}, newest first. Click a game to replay it.</h3>
  <div class="table-scroll">${gameLog}</div>
</div>

```js
const COLUMNS = [
  ["MIN", (d) => d.min], ["PTS", (d) => d.pts], ["REB", (d) => d.reb], ["AST", (d) => d.ast],
  ["FG", (d) => `${d.fgm}–${d.fga}`], ["3P", (d) => `${d.fg3m}–${d.fg3a}`], ["FT", (d) => `${d.ftm}–${d.fta}`],
  ["STL", (d) => d.stl], ["BLK", (d) => d.blk], ["TO", (d) => d.tov], ["+/−", (d) => (d.pm > 0 ? `+${d.pm}` : d.pm)]
];
const kind = (g) => (g.is_cup_final ? "Cup final" : g.season_type === "Regular Season" ? "" : g.season_type);
const gameLog = html`<table class="board log">
  <thead><tr><th class="l">Date</th><th class="l">Opponent</th><th class="l">Result</th>${COLUMNS.map(([c]) => html`<th>${c}</th>`)}</tr></thead>
  <tbody>${inSeason.toReversed().map((d) => {
    const score = d.home ? `${d.g.home_score}–${d.g.away_score}` : `${d.g.away_score}–${d.g.home_score}`;
    const date = new Date(d.g.game_date + "T12:00").toLocaleDateString("en-US", {month: "short", day: "numeric"});
    return html`<tr>
      <td class="l"><a class="plink" href=${`./replay?game=${d.game_id}`}>${date}</a></td>
      <td class="l"><span class="who">${d.home ? "vs" : "@"} ${logo(d.opp)}${d.opp}${kind(d.g) ? html`<span class="muted">· ${kind(d.g)}</span>` : ""}</span></td>
      <td class="l"><span class=${`wl ${d.won ? "w" : "l"}`}>${d.won ? "W" : "L"}</span> ${score}</td>
      ${COLUMNS.map(([c, v], k) => html`<td class=${k === 1 ? "total" : ""}>${v(d)}</td>`)}
    </tr>`;
  })}</tbody>
</table>`;
```

<div class="card">
  <h2>Season by season</h2>
  <h3>Per game. Regular season and playoffs apart, play-in games with the playoffs.</h3>
  <div class="table-scroll">${careerTable}</div>
</div>

```js
const careerTable = (() => {
  const rows = d3.groups(all, (d) => d.g.season, (d) => (regular(d) ? "Regular season" : d.g.is_cup_final ? null : "Playoffs"))
    .flatMap(([s, parts]) => parts.filter(([part]) => part).sort(([a], [b]) => (a < b ? 1 : -1)).map(([part, v]) => ({s, part, team: [...new Set(v.map((d) => d.team))].join(", "), ...averages(v)})))
    .sort((a, b) => b.s - a.s);
  const cols = [["G", (d) => d.games], ["GS", (d) => d.starts], ["MIN", (d) => one(d.min)], ["PTS", (d) => one(d.pts)], ["REB", (d) => one(d.reb)], ["AST", (d) => one(d.ast)],
    ["STL", (d) => one(d.stl)], ["BLK", (d) => one(d.blk)], ["FG%", (d) => one(d.fg)], ["3P%", (d) => one(d.fg3)], ["FT%", (d) => one(d.ft)]];
  return html`<table class="board">
    <thead><tr><th class="l">Season</th><th class="l">Team</th>${cols.map(([c]) => html`<th>${c}</th>`)}</tr></thead>
    <tbody>${rows.map((d) => html`<tr class=${d.s === season ? "picked" : ""}>
      <td class="l">${seasonLabel(d.s)}${d.part === "Playoffs" ? html` <span class="muted">playoffs</span>` : ""}</td><td class="l">${d.team}</td>
      ${cols.map(([c, v], k) => html`<td class=${k === 3 ? "total" : ""}>${v(d)}</td>`)}
    </tr>`)}</tbody>
  </table>`;
})();
```

<style>
/* the hero puts the player first: a big photo, the season smaller */
.hero { min-height: 340px; }
.hero-giant { font-size: clamp(72px, 10vw, 144px); }
.hero-card { grid-template-columns: 136px minmax(0, 1fr); gap: 24px; padding: 20px 24px; }
.hero-card.round .hero-img, .hero-card .hero-img img { width: 136px; height: 136px; }
.hero-lede { max-width: none; }
.facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; max-width: 400px; margin: 0; }
.facts div { padding: 8px 14px; border-radius: 12px; background: rgba(255, 255, 255, 0.6); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.7); }
.facts dt { font-size: 12px; color: #5b6573; }
.facts dd { margin: 2px 0 0; font-size: 15px; font-weight: 500; color: #1b1f26; white-space: nowrap; }
@media (max-width: 640px) { .hero-card { grid-template-columns: 96px minmax(0, 1fr); } .hero-card.round .hero-img, .hero-card .hero-img img { width: 96px; height: 96px; } }
.tiles { grid-template-columns: repeat(3, 1fr); }
@media (max-width: 640px) { .tiles { grid-template-columns: repeat(2, 1fr); } }
.log td, .log th { white-space: nowrap; }
.log td { vertical-align: middle; }
.who { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
.who .logo { flex: none; max-width: none; }
.table-scroll { overflow-x: auto; }
.total { font-weight: 600; }
.board tr.picked td { background: rgba(47, 98, 168, 0.06); }
</style>
