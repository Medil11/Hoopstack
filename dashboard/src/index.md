---
title: Standings
toc: false
---

```js
import {seasonLabel, giantSeason} from "./components/season.js";
import {tile, signed, record, winPct, logo, logoUrl} from "./components/ui.js";
import {hero} from "./components/hero.js";

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const EASE = "cubic-bezier(0.2, 0.7, 0.2, 1)";
const day = (iso, opts = {month: "short", day: "numeric", year: "numeric"}) => new Date(iso + "T12:00").toLocaleDateString("en-US", opts);
// "Portland Trail Blazers" -> "Blazers", so two conference tables fit side by side (full name on hover)
const nickname = (name) => name.split(" ").at(-1);
const top = hero({kicker: "NBA standings · every game since 2021-22, refreshed every morning"});
```

```js
// plain JS over the Arrow files: no database engine to download first
const teamGames = Array.from(await FileAttachment("data/team_games.arrow").arrow(), (r) => r.toJSON());
const allGames = Array.from(await FileAttachment("data/games.arrow").arrow(), (r) => r.toJSON());
const seasons = Array.from(new Set(teamGames.map((d) => d.season))).sort((a, b) => b - a);
```

<div class="hero-slot">${top.node}</div>

```js
const seasonInput = Inputs.radio(seasons, {format: seasonLabel, value: seasons[0]});
const season = Generators.input(seasonInput);
const tiles = {games: tile("Games played"), offense: tile("Best offense"), defense: tile("Best defense"), last: tile("Latest game")};
```

<div class="controls"><div class="pills">${seasonInput}</div></div>

<div class="tiles">${Object.values(tiles).map((t) => t.node)}</div>

```js
// Regular season (no Cup final), one row per team, best first; gb = games behind the conference leader
const standings = (() => {
  const g = teamGames.filter((d) => d.season === season && d.season_type === "Regular Season" && !d.is_cup_final);
  const rows = d3.rollups(g, (v) => {
    const w = v.filter((d) => d.is_win).length;
    const recent = v.toSorted((a, b) => d3.descending(a.game_date, b.game_date) || d3.descending(a.game_id, b.game_id));
    return {
      team: v[0].team, team_name: v[0].team_name, conference: v[0].conference, w, l: v.length - w, pct: w / v.length,
      pts: d3.mean(v, (d) => d.points), opp: d3.mean(v, (d) => d.opponent_points), diff: d3.mean(v, (d) => d.points - d.opponent_points),
      form: recent.map((d) => (d.is_win ? "W" : "L")).join("")
    };
  }, (d) => d.team).map(([, d]) => d);
  const best = d3.rollup(rows, (v) => d3.max(v, (d) => d.w - d.l), (d) => d.conference);
  return rows.map((d) => ({...d, gb: (best.get(d.conference) - (d.w - d.l)) / 2})).sort((a, b) => b.pct - a.pct || b.diff - a.diff);
})();
const seasonGames = allGames.filter((d) => d.season === season);
const latest = seasonGames.slice(-12).reverse(); // the file is in start-time order
```

```js
{
  const rows = standings, g = latest[0];
  const first = (conference) => rows.find((d) => d.conference === conference);
  const [east, west] = [first("East"), first("West")];
  const lead = season === seasons[0] ? "lead" : "led";
  const leader = (d, conference) => ({
    src: logoUrl(d.team, false, 144), label: `${conference} · 1st`, name: d.team_name, value: record(d.w, d.l), sub: `${winPct(d.pct)} · ${signed(d.diff)} per game`
  });
  top.set({
    title: `The ${nickname(east.team_name)} ${lead} the East, the ${nickname(west.team_name)} the West`,
    giant: giantSeason(season),
    cards: [leader(east, "East"), leader(west, "West")]
  });
  const offense = d3.greatest(rows, (d) => d.pts), defense = d3.least(rows, (d) => d.opp);
  tiles.games.set(seasonGames.length, {format: d3.format(",")});
  tiles.offense.set(offense.pts, {format: d3.format(".1f"), note: `points a game · ${offense.team_name}`});
  tiles.defense.set(defense.opp, {format: d3.format(".1f"), note: `allowed a game · ${defense.team_name}`});
  tiles.last.set(day(g.game_date, {month: "short", day: "numeric"}), {note: `${g.away} ${g.away_score} @ ${g.home} ${g.home_score}`});
}
```

```js
// A conference table that stays on the page: on a season change each row glides to its new place
function board() {
  const node = html`<table class="board">
    <thead><tr><th class="l">#</th><th class="l">Team</th><th>W</th><th>L</th><th>Pct</th><th>GB</th><th>Last 10</th><th>Diff</th></tr></thead>
    <tbody></tbody>
  </table>`;
  const tbody = node.querySelector("tbody");
  const td = (content, cls = "") => {
    const c = document.createElement("td");
    c.className = cls;
    c.append(content);
    return c;
  };
  function fill(tr, d, k, dark) {
    const last10 = [...d.form.slice(0, 10)].reverse(), wins = last10.filter((c) => c === "W").length;
    tr.className = k === 5 || k === 9 ? "cut" : "";
    tr.replaceChildren(
      td(String(k + 1), "l rank"),
      td(html`<span class="tname" title=${d.team_name}>${logo(d.team, {dark})}${nickname(d.team_name)}</span>`, "l team"),
      td(String(d.w)), td(String(d.l)), td(winPct(d.pct)),
      td(d.gb ? d.gb.toFixed(1) : "—", "muted"),
      td(html`<span class="dots" title=${`${record(wins, last10.length - wins)} in the last ${last10.length}`}>${last10.map((c) => html`<i class=${c === "W" ? "w" : ""}></i>`)}</span>`),
      td(signed(d.diff), d.diff > 0 ? "pos" : d.diff < 0 ? "neg" : "")
    );
  }
  return {
    node,
    update(rows, dark) {
      const old = new Map(Array.from(tbody.rows, (tr) => [tr.__key, tr]));
      const before = new Map(Array.from(tbody.rows, (tr) => [tr.__key, tr.getBoundingClientRect().top]));
      const next = rows.map((d, k) => {
        const tr = old.get(d.team) ?? Object.assign(document.createElement("tr"), {__key: d.team});
        fill(tr, d, k, dark);
        return tr;
      });
      tbody.replaceChildren(...next);
      if (reduceMotion) return;
      for (const tr of next) {
        const dy = before.has(tr.__key) ? before.get(tr.__key) - tr.getBoundingClientRect().top : 0;
        if (dy) tr.animate([{transform: `translateY(${dy}px)`}, {transform: "none"}], {duration: 600, easing: EASE});
      }
    }
  };
}
const boards = {East: board(), West: board()};
```

```js
for (const c of ["East", "West"]) boards[c].update(standings.filter((d) => d.conference === c), dark);
```

<div class="grid grid-cols-2">
  <div class="card"><h2>Eastern Conference</h2><h3>Top 6 go to the playoffs, 7 to 10 to the play-in</h3>${boards.East.node}</div>
  <div class="card"><h2>Western Conference</h2><h3>Top 6 go to the playoffs, 7 to 10 to the play-in</h3>${boards.West.node}</div>
</div>

<div class="card">
  <h2>Offense and defense</h2>
  <h3>Points scored and allowed per game, dashed lines at the league average. Up and to the right is better</h3>
  ${resize((width) => Plot.plot({
    width,
    height: Math.min(600, width * 0.6),
    inset: 28,
    grid: true,
    x: {label: "Points scored per game →"},
    y: {label: "↑ Points allowed per game", reverse: true},
    marks: [
      Plot.ruleX([d3.mean(standings, (d) => d.pts)], {stroke: "var(--theme-foreground-faint)", strokeDasharray: "4 4"}),
      Plot.ruleY([d3.mean(standings, (d) => d.opp)], {stroke: "var(--theme-foreground-faint)", strokeDasharray: "4 4"}),
      Plot.text(["Scores more, allows less"], {frameAnchor: "top-right", dx: -8, dy: 8, fontSize: 11, fill: "var(--theme-foreground-muted)"}),
      Plot.text(["Scores less, allows more"], {frameAnchor: "bottom-left", dx: 8, dy: -8, fontSize: 11, fill: "var(--theme-foreground-muted)"}),
      Plot.image(standings, {x: "pts", y: "opp", src: (d) => logoUrl(d.team, dark, 80), width: width < 640 ? 24 : 34}),
      Plot.tip(standings, Plot.pointer({
        x: "pts", y: "opp",
        title: (d) => `${d.team_name}\n${record(d.w, d.l)}\n${d.pts.toFixed(1)} scored, ${d.opp.toFixed(1)} allowed\n${signed(d.diff)} per game`
      }))
    ]
  }))}
</div>

## Latest games

Pick a game to replay it, basket by basket.

<div class="days">${d3.groups(latest, (g) => g.game_date).map(([date, list]) => html`<section class="day">
  <h3>${day(date, {weekday: "long", month: "short", day: "numeric"})}</h3>
  <div class="games">${list.map((g) => {
    const awayWon = g.away_score > g.home_score;
    const extra = [g.season_type === "Regular Season" ? "" : g.season_type, g.periods > 4 ? `${g.periods === 5 ? "" : g.periods - 4}OT` : ""].filter(Boolean).join(" · ");
    const side = (abbr, score, won) => html`<div class=${`gteam${won ? " won" : ""}`}>${logo(abbr, {dark, size: 24})}<span class="gabbr">${abbr}</span><span class="gscore">${score}</span></div>`;
    return html`<a class="card game" href=${`./replay?game=${g.game_id}`} title="Replay this game">${side(g.away, g.away_score, awayWon)}${side(g.home, g.home_score, !awayWon)}${extra ? html`<div class="gmeta">${extra}</div>` : ""}</a>`;
  })}</div>
</section>`)}</div>

<style>
/* Tables: logos next to names, wins in the text color, losses faint */
.board .tname { display: inline-flex; align-items: center; gap: 8px; }
.board .logo { flex: none; }
.board tbody tr { will-change: transform; }
.board .dots i.w { background: var(--theme-foreground); }

/* Latest games, grouped by day */
.days { display: grid; gap: 24px; }
.day h3 { margin: 0 0 8px; font: 500 13px var(--sans-serif); color: var(--theme-foreground-muted); }
.games { display: grid; grid-template-columns: repeat(auto-fill, minmax(176px, 1fr)); gap: 12px; }
.game { margin: 0; color: inherit; text-decoration: none; padding: 12px 16px; display: grid; gap: 4px; transition: border-color 150ms; }
.game:hover { border-color: var(--theme-foreground-faint); }
.gteam { display: grid; grid-template-columns: 24px 1fr auto; align-items: center; gap: 8px; font-variant-numeric: tabular-nums; color: var(--theme-foreground-muted); }
.gteam .gabbr { font-size: 13px; }
.gteam .gscore { font-size: 15px; }
.gteam.won { color: var(--theme-foreground); }
.gteam.won .gscore { font-weight: 600; }
.gmeta { margin-top: 4px; font-size: 11px; color: var(--theme-foreground-muted); }

</style>
