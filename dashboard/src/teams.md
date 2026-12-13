---
title: Teams
toc: false
sql:
  team_games: ./data/team_games.parquet
---

```js
import {seasonLabel} from "./components/season.js";
```

# Teams

```sql id=teams
select distinct team, team_name from team_games order by team_name
```

```js
const team = view(Inputs.select(new Map(Array.from(teams, (d) => [d.team_name, d.team])), {label: "Team"}));
```

```sql id=by_season
select season, count(*) filter (where is_win)::int as w, count(*)::int as games, avg(is_win::int) as pct
from team_games
where team = ${team} and season_type = 'Regular Season' and not is_cup_final
group by season order by season
```

<div class="grid grid-cols-2">
<div class="card">

```js
display(Plot.plot({
  title: "Regular-season win %",
  y: {domain: [0, 100], grid: true, percent: true, label: "win %"},
  x: {label: null, tickFormat: seasonLabel},
  marks: [
    Plot.barY(by_season, {x: "season", y: "pct", fill: "var(--theme-foreground-focus)", tip: {format: {x: seasonLabel}}}),
    Plot.ruleY([0.5], {strokeDasharray: "4 4"})
  ]
}))
```

</div>
<div class="card">

```js
const season = view(Inputs.select(Array.from(by_season, (d) => d.season).reverse(), {label: "Season", format: seasonLabel}));
```

```sql id=log
select
    row_number() over (order by game_date, game_id)::int as game,
    game_date::varchar as game_date, season_type, opponent, is_home, points, opponent_points, is_win,
    sum(case when is_win then 1 else -1 end) over (
        partition by season_type order by game_date, game_id rows between unbounded preceding and current row
    )::int as over_500
from team_games
where team = ${team} and season = ${season}
order by game_date, game_id
```

```js
display(Plot.plot({
  title: "Games over .500 through the season",
  y: {grid: true, label: "wins − losses"},
  x: {label: "game"},
  color: {legend: true},
  marks: [
    Plot.ruleY([0]),
    Plot.line(log, {x: "game", y: "over_500", stroke: "season_type", tip: true})
  ]
}))
```

</div>
</div>

## Game log

```js
display(Inputs.table(log, {
  columns: ["game_date", "season_type", "is_home", "opponent", "points", "opponent_points", "is_win"],
  header: {game_date: "Date", season_type: "Type", is_home: "", opponent: "Opponent", points: "Pts", opponent_points: "Opp", is_win: "Result"},
  format: {
    is_home: (h) => (h ? "vs" : "@"),
    is_win: (w) => (w ? "W" : "L")
  },
  rows: 20,
  select: false
}))
```
