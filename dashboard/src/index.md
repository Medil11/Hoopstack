---
title: Standings
toc: false
sql:
  team_games: ./data/team_games.arrow
  games: ./data/games.arrow
---

```js
import {seasonLabel} from "./components/season.js";
import {tile, signed, record, winPct, logo, logoUrl} from "./components/ui.js";

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const EASE = "cubic-bezier(0.2, 0.7, 0.2, 1)";
const day = (iso, opts = {month: "short", day: "numeric", year: "numeric"}) => new Date(iso + "T12:00").toLocaleDateString("en-US", opts);
// "Portland Trail Blazers" -> "Blazers", so two conference tables fit side by side (full name on hover)
const nickname = (name) => name.split(" ").at(-1);
// a quick fade and rise when content is swapped in place
const settle = (el) => reduceMotion || el.animate([{opacity: 0, transform: "translateY(4px)"}, {opacity: 1, transform: "none"}], {duration: 400, easing: EASE});
```

```sql id=seasons
select distinct season from team_games order by season desc
```

```js
// The hero stays on the page; a season change swaps its text and logos in place
function leaderCard(conference) {
  const img = html`<img alt="" width="72" height="72">`, name = html`<b></b>`, rec = html`<span class="hero-rec"></span>`, sub = html`<span class="hero-sub"></span>`;
  const node = html`<div class="hero-card"><span class="hero-logo">${img}</span><div class="hero-team"><span class="hero-conf">${conference} · 1st</span>${name}${rec}${sub}</div></div>`;
  return {
    node,
    set(d) {
      img.src = logoUrl(d.team, false, 144);
      node.title = d.team_name;
      name.textContent = d.team_name;
      rec.textContent = record(d.w, d.l);
      sub.textContent = `${winPct(d.pct)} · ${signed(d.diff)} per game`;
      settle(node);
    }
  };
}
const leaders = {East: leaderCard("East"), West: leaderCard("West")};
const heroTitle = html`<h1 class="hero-title"></h1>`;
const heroSeason = html`<div class="hero-season" aria-hidden="true"></div>`;

const seasonInput = Inputs.radio(Array.from(seasons, (d) => d.season), {format: seasonLabel, value: seasons.get(0).season});
const season = Generators.input(seasonInput);
const tiles = {games: tile("Games played"), offense: tile("Best offense"), defense: tile("Best defense"), last: tile("Latest game")};
```

<section class="hero">
  ${heroSeason}
  <div class="hero-text">
    <p class="hero-kicker">NBA standings · every game since 2021-22, refreshed every morning</p>
    ${heroTitle}
  </div>
  <div class="hero-cards">${leaders.East.node}${leaders.West.node}</div>
</section>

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
  const rows = Array.from(standings), g = latest.get(0);
  const top = (conference) => rows.find((d) => d.conference === conference);
  const [east, west] = [top("East"), top("West")];
  const lead = season === seasons.get(0).season ? "lead" : "led";
  heroTitle.textContent = `The ${nickname(east.team_name)} ${lead} the East, the ${nickname(west.team_name)} the West`;
  heroSeason.textContent = seasonLabel(season).replace("-", "–");
  settle(heroTitle);
  leaders.East.set(east);
  leaders.West.set(west);
  const offense = d3.greatest(rows, (d) => d.pts), defense = d3.least(rows, (d) => d.opp);
  tiles.games.set(season_games.get(0).games, {format: d3.format(",")});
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
for (const c of ["East", "West"]) boards[c].update(Array.from(standings).filter((d) => d.conference === c), dark);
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

<div class="days">${d3.groups(Array.from(latest), (g) => g.game_date).map(([date, list]) => html`<section class="day">
  <h3>${day(date, {weekday: "long", month: "short", day: "numeric"})}</h3>
  <div class="games">${list.map((g) => {
    const awayWon = g.away_score > g.home_score;
    const extra = [g.season_type === "Regular Season" ? "" : g.season_type, g.periods > 4 ? `${g.periods === 5 ? "" : g.periods - 4}OT` : ""].filter(Boolean).join(" · ");
    const side = (abbr, score, won) => html`<div class=${`gteam${won ? " won" : ""}`}>${logo(abbr, {dark, size: 24})}<span class="gabbr">${abbr}</span><span class="gscore">${score}</span></div>`;
    return html`<div class="card game">${side(g.away, g.away_score, awayWon)}${side(g.home, g.home_score, !awayWon)}${extra ? html`<div class="gmeta">${extra}</div>` : ""}</div>`;
  })}</div>
</section>`)}</div>

<style>
/* Hero: a quiet sky with the season set huge along its bottom edge, the two conference leaders on the right */
.hero {
  position: relative; overflow: hidden; display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); align-items: start; gap: 32px;
  min-height: 440px; margin: 8px 0 24px; padding: 40px; border-radius: 20px; color: #1b1f26; font-family: var(--sans-serif);
  background: linear-gradient(180deg, #b9cfe8 0%, #d4e1ef 40%, #e9eef3 72%, #f2efe9 100%);
  animation: hero-in 700ms cubic-bezier(0.2, 0.7, 0.2, 1) both;
}
@keyframes hero-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
.hero-season {
  position: absolute; left: 28px; right: 0; bottom: -0.16em; z-index: 0; pointer-events: none; white-space: nowrap;
  font: 600 clamp(112px, 17vw, 248px)/1 var(--sans-serif); letter-spacing: -0.05em; color: #fff; font-variant-numeric: tabular-nums;
}
.hero-text, .hero-cards { position: relative; z-index: 1; }
.hero-kicker { margin: 0 0 16px; font-size: 13px; color: #4a5462; }
.hero .hero-title { margin: 0; max-width: 520px; font: 500 clamp(32px, 3.6vw, 48px)/1.1 var(--serif); letter-spacing: -0.01em; color: #1b1f26; }
.hero-cards { display: grid; gap: 12px; justify-items: end; }
.hero-card {
  display: grid; grid-template-columns: 72px minmax(0, 1fr); align-items: center; gap: 20px; width: min(100%, 360px);
  padding: 20px; border-radius: 16px; background: rgba(255, 255, 255, 0.86); box-shadow: 0 8px 24px rgba(28, 40, 60, 0.08);
}
.hero-logo img { display: block; width: 72px; height: 72px; object-fit: contain; }
.hero-team { display: flex; flex-direction: column; min-width: 0; }
.hero-team b { font-weight: 500; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hero-conf, .hero-sub { font-size: 12px; color: #5b6573; font-variant-numeric: tabular-nums; }
.hero-rec { font: 600 36px/1.1 var(--sans-serif); letter-spacing: -0.02em; font-variant-numeric: tabular-nums; margin: 4px 0 2px; }
@media (max-width: 860px) {
  .hero { grid-template-columns: 1fr; padding: 24px; min-height: 0; padding-bottom: 120px; }
  .hero-cards { justify-items: stretch; }
  .hero-card { width: auto; }
}

/* Tables: logos next to names, wins in the text color, losses faint */
.board .tname { display: inline-flex; align-items: center; gap: 8px; }
.board .logo { flex: none; }
.board tbody tr { will-change: transform; }
.board .dots i.w { background: var(--theme-foreground); }

/* Latest games, grouped by day */
.days { display: grid; gap: 24px; }
.day h3 { margin: 0 0 8px; font: 500 13px var(--sans-serif); color: var(--theme-foreground-muted); }
.games { display: grid; grid-template-columns: repeat(auto-fill, minmax(176px, 1fr)); gap: 12px; }
.game { margin: 0; padding: 12px 16px; display: grid; gap: 4px; transition: border-color 150ms; }
.game:hover { border-color: var(--theme-foreground-faint); }
.gteam { display: grid; grid-template-columns: 24px 1fr auto; align-items: center; gap: 8px; font-variant-numeric: tabular-nums; color: var(--theme-foreground-muted); }
.gteam .gabbr { font-size: 13px; }
.gteam .gscore { font-size: 15px; }
.gteam.won { color: var(--theme-foreground); }
.gteam.won .gscore { font-weight: 600; }
.gmeta { margin-top: 4px; font-size: 11px; color: var(--theme-foreground-muted); }

@media (prefers-reduced-motion: reduce) { .hero { animation: none; } }
</style>
