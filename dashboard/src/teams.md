---
title: Teams
toc: false
sql:
  team_games: ./data/team_games.arrow
---

```js
import {seasonLabel} from "./components/season.js";
import {tile, signed, record, winPct} from "./components/ui.js";
```

# Teams

<p class="lede">One team's seasons, and its season game by game.</p>

```sql id=teams
select distinct team, team_name, conference, division from team_games order by team_name
```

```js
const teamInput = Inputs.select(Array.from(teams), {format: (d) => d.team_name, width: 260});
const teamRow = Generators.input(teamInput);
const tiles = {record: tile("Record"), diff: tile("Point differential"), split: tile("Home · away"), streak: tile("Streak")};
```

```js
const team = teamRow.team;
```

```sql id=by_season
select season, count(*) filter (where is_win)::int as w, count(*) filter (where not is_win)::int as l, avg(is_win::int) as pct
from team_games
where team = ${team} and season_type = 'Regular Season' and not is_cup_final
group by season order by season
```

```js
const seasonInput = Inputs.radio(Array.from(by_season, (d) => d.season).reverse(), {format: seasonLabel, value: by_season.get(by_season.numRows - 1).season});
const season = Generators.input(seasonInput);
```

<div class="controls">${teamInput}<div class="pills">${seasonInput}</div></div>

<h2 class="chart-title">${teamRow.team_name}</h2>
<p class="muted" style="margin-top: 0.25rem">${teamRow.conference}ern Conference · ${teamRow.division} division · ${seasonLabel(season)} regular season</p>

<div class="tiles">${Object.values(tiles).map((t) => t.node)}</div>

```sql id=log
select
    row_number() over (order by game_date, game_id)::int as game,
    game_date::varchar as game_date, season_type, is_cup_final, opponent, is_home, points, opponent_points, is_win,
    sum(case when is_win then 1 else -1 end) over (
        partition by season_type order by game_date, game_id rows between unbounded preceding and current row
    )::int as over_500
from team_games
where team = ${team} and season = ${season}
order by game_date, game_id
```

```sql id=ranks
with t as (
    select team, conference, avg(is_win::int) as pct, avg(points - opponent_points) as diff
    from team_games
    where season = ${season} and season_type = 'Regular Season' and not is_cup_final
    group by all
)
select team, row_number() over (partition by conference order by pct desc, diff desc)::int as rank from t
```

```js
const games = Array.from(log);
const regular = games.filter((d) => d.season_type === "Regular Season" && !d.is_cup_final);
{
  const w = regular.filter((d) => d.is_win).length, l = regular.length - w;
  const rank = Array.from(ranks).find((d) => d.team === team)?.rank;
  const ord = (n) => n + (n > 3 && n < 21 ? "th" : {1: "st", 2: "nd", 3: "rd"}[n % 10] ?? "th");
  tiles.record.set(record(w, l), {note: `${winPct(w / regular.length)}${rank ? ` · ${ord(rank)} in the ${teamRow.conference}` : ""}`});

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
