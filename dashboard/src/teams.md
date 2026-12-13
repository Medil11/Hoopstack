---
title: Teams
toc: false
---

```js
import {seasonLabel, giantSeason} from "./components/season.js";
import {tile, signed, record, winPct, logoUrl} from "./components/ui.js";
import {hero} from "./components/hero.js";

const banner = hero({kicker: "Teams · one team's seasons, and its season game by game"});
```

```js
// plain JS over the Arrow file: no database engine to download first
const teamGames = Array.from(await FileAttachment("data/team_games.arrow").arrow(), (r) => r.toJSON());
const teams = d3.rollups(teamGames, (v) => v[0], (d) => d.team).map(([, d]) => d).sort((a, b) => a.team_name.localeCompare(b.team_name));
const regularOnly = (d) => d.season_type === "Regular Season" && !d.is_cup_final;
const ord = (n) => n + (n > 3 && n < 21 ? "th" : {1: "st", 2: "nd", 3: "rd"}[n % 10] ?? "th");
```

<div class="hero-slot">${banner.node}</div>

```js
const teamInput = Inputs.select(teams, {format: (d) => d.team_name, width: 260});
const teamRow = Generators.input(teamInput);
const tiles = {diff: tile("Point differential"), split: tile("Home · away"), streak: tile("Streak")};
```

```js
const team = teamRow.team;
const by_season = d3.rollups(teamGames.filter((d) => d.team === team && regularOnly(d)), (v) => {
  const w = v.filter((d) => d.is_win).length;
  return {w, l: v.length - w, pct: w / v.length};
}, (d) => d.season).map(([season, d]) => ({season, ...d})).sort((a, b) => a.season - b.season);
```

```js
const seasonInput = Inputs.radio(by_season.map((d) => d.season).reverse(), {format: seasonLabel, value: by_season.at(-1).season});
const season = Generators.input(seasonInput);
```

<div class="controls">${teamInput}<div class="pills">${seasonInput}</div></div>

<div class="tiles">${Object.values(tiles).map((t) => t.node)}</div>

```js
// the season game by game; over_500 = wins minus losses so far, counted apart for the regular season and the postseason
const log = (() => {
  const g = teamGames.filter((d) => d.team === team && d.season === season).sort((a, b) => d3.ascending(a.game_date, b.game_date) || d3.ascending(a.game_id, b.game_id));
  const run = new Map();
  return g.map((d, k) => {
    run.set(d.season_type, (run.get(d.season_type) ?? 0) + (d.is_win ? 1 : -1));
    return {...d, game: k + 1, over_500: run.get(d.season_type)};
  });
})();
// conference rank: win %, then point differential
const rank = (() => {
  const rows = d3.rollups(teamGames.filter((d) => d.season === season && regularOnly(d)), (v) => ({
    conference: v[0].conference, pct: d3.mean(v, (d) => d.is_win), diff: d3.mean(v, (d) => d.points - d.opponent_points)
  }), (d) => d.team).map(([team, d]) => ({team, ...d})).filter((d) => d.conference === teamRow.conference);
  return rows.sort((a, b) => b.pct - a.pct || b.diff - a.diff).findIndex((d) => d.team === team) + 1;
})();
```

```js
const games = log;
const regular = games.filter((d) => d.season_type === "Regular Season" && !d.is_cup_final);
{
  const w = regular.filter((d) => d.is_win).length, l = regular.length - w;
  banner.set({
    title: teamRow.team_name,
    giant: giantSeason(season),
    cards: [{
      src: logoUrl(team, false, 144), label: `${teamRow.conference}ern Conference · ${teamRow.division}`,
      name: rank ? `${ord(rank)} in the ${teamRow.conference}` : "Regular season", value: record(w, l),
      sub: regular.length ? `${winPct(w / regular.length)} · regular season` : "No regular-season game yet"
    }]
  });

  const pts = d3.mean(regular, (d) => d.points), opp = d3.mean(regular, (d) => d.opponent_points);
  tiles.diff.set(pts - opp, {format: (v) => signed(v), note: `${pts.toFixed(1)} scored, ${opp.toFixed(1)} allowed`});

  const split = (home) => {
    const g = regular.filter((d) => d.is_home === home), won = g.filter((d) => d.is_win).length;
    return record(won, g.length - won);
  };
  tiles.split.set(`${split(true)} · ${split(false)}`, {note: "Home, then away"});

  const last = games.at(-1);
  let n = 0;
  for (let k = games.length - 1; k >= 0 && games[k].is_win === last.is_win; --k) ++n;
  const last10 = regular.slice(-10), won10 = last10.filter((d) => d.is_win).length;
  tiles.streak.set(`${last.is_win ? "W" : "L"}${n}`, {note: `Last 10 regular-season games: ${record(won10, last10.length - won10)}`});
}
```

<div class="grid grid-cols-2">
  <div class="card">
    <h2>Win % by season</h2>
    <h3>Regular season; ${seasonLabel(season)} highlighted</h3>
    ${resize((width) => Plot.plot({
      width,
      height: 280,
      marginTop: 24,
      y: {domain: [0, 100], grid: true, percent: true, label: "win %"},
      x: {label: null, tickFormat: seasonLabel},
      marks: [
        Plot.barY(by_season, {x: "season", y: "pct", rx: 4, insetLeft: 6, insetRight: 6, fill: (d) => (d.season === season ? "var(--theme-foreground-focus)" : "var(--theme-foreground-faint)")}),
        Plot.text(by_season, {x: "season", y: "pct", text: (d) => record(d.w, d.l), dy: -8, fontSize: 11, fill: "var(--theme-foreground-muted)"}),
        Plot.ruleY([0.5], {strokeDasharray: "4 4", stroke: "var(--theme-foreground-muted)"}),
        Plot.tip(by_season, Plot.pointerX({x: "season", y: "pct", title: (d) => `${seasonLabel(d.season)}\n${record(d.w, d.l)} · ${winPct(d.pct)}`}))
      ]
    }))}
  </div>
  <div class="card">
    <h2>Games over .500</h2>
    <h3>Wins minus losses through the regular season, game by game</h3>
    ${resize((width) => Plot.plot({
      width,
      height: 280,
      y: {grid: true, label: "wins − losses"},
      x: {label: "game →"},
      marks: [
        Plot.differenceY(regular, {x: "game", y: "over_500", positiveFill: "var(--hot)", negativeFill: "var(--cold)", fillOpacity: 0.3, curve: "step"}),
        Plot.ruleY([0], {stroke: "var(--theme-foreground-muted)"}),
        Plot.tip(regular, Plot.pointerX({x: "game", y: "over_500", title: (d) => `Game ${d.game}, ${d.game_date}\n${d.is_home ? "vs" : "@"} ${d.opponent} ${d.points}–${d.opponent_points}\n${signed(d.over_500, 0)} over .500`}))
      ]
    }))}
  </div>
</div>

<div class="card">
  <h2>Every game</h2>
  <h3>Final margin, ${games.length} games${games.length > regular.length ? ", play-in, playoffs and Cup final included" : ""}</h3>
  ${resize((width) => {
    const firstPost = games.find((d) => d.season_type !== "Regular Season");
    return Plot.plot({
      width,
      height: 220,
      y: {grid: true, label: "margin"},
      x: {label: "game →"},
      marks: [
        Plot.rectY(games, {x: "game", interval: 1, y: (d) => d.points - d.opponent_points, inset: 0.75, rx: 2, fill: (d) => (d.is_win ? "var(--hot)" : "var(--cold)")}),
        Plot.ruleY([0], {stroke: "var(--theme-foreground-muted)"}),
        firstPost ? Plot.ruleX([firstPost.game], {strokeDasharray: "4 4", stroke: "var(--theme-foreground-muted)"}) : null,
        firstPost ? Plot.text([firstPost], {x: "game", frameAnchor: "top", text: () => "Postseason →", textAnchor: "start", dx: 4, fill: "var(--theme-foreground-muted)"}) : null,
        Plot.tip(games, Plot.pointerX({x: (d) => d.game + 0.5, y: (d) => d.points - d.opponent_points, title: (d) => `${d.game_date} · ${d.season_type}\n${d.is_home ? "vs" : "@"} ${d.opponent}: ${d.is_win ? "W" : "L"} ${d.points}–${d.opponent_points}`}))
      ]
    });
  })}
</div>

## Game log

```js
display(Inputs.table(games.toReversed(), {
  columns: ["game_date", "is_home", "opponent", "is_win", "points", "season_type"],
  header: {game_date: "Date", is_home: "", opponent: "Opponent", is_win: "Result", points: "Score", season_type: "Type"},
  format: {
    is_home: (h) => (h ? "vs" : "@"),
    is_win: (w) => html`<span class=${`wl ${w ? "w" : "l"}`}>${w ? "W" : "L"}</span>`,
    points: (p, k, data) => `${p}–${data[k].opponent_points}`
  },
  width: {game_date: 110, is_home: 40, is_win: 70, points: 90},
  align: {points: "left"},
  rows: 20,
  select: false
}))
```
