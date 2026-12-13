---
title: Standings
toc: false
sql:
  team_games: ./data/team_games.arrow
  games: ./data/games.arrow
---

```js
import {seasonLabel} from "./components/season.js";
import {tile, signed, record, winPct} from "./components/ui.js";
```

# NBA standings

<p class="lede">Every game since 2021-22, from ESPN, refreshed every morning.</p>

```sql id=seasons
select distinct season from team_games order by season desc
```

```js
const seasonInput = Inputs.radio(Array.from(seasons, (d) => d.season), {format: seasonLabel, value: seasons.get(0).season});
const season = Generators.input(seasonInput);
const tiles = {games: tile("Games played"), best: tile("Best record"), diff: tile("Best point differential"), last: tile("Latest game")};
```

<div class="controls"><div class="pills">${seasonInput}</div></div>

<div class="tiles">${Object.values(tiles).map((t) => t.node)}</div>

```sql id=standings
with g as (
    select * from team_games
    where season = ${season} and season_type = 'Regular Season' and not is_cup_final
), t as (
    select
        team, team_name, conference,
        count(*) filter (where is_win)::int as w,
        count(*) filter (where not is_win)::int as l,
        avg(is_win::int) as pct,
        avg(points) as pts,
        avg(opponent_points) as opp,
        avg(points - opponent_points) as diff,
        string_agg(case when is_win then 'W' else 'L' end, '' order by game_date desc, game_id desc) as form
    from g
    group by all
)
select *, (max(w - l) over (partition by conference) - (w - l)) / 2 as gb
from t
order by pct desc, diff desc
```

```sql id=season_games
select count(*)::int as games, max(game_date)::varchar as last_game from games where season = ${season}
```

```sql id=latest
select game_date::varchar as game_date, season_type, away, away_score, home, home_score, periods
from games where season = ${season} order by game_date desc, game_id desc limit 12
```

```js
{
  const rows = Array.from(standings), best = rows[0], top = d3.greatest(rows, (d) => d.diff), g = latest.get(0);
  tiles.games.set(season_games.get(0).games, {format: d3.format(",")});
  tiles.best.set(record(best.w, best.l), {note: `${best.team_name} · ${winPct(best.pct)}`});
  tiles.diff.set(top.diff, {format: (v) => signed(v), note: `${top.team_name}, per game`});
  tiles.last.set(day(g.game_date, false), {note: `${g.away} ${g.away_score} @ ${g.home} ${g.home_score}`});
}
```

```js
const day = (iso, year = true) => new Date(iso + "T12:00").toLocaleDateString("en-US", {month: "short", day: "numeric", year: year ? "numeric" : undefined});
// "Portland Trail Blazers" -> "Blazers", so two conference tables fit side by side (full name on hover)
const nickname = (name) => name.split(" ").at(-1);

function board(conference) {
  const rows = Array.from(standings).filter((d) => d.conference === conference);
  return html`<table class="board">
    <thead><tr>
      <th class="l">#</th><th class="l">Team</th><th>W</th><th>L</th><th>Pct</th><th>GB</th><th>Last 10</th><th>Diff</th>
    </tr></thead>
    <tbody>${rows.map((d, k) => {
      const last10 = [...d.form.slice(0, 10)].reverse();
      const wins = last10.filter((c) => c === "W").length;
      return html`<tr class=${`rise${k === 5 || k === 9 ? " cut" : ""}`} style=${`--i:${k}`}>
        <td class="l rank">${k + 1}</td>
        <td class="l team" title=${d.team_name}>${nickname(d.team_name)}</td>
        <td>${d.w}</td><td>${d.l}</td><td>${winPct(d.pct)}</td>
        <td class="muted">${d.gb ? d.gb.toFixed(1) : "—"}</td>
        <td><span class="dots" title=${`${record(wins, last10.length - wins)} in the last ${last10.length}`}>${last10.map((c) => html`<i class=${c === "W" ? "w" : ""}></i>`)}</span></td>
        <td class=${d.diff > 0 ? "pos" : d.diff < 0 ? "neg" : ""}>${signed(d.diff)}</td>
      </tr>`;
    })}</tbody>
  </table>`;
}
```

<div class="grid grid-cols-2">
  <div class="card"><h2>Eastern Conference</h2><h3>Top 6 go to the playoffs, 7 to 10 to the play-in</h3>${board("East")}</div>
  <div class="card"><h2>Western Conference</h2><h3>Top 6 go to the playoffs, 7 to 10 to the play-in</h3>${board("West")}</div>
</div>

<div class="card">
  <h2>Offense and defense</h2>
  <h3>Points scored and allowed per game. Up and right is better; color is the point differential.</h3>
  ${resize((width) => Plot.plot({
    width,
    height: Math.min(560, width * 0.6),
    inset: 20,
    grid: true,
    x: {label: "Points scored per game →"},
    y: {label: "↑ Points allowed per game", reverse: true},
    marks: [
      Plot.ruleX([d3.mean(standings, (d) => d.pts)], {stroke: "var(--theme-foreground-faint)", strokeDasharray: "4 4"}),
      Plot.ruleY([d3.mean(standings, (d) => d.opp)], {stroke: "var(--theme-foreground-faint)", strokeDasharray: "4 4"}),
      Plot.dot(standings, {x: "pts", y: "opp", r: 6, fill: (d) => (d.diff >= 0 ? "var(--hot)" : "var(--cold)"), fillOpacity: (d) => 0.35 + Math.min(1, Math.abs(d.diff) / 10) * 0.65, stroke: "var(--theme-background-alt)", strokeWidth: 1.5}),
      Plot.text(standings, {x: "pts", y: "opp", text: "team", dy: -12, fontSize: 10, fill: "var(--theme-foreground-muted)"}),
      Plot.tip(standings, Plot.pointer({
        x: "pts", y: "opp",
        title: (d) => `${d.team_name}\n${record(d.w, d.l)}\n${d.pts.toFixed(1)} scored, ${d.opp.toFixed(1)} allowed\n${signed(d.diff)} per game`
      }))
    ]
  }))}
</div>

## Latest games

<div class="games">${Array.from(latest, (g, k) => {
  const awayWon = g.away_score > g.home_score;
  return html`<div class="card game rise" style=${`--i:${k}`}>
    <div class="gmeta">${day(g.game_date)}${g.season_type === "Regular Season" ? "" : ` · ${g.season_type}`}${g.periods > 4 ? ` · ${g.periods === 5 ? "" : g.periods - 4}OT` : ""}</div>
    <div class=${`gteam${awayWon ? " won" : ""}`}><span class="abbr">${g.away}</span><span>${g.away_score}</span></div>
    <div class=${`gteam${awayWon ? "" : " won"}`}><span class="abbr">${g.home}</span><span>${g.home_score}</span></div>
  </div>`;
})}</div>

<style>
.games { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 0.75rem; }
.game { margin: 0; padding: 0.75rem 0.9rem; transition: border-color 150ms; }
.game:hover { border-color: var(--theme-foreground-faint); }
.gmeta { font-size: 11px; color: var(--theme-foreground-muted); margin-bottom: 0.4rem; }
.gteam { display: flex; justify-content: space-between; align-items: center; font-variant-numeric: tabular-nums; color: var(--theme-foreground-muted); padding: 0.1rem 0; }
.gteam.won { color: var(--theme-foreground); font-weight: 700; }
</style>
