---
title: Standings
toc: false
sql:
  team_games: ./data/team_games.parquet
  games: ./data/games.parquet
---

```js
import {seasonLabel} from "./components/season.js";
```

```sql id=totals
select count(*)::int as games, count(distinct season)::int as seasons, max(game_date)::varchar as last_game from games
```

# NBA standings

Every game since 2021-22, from ESPN, refreshed every morning.

<div class="grid grid-cols-3">
  <div class="card"><h2>Games</h2><span class="big">${totals.get(0).games.toLocaleString("en-US")}</span></div>
  <div class="card"><h2>Seasons</h2><span class="big">${totals.get(0).seasons}</span></div>
  <div class="card"><h2>Last game</h2><span class="big">${totals.get(0).last_game}</span></div>
</div>

```sql id=seasons
select distinct season from team_games order by season desc
```

```js
const season = view(Inputs.select(Array.from(seasons, (d) => d.season), {label: "Season", format: seasonLabel}));
```

```sql id=standings
select
    team, team_name, conference,
    count(*) filter (where is_win)::int as w,
    count(*) filter (where not is_win)::int as l,
    avg(is_win::int) as pct,
    avg(points) as pts,
    avg(opponent_points) as opp,
    avg(points - opponent_points) as diff
from team_games
where season = ${season} and season_type = 'Regular Season' and not is_cup_final
group by all
order by pct desc, diff desc
```

```js
const columns = ["team_name", "w", "l", "pct", "pts", "opp", "diff"];
const header = {team_name: "Team", w: "W", l: "L", pct: "Win %", pts: "Pts", opp: "Opp", diff: "Diff"};
const format = {pct: (x) => x.toFixed(3).replace(/^0/, ""), pts: (x) => x.toFixed(1), opp: (x) => x.toFixed(1), diff: (x) => (x > 0 ? "+" : "") + x.toFixed(1)};
const conference = (c) => Inputs.table(Array.from(standings).filter((d) => d.conference === c), {columns, header, format, rows: 16, layout: "auto", select: false});
```

<div class="grid grid-cols-2">
  <div class="card"><h2>East</h2>${conference("East")}</div>
  <div class="card"><h2>West</h2>${conference("West")}</div>
</div>

<div class="card">

```js
display(Plot.plot({
  title: "Average point differential per game",
  marginLeft: 50,
  height: 600,
  x: {grid: true, label: "points per game"},
  y: {label: null},
  color: {type: "diverging", scheme: "RdBu"},
  marks: [
    Plot.barX(standings, {x: "diff", y: "team", fill: "diff", sort: {y: "-x"}, tip: true}),
    Plot.ruleX([0])
  ]
}))
```

</div>

## Latest games

```sql id=latest
select game_date::varchar as game_date, season_type, away, away_score, home, home_score, periods
from games where season = ${season} order by game_date desc, game_id desc limit 15
```

```js
display(Inputs.table(latest, {
  header: {game_date: "Date", season_type: "Type", away: "Away", away_score: "", home: "Home", home_score: "", periods: "Periods"},
  select: false
}))
```
