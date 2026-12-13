---
title: Player leaders
toc: false
sql:
  player_seasons: ./data/player_seasons.arrow
---

```js
import {seasonLabel} from "./components/season.js";
import {tile, tween} from "./components/ui.js";
```

# Player leaders

<p class="lede">Regular season, per game. Team is the player's last team that season.</p>

```sql id=seasons
select distinct season from player_seasons order by season desc
```

```js
const stats = new Map([
  ["Points", "ppg"], ["Rebounds", "rpg"], ["Assists", "apg"], ["Steals", "spg"], ["Blocks", "bpg"],
  ["Minutes", "mpg"], ["Field goal %", "fg_pct"], ["3-point %", "fg3_pct"], ["Free throw %", "ft_pct"]
]);
const statName = (key) => [...stats].find(([, v]) => v === key)[0];
const isPct = (key) => key.endsWith("_pct");
const fmt = (key) => (isPct(key) ? (v) => `${v.toFixed(1)}%` : (v) => v.toFixed(1));

const seasonInput = Inputs.radio(Array.from(seasons, (d) => d.season), {format: seasonLabel, value: seasons.get(0).season});
const season = Generators.input(seasonInput);
const statInput = Inputs.radio(stats, {value: "ppg"});
const stat = Generators.input(statInput);

// The podium and the leaderboard stay on the page and animate to each new selection
const podium = ["Leader", "Second", "Third"].map(tile);
const N = 20;
const rows = Array.from({length: N}, (_, k) => {
  const name = html`<span class="pname"></span>`, team = html`<span class="abbr"></span>`;
  const fill = html`<span></span>`, value = html`<span class="pval"></span>`;
  const node = html`<div class="lrow"><span class="rank">${k + 1}</span><span class="who">${team}${name}</span><span class="bar">${fill}</span>${value}</div>`;
  return {node, name, team, fill, value};
});
```

<div class="controls"><div class="pills">${seasonInput}</div></div>
<div class="controls"><div class="pills">${statInput}</div>${minGamesInput}</div>

```sql id=most_games
select max(games)::int as games from player_seasons where season = ${season}
```

```js
// default: half the games of the season so far, so a season under way still has leaders
const minGamesInput = Inputs.range([1, 82], {label: "Min. games", step: 1, value: Math.ceil(most_games.get(0).games / 2)});
minGamesInput.classList.add("labeled");
const minGames = Generators.input(minGamesInput);
```

```sql id=players
select * from player_seasons where season = ${season} and games >= ${minGames}
```

```js
const top = Array.from(players).filter((d) => d[stat] != null).sort((a, b) => b[stat] - a[stat]).slice(0, N);
```

<div class="tiles">${podium.map((t) => t.node)}</div>

<div class="card">
  <h2 class="chart-title">${statName(stat)} per game, top ${N}</h2>
  <h3>${seasonLabel(season)} · at least ${minGames} games · ${players.numRows.toLocaleString("en-US")} players qualify</h3>
  <div class="leaders">${rows.map((r) => r.node)}</div>
</div>

```js
{
  const f = fmt(stat), max = top.length ? top[0][stat] : 1;
  podium.forEach((t, k) => {
    const d = top[k];
    t.set(d ? d[stat] : null, {format: f, label: d ? `${k + 1}. ${d.player}` : "—", note: d ? `${d.team} · ${d.games} games` : ""});
  });
  rows.forEach((r, k) => {
    const d = top[k];
    r.node.style.display = d ? "" : "none";
    if (!d) return;
    r.name.textContent = d.player;
    r.team.textContent = d.team;
    r.fill.style.width = `${(100 * d[stat]) / max}%`;
    tween(r.value, d[stat], f);
  });
}
```

## Every qualifying player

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

<style>
.controls + .controls { margin-top: 0; }
.leaders { display: grid; gap: 0.35rem; margin-top: 1rem; }
.lrow { display: grid; grid-template-columns: 1.5rem minmax(10rem, 16rem) 1fr 4rem; align-items: center; gap: 0.75rem; font-size: 13px; padding: 0.2rem 0; }
.lrow .who { display: flex; align-items: center; min-width: 0; }
.lrow .pname { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.lrow .pval { text-align: right; font-weight: 600; font-variant-numeric: tabular-nums; }
.lrow:first-child .bar > span { background: var(--hot); }
</style>
