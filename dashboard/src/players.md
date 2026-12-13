---
title: Player leaders
toc: false
sql:
  player_seasons: ./data/player_seasons.parquet
---

```js
import {seasonLabel} from "./components/season.js";
```

# Player leaders

Regular season, per game. Team is the player's last team that season.

```sql id=seasons
select distinct season from player_seasons order by season desc
```

```js
const season = view(Inputs.select(Array.from(seasons, (d) => d.season), {label: "Season", format: seasonLabel}));
const stats = new Map([
  ["Points", "ppg"], ["Rebounds", "rpg"], ["Assists", "apg"], ["Steals", "spg"], ["Blocks", "bpg"],
  ["Minutes", "mpg"], ["Field goal %", "fg_pct"], ["3-point %", "fg3_pct"], ["Free throw %", "ft_pct"]
]);
const stat = view(Inputs.select(stats, {label: "Stat"}));
```

```sql id=most_games
select max(games)::int as games from player_seasons where season = ${season}
```

```js
// default: half the games of the season so far, so a season under way still has leaders
const minGames = view(Inputs.range([1, 82], {label: "Minimum games", step: 1, value: Math.ceil(most_games.get(0).games / 2)}));
```

```sql id=players
select * from player_seasons where season = ${season} and games >= ${minGames}
```

```js
const top = Array.from(players).filter((d) => d[stat] != null).sort((a, b) => b[stat] - a[stat]).slice(0, 20);
```

<div class="card">

```js
display(Plot.plot({
  title: `Top 20, ${seasonLabel(season)}`,
  marginLeft: 170,
  marginRight: 70,
  x: {grid: true, label: [...stats].find(([, v]) => v === stat)[0]},
  y: {label: null},
  marks: [
    Plot.barX(top, {x: stat, y: "player", sort: {y: "-x"}, fill: "var(--theme-foreground-focus)", tip: true}),
    Plot.text(top, {x: stat, y: "player", text: (d) => `${d[stat]} · ${d.team}`, dx: 4, textAnchor: "start"})
  ]
}))
```

</div>

```js
const search = view(Inputs.search(players, {placeholder: "Search players…"}));
```

```js
display(Inputs.table(search, {
  columns: ["player", "team", "games", "mpg", "ppg", "rpg", "apg", "spg", "bpg", "fg_pct", "fg3_pct", "ft_pct"],
  header: {player: "Player", team: "Team", games: "G", mpg: "Min", ppg: "Pts", rpg: "Reb", apg: "Ast", spg: "Stl", bpg: "Blk", fg_pct: "FG%", fg3_pct: "3P%", ft_pct: "FT%"},
  sort: stat,
  reverse: true,
  select: false
}))
```
