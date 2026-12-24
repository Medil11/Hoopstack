---
title: Player leaders
toc: false
---

```js
import {seasonLabel, giantSeason} from "./components/season.js";
import {tween, headshotUrl} from "./components/ui.js";
import {hero} from "./components/hero.js";

const top3 = hero({kicker: "Player leaders · regular season, per game", lede: "Team is the player's last team that season."});
```

```js
// plain JS over the Arrow file: no database engine to download first
const playerSeasons = Array.from(await FileAttachment("data/player_seasons.arrow").arrow(), (r) => r.toJSON());
const seasons = Array.from(new Set(playerSeasons.map((d) => d.season))).sort((a, b) => b - a);
```

<div class="hero-slot">${top3.node}</div>

```js
const stats = new Map([
  ["Points", "ppg"], ["Rebounds", "rpg"], ["Assists", "apg"], ["Steals", "spg"], ["Blocks", "bpg"],
  ["Minutes", "mpg"], ["Field goal %", "fg_pct"], ["3-point %", "fg3_pct"], ["Free throw %", "ft_pct"]
]);
const statName = (key) => [...stats].find(([, v]) => v === key)[0];
const isPct = (key) => key.endsWith("_pct");
const fmt = (key) => (isPct(key) ? (v) => `${v.toFixed(1)}%` : (v) => v.toFixed(1));

const seasonInput = Inputs.radio(seasons, {format: seasonLabel, value: seasons[0]});
const season = Generators.input(seasonInput);
const statInput = Inputs.radio(stats, {value: "ppg"});
const stat = Generators.input(statInput);

// The leaderboard stays on the page and animates to each new selection
const N = 20;
const rows = Array.from({length: N}, (_, k) => {
  const name = html`<a class="pname plink"></a>`, team = html`<span class="abbr"></span>`;
  const fill = html`<span></span>`, value = html`<span class="pval"></span>`;
  const node = html`<div class="lrow"><span class="rank">${k + 1}</span><span class="who">${team}${name}</span><span class="bar">${fill}</span>${value}</div>`;
  return {node, name, team, fill, value};
});
```

<div class="controls"><div class="pills">${seasonInput}</div></div>
<div class="controls"><div class="pills">${statInput}</div>${minGamesInput}</div>

```js
// default: half the games of the season so far, so a season under way still has leaders
const mostGames = d3.max(playerSeasons, (d) => (d.season === season ? d.games : 0));
const minGamesInput = Inputs.range([1, 82], {label: "Min. games", step: 1, value: Math.ceil(mostGames / 2)});
minGamesInput.classList.add("labeled");
const minGames = Generators.input(minGamesInput);
```

```js
const players = playerSeasons.filter((d) => d.season === season && d.games >= minGames);
const top = players.filter((d) => d[stat] != null).sort((a, b) => b[stat] - a[stat]).slice(0, N);
```

<div class="card">
  <h2 class="chart-title">${statName(stat)} per game, top ${N}</h2>
  <h3>${seasonLabel(season)} · at least ${minGames} games · ${players.length.toLocaleString("en-US")} players qualify</h3>
  <div class="leaders">${rows.map((r) => r.node)}</div>
</div>

```js
{
  const f = fmt(stat), max = top.length ? top[0][stat] : 1;
  const ord = ["1st", "2nd", "3rd"], lead = season === seasons[0] ? "leads" : "led";
  top3.set({
    title: top.length ? `${top[0].player} ${lead} the league in ${statName(stat).toLowerCase()}` : "No player qualifies yet",
    giant: giantSeason(season),
    cards: top.slice(0, 3).map((d, k) => ({src: headshotUrl(d.athlete_id), round: true, label: `${ord[k]} · ${d.team}`, name: d.player, value: f(d[stat]), sub: `${d.games} games`}))
  });
  rows.forEach((r, k) => {
    const d = top[k];
    r.node.style.display = d ? "" : "none";
    if (!d) return;
    r.name.textContent = d.player;
    r.name.href = `./player?id=${d.athlete_id}`;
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
