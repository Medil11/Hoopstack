---
title: Game replay
toc: false
---

```js
import {seasonLabel} from "./components/season.js";
import {tile, logo, headshotUrl} from "./components/ui.js";
import {hero} from "./components/hero.js";
import {court} from "./components/court.js";
import {scoreboard} from "./components/scoreboard.js";
import {REBOUND, clock, gameStory, period, periodEnd, periodName} from "./components/story.js";

const banner = hero({kicker: "Game replay · any game since 2021-22, play by play"});
```

```js
// One file per season, fetched when picked. shortcut: add a line each October, Framework only builds files named here in full.
const files = {
  2022: FileAttachment("data/replay-2022.arrow"),
  2023: FileAttachment("data/replay-2023.arrow"),
  2024: FileAttachment("data/replay-2024.arrow"),
  2025: FileAttachment("data/replay-2025.arrow"),
  2026: FileAttachment("data/replay-2026.arrow"),
  2027: FileAttachment("data/replay-2027.arrow")
};
const allGames = Array.from(await FileAttachment("data/games.arrow").arrow(), (r) => r.toJSON()).filter((d) => d.season in files);
const teamNames = new Map(Array.from(await FileAttachment("data/shooters.arrow").arrow(), (r) => r.toJSON()).filter((d) => d.kind === 1).map((d) => [d.team, d.name]));
const playerNames = new Map(Array.from(await FileAttachment("data/names.arrow").arrow(), (r) => [r.id, r.name]));
const nickname = (abbr) => teamNames.get(abbr).split(" ").at(-1);
// the game to show first: the one in the link (replay?game=…), or the latest
const asked = new URLSearchParams(location.search).get("game");
const memory = {game: allGames.find((d) => d.game_id === asked) ?? allGames.at(-1)};
```

<div class="hero-slot">${banner.node}</div>

```js
const seasonInput = Inputs.radio(Object.keys(files).map(Number).reverse(), {format: seasonLabel, value: memory.game.season});
const season = Generators.input(seasonInput);
const teamInput = Inputs.select([null, ...teamNames.keys()], {format: (d) => teamNames.get(d) ?? "All teams", width: 130});
const team = Generators.input(teamInput);
const tiles = {lead: tile("Biggest lead"), comeback: tile("Comeback"), changes: tile("Lead changes"), run: tile("Biggest run")};
```

```js
const day = (iso, opts) => new Date(iso + "T12:00").toLocaleDateString("en-US", opts);
const extra = (g) => [g.season_type === "Regular Season" ? "" : g.season_type, g.periods > 4 ? periodName(g.periods) : ""].filter(Boolean).map((d) => ` · ${d}`).join("");
const choices = allGames.filter((d) => d.season === season && (!team || d.home === team || d.away === team)).reverse();
const gameInput = Inputs.select(choices, {
  format: (g) => `${day(g.game_date, {month: "short", day: "numeric"})} · ${g.away} ${g.away_score} @ ${g.home} ${g.home_score}${extra(g)}`,
  value: choices.includes(memory.game) ? memory.game : choices[0], // keep the game when only the team filter changes
  width: 230
});
const picked = Generators.input(gameInput);
```

```js
const game = (memory.game = picked);
history.replaceState(null, "", `?game=${game.game_id}`); // the address bar always links to the game shown
```

<div class="controls"><div class="pills">${seasonInput}</div>${teamInput}${gameInput}</div>

```js
const table = await files[season].arrow();
```

```js
const abbr = (home) => (home ? game.home : game.away);
// the file is sorted by game, then game clock
const story = (() => {
  const ids = table.getChild("game_id").toArray(), id = Number(game.game_id);
  const rows = table.slice(d3.bisectLeft(ids, id), d3.bisectRight(ids, id));
  const who = (id) => (id ? {id, player: playerNames.get(id) ?? "Unknown player"} : null);
  const plays = [];
  for (const r of rows) {
    if (r.kind === REBOUND) plays.at(-1)?.rebounds.push({...who(r.athlete_id), home: r.home}); // shown with the miss before it
    else plays.push({
      ...(who(r.athlete_id) ?? {id: null, player: nickname(abbr(r.home))}), // a team turnover has no player
      t: r.t / 10, kind: r.kind, points: r.points, home: r.home, x: r.x, y: r.y, feet: r.feet, type: r.type, second: who(r.second_id), rebounds: []
    });
  }
  return gameStory(plays);
})();
const end = periodEnd(game.periods);
```

```js
{
  const homeWon = game.winner === game.home, {plays, lead, leadChanges, run} = story;
  const at = (t) => `${clock(t)} left in ${periodName(period(t))}`;
  const top = (home) => {
    const [[id, best]] = d3.rollups(plays.filter((d) => d.home === home), (v) => ({player: v[0].player, points: d3.sum(v, (d) => d.points)}), (d) => d.id)
      .sort((a, b) => b[1].points - a[1].points);
    return {src: headshotUrl(id), round: true, label: `Top scorer · ${nickname(abbr(home))}`, name: best.player, value: String(best.points), sub: "points"};
  };
  banner.set({
    title: `The ${nickname(game.winner)} beat the ${nickname(abbr(!homeWon))}, ${day(game.game_date, {month: "long", day: "numeric", year: "numeric"})}${extra(game)}`,
    giant: `${game.away_score}\u2009–\u2009${game.home_score}`,
    cards: plays.length ? [top(false), top(true)] : []
  });

  const homeBest = lead.home.by >= lead.away.by, big = homeBest ? lead.home : lead.away;
  tiles.lead.set(`${abbr(homeBest)} +${big.by}`, {note: at(big.t)});
  const hole = homeWon ? lead.away : lead.home;
  if (hole.by) tiles.comeback.set(`${hole.by} down`, {note: `${nickname(game.winner)}, ${at(hole.t)}`});
  else tiles.comeback.set("None", {note: `The ${nickname(game.winner)} never trailed`});
  tiles.changes.set(leadChanges.length, {format: d3.format("d"), note: leadChanges.length ? `Last one with ${at(leadChanges.at(-1).t)}` : "The lead never changed hands"});
  if (run) tiles.run.set(`${run.points}–0`, {note: `${nickname(abbr(run.home))}, from ${periodName(period(run.from))} ${clock(run.from)} to ${periodName(period(run.to))} ${clock(run.to)}`});
  else tiles.run.set("—");
}
```

```js
const total = story.plays.at(-1) ?? {h: 0, a: 0};
if (total.h !== game.home_score || total.a !== game.away_score) display(html`<p class="off">ESPN's play-by-play has missing or repeated baskets in this game: they add up to ${total.a}–${total.h}, the official score is ${game.away_score}–${game.home_score}. Everything below follows the play-by-play.</p>`);
```

<div class="tiles">${Object.values(tiles).map((t) => t.node)}</div>

```js
const speedInput = Inputs.radio(new Map([["1×", 1300], ["4×", 325], ["16×", 80]]), {value: 1300}); // milliseconds per play
const stripSlot = html`<div class="strip" tabindex="0" role="slider" aria-label="Moment in the game" aria-valuemin="0"></div>`;
const stripWidth = Generators.width(stripSlot);
```

```js
// The floor, the score and the timeline all show play number `at`; the pointer can preview another one while paused
const stage = (() => {
  const {plays} = story, last = plays.length - 1;
  let at = last, timer = 0;
  const score = {away: html`<span class="now-score"></span>`, home: html`<span class="now-score"></span>`};
  const when = html`<b></b>`, lead = html`<span></span>`;
  const playButton = html`<button class="btn" type="button"></button>`;
  const back = html`<button class="btn" type="button" aria-label="Previous play">←</button>`, next = html`<button class="btn" type="button" aria-label="Next play">→</button>`;
  const floor = court(plays, {home: game.home, away: game.away}, {onHover: preview});
  const numbers = scoreboard(plays, {home: {abbr: game.home, name: nickname(game.home)}, away: {abbr: game.away, name: nickname(game.away)}}, game.periods);
  const self = {plays, numbers: numbers.node, preview, jump, onShow() {}, get at() { return at; }};

  function show(k, ms) {
    const d = plays[k];
    floor.show(k, {ms});
    numbers.show(k, {ms});
    score.away.textContent = d.a;
    score.home.textContent = d.h;
    when.textContent = k === last ? "Final" : `${periodName(period(d.t))} ${clock(d.t)}`;
    lead.textContent = d.diff ? `${nickname(abbr(d.diff > 0))} by ${Math.abs(d.diff)}` : "Tied";
    stripSlot.setAttribute("aria-valuenow", k);
    stripSlot.setAttribute("aria-valuetext", `${when.textContent}, ${d.player}, ${game.away} ${d.a}, ${game.home} ${d.h}`);
    self.onShow(d);
  }
  function label() {
    playButton.textContent = timer ? "Pause" : at === last ? "Play the game" : "Resume";
    back.disabled = at <= 0;
    next.disabled = at >= last;
  }
  function stop() {
    clearTimeout(timer);
    timer = 0;
    label();
  }
  function step() {
    show(++at, speedInput.value);
    timer = at < last ? setTimeout(step, speedInput.value) : 0;
    label();
  }
  function jump(k) {
    at = Math.max(0, Math.min(last, k));
    stop();
    show(at, 1300);
  }
  function preview(k) {
    if (!timer) show(k ?? at, 0);
  }
  if (last < 0) return {...self, node: html`<p class="off">ESPN has no play-by-play for this game.</p>`};
  playButton.onclick = () => {
    if (timer) return stop();
    if (at === last) at = -1;
    step();
  };
  back.onclick = () => jump(at - 1);
  next.onclick = () => jump(at + 1);
  stripSlot.setAttribute("aria-valuemax", last);
  stripSlot.onkeydown = (e) => {
    const to = {ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: last}[e.key];
    if (to !== undefined) e.preventDefault(), jump(to);
  };
  invalidation.then(() => clearTimeout(timer));
  label();
  show(at, 0);
  self.node = html`<div>
    <div class="board-now">
      <div class="side">${logo(game.away, {size: 48})}<span class="now-abbr">${game.away}</span>${score.away}</div>
      <div class="now-clock">${when}${lead}</div>
      <div class="side home">${score.home}<span class="now-abbr">${game.home}</span>${logo(game.home, {size: 48})}</div>
    </div>
    ${floor.node}
    <div class="transport">${back}${playButton}${next}<div class="pills">${speedInput}</div></div>
  </div>`;
  return self;
})();
```

```js
// The lead over the game, as a slim timeline: point at it to see that moment on the floor, click to stay there
if (stripWidth && stage.plays.length) {
  const {run, plays} = story;
  const [low, high] = d3.extent(plays, (d) => d.diff);
  const periods = d3.range(1, game.periods + 1);
  const color = (home) => (home ? "var(--hot)" : "var(--cold)");
  const side = (home) => ({frameAnchor: home ? "top-left" : "bottom-left", dx: 6, dy: home ? 4 : -4, fontSize: 12, fontWeight: 600, fill: color(home), stroke: "var(--theme-background-alt)", strokeWidth: 4});
  const plot = Plot.plot({
    width: stripWidth,
    height: 150,
    marginTop: 8,
    marginBottom: 24,
    marginLeft: 32,
    marginRight: 8,
    x: {domain: [0, end], label: null},
    y: {domain: [Math.min(-6, low - 3), Math.max(6, high + 3)], grid: true, label: null, ticks: 3, tickFormat: (d) => String(Math.abs(d))},
    marks: [
      run ? Plot.rect([run], {x1: "from", x2: "to", fill: color(run.home), fillOpacity: 0.12}) : null,
      Plot.ruleX(periods.slice(0, -1), {x: periodEnd, stroke: "var(--theme-foreground-faint)", strokeDasharray: "4 4"}),
      Plot.axisX(periods.map((p) => (periodEnd(p) + (p > 1 ? periodEnd(p - 1) : 0)) / 2), {tickFormat: (t) => periodName(period(t)), tickSize: 0, fontSize: 12}),
      Plot.differenceY([{t: 0, diff: 0}, ...plays, {t: end, diff: plays.at(-1).diff}], {x: "t", y: "diff", curve: "step-after", strokeWidth: 1.25, positiveFill: "var(--hot)", negativeFill: "var(--cold)", fillOpacity: 0.3}),
      Plot.ruleY([0], {stroke: "var(--theme-foreground-muted)"}),
      Plot.dot(story.leadChanges, {x: "t", y: 0, r: 3.5, fill: (d) => color(d.home), stroke: "var(--theme-background-alt)", strokeWidth: 1.5}),
      Plot.text([`${nickname(game.home)} ahead`], side(true)),
      Plot.text([`${nickname(game.away)} ahead`], side(false))
    ]
  });
  const x = plot.scale("x"), y = plot.scale("y"), right = stripWidth - 8;
  const svg = d3.select(plot);
  const later = svg.append("rect").attr("y", 0).attr("height", 126).attr("fill", "var(--theme-background-alt)").attr("opacity", 0.7);
  const cursor = svg.append("line").attr("y1", 4).attr("y2", 126).attr("stroke", "var(--theme-foreground)").attr("stroke-width", 1.5);
  const knob = svg.append("circle").attr("r", 5).attr("fill", "var(--theme-foreground)").attr("stroke", "var(--theme-background-alt)").attr("stroke-width", 2);
  stage.onShow = (d) => {
    const px = x.apply(d.t);
    later.attr("x", px + 1).attr("width", Math.max(0, right - px));
    cursor.attr("x1", px).attr("x2", px);
    knob.attr("cx", px).attr("cy", y.apply(d.diff));
  };
  const near = (event) => Math.max(0, d3.bisectRight(plays.map((d) => d.t), x.invert(d3.pointer(event, plot)[0])) - 1);
  svg.on("pointermove", (e) => stage.preview(near(e))).on("pointerleave", () => stage.preview(null)).on("click", (e) => stage.jump(near(e)));
  stage.onShow(plays[stage.at]);
  stripSlot.replaceChildren(plot);
} else stripSlot.replaceChildren();
```

<div class="card">
  <h2>On the floor</h2>
  <h3 class="wide">Every shot, turnover and shooting foul where ESPN recorded it: <i class="key in"></i> made, <i class="key out"></i> missed. The ${nickname(game.away)} attack the left hoop and the ${nickname(game.home)} the right one all game. The ball's flight is drawn, and ESPN doesn't record where the other players stand.</h3>
  ${stage.node}
  ${stripSlot}
  <h3 class="wide">Point at the timeline or a shot to see that play, click the timeline to jump there. Dots are lead changes, the shaded band is the biggest run${story.run ? ` (${story.run.points}–0)` : ""}.</h3>
</div>

<div class="card">
  <h2>Scoreboard</h2>
  <h3>Points by quarter and every player's numbers, up to the play on the floor</h3>
  ${stage.numbers}
</div>

<style>
.board-now { display: grid; grid-template-columns: 1fr minmax(0, 220px) 1fr; align-items: center; gap: 16px; margin: 20px 0 16px; font-family: var(--sans-serif); }
.side { display: flex; align-items: center; gap: 12px; }
.side.home { justify-content: flex-end; }
.now-abbr { font-size: 15px; color: var(--theme-foreground-muted); }
.now-score { font-size: 40px; font-weight: 600; line-height: 1; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
.now-clock { display: grid; gap: 4px; text-align: center; font-size: 13px; color: var(--theme-foreground-muted); font-variant-numeric: tabular-nums; }
.now-clock b { font-size: 18px; font-weight: 600; color: var(--theme-foreground); }
.card > h3.wide { max-width: 860px; }
.key { display: inline-block; width: 9px; height: 9px; border-radius: 50%; border: 2px solid var(--theme-foreground-muted); }
.key.in { background: var(--theme-foreground-muted); }
.transport { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 16px 0 8px; }
.transport .pills { margin-left: auto; }
.transport .pills form { margin: 0; width: auto; }
.strip { min-height: 150px; border-radius: 8px; cursor: pointer; }
.strip:focus-visible { outline: 2px solid var(--theme-foreground-focus); outline-offset: 2px; }
.strip svg { touch-action: pan-y; }

/* The floor */
.floor { position: relative; }
.floor-view { position: relative; }
.floor svg { display: block; width: 100%; height: auto; overflow: visible; }
.floor .home { --team: var(--hot); }
.floor .away { --team: var(--cold); }
.apron { fill: #e3cda9; }
.wood { fill: #f0dfc3; }
.plank { stroke: #a9804a; stroke-opacity: 0.13; stroke-width: 1; }
.paint { fill: color-mix(in srgb, var(--team) 32%, #fff); stroke: #fff; stroke-width: 3; }
.mark { stroke: #fff; stroke-width: 3; }
.center-logo { opacity: 0.55; }
.pole { stroke: #77808c; stroke-width: 6; }
.floor .board { fill: #fff; fill-opacity: 0.75; stroke: #77808c; stroke-width: 2; }
.rim { stroke: #e2601f; stroke-width: 4; }
.net { stroke: #fff; stroke-width: 1.5; }
.shot { stroke: var(--team); stroke-width: 2.5; cursor: pointer; }
.shot.in { fill: var(--team); fill-opacity: 0.75; }
.shot.out { fill: transparent; stroke-opacity: 0.55; }
.shot:hover, .shot.now { stroke: var(--theme-foreground); stroke-opacity: 1; }
.trace { fill: none; stroke: var(--team); stroke-width: 4; stroke-linecap: round; pointer-events: none; }
.trace.out { stroke-dasharray: 2 10; }
.ball { fill: #e2742f; stroke: #8f3f10; stroke-width: 1.5; pointer-events: none; }
.shadow { fill: #3b2a12; fill-opacity: 0.22; pointer-events: none; }
.pulse { fill: none; stroke: var(--hot); stroke-width: 4; pointer-events: none; }
.token {
  position: absolute; width: 52px; height: 52px; margin: -58px 0 0 -26px; border-radius: 50%; overflow: hidden; pointer-events: none;
  display: grid; place-items: center; font: 600 15px var(--sans-serif); color: var(--theme-foreground-muted);
  background: #fff; border: 3px solid var(--team); box-shadow: 0 6px 14px rgba(59, 42, 18, 0.28);
}
.token img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 50% 15%; background: #fff; }
.play-card {
  position: absolute; display: grid; gap: 4px; width: max-content; min-width: 190px; max-width: 280px; padding: 12px 16px; border-radius: 14px; pointer-events: none;
  background: rgba(255, 255, 255, 0.94); box-shadow: 0 10px 28px rgba(28, 40, 60, 0.18); font-family: var(--sans-serif); color: var(--theme-foreground);
}
.play-card.to-right { margin: -76px 0 0 38px; }
.play-card.to-left { margin-top: -76px; translate: calc(-100% - 38px) 0; }
.play-head { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.play-head b { font-size: 15px; font-weight: 600; }
.chip { font-family: var(--sans-serif); padding: 2px 8px; border-radius: 8px; font-size: 13px; font-weight: 600; background: var(--theme-foreground-faintest); color: var(--theme-foreground-muted); }
.chip.home, .chip.away { background: var(--team); color: #fff; }
.detail { font-size: 12px; color: var(--theme-foreground-muted); }
.detail:empty { display: none; }
.off { margin: 0; max-width: none; font-size: 13px; color: var(--theme-foreground-muted); }
/* The scoreboard */
.who { display: inline-flex; align-items: center; gap: 8px; white-space: nowrap; }
.who .logo { flex: none; max-width: none; } /* or the column is sized as if the logo could shrink */
.table-scroll { overflow-x: auto; }
.line-score { margin: 8px 0 24px; font-size: 15px; max-width: 640px; }
.line-score td, .box .board td { vertical-align: middle; }
.line-score th, .line-score td { min-width: 44px; }
.line-score .current { color: var(--theme-foreground); background: rgba(47, 98, 168, 0.07); }
.total { font-weight: 600; }
.box-scores { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 500px), 1fr)); gap: 24px 32px; }
.box.home { --team: var(--hot); }
.box.away { --team: var(--cold); }
.box thead th:first-child { color: var(--theme-foreground); font-weight: 600; box-shadow: inset 0 -2px var(--team); }
.box .board td { white-space: nowrap; }
.line-score td.team, .box .board td.team { max-width: none; } /* whole names; a narrow screen scrolls the table */
.box tr.idle td { color: var(--theme-foreground-faint); }
.box tr.now, .box tr.now:hover { background: color-mix(in srgb, var(--team) 14%, #fff); }
@media (max-width: 860px) { .hero-giant { font-size: 20vw; } } /* two three-digit scores fit a phone */
@media (max-width: 640px) {
  .board-now { gap: 8px; }
  .now-abbr { display: none; }
  .side { gap: 8px; }
  .now-score { font-size: 28px; }
  .side .logo { width: 32px; height: 32px; }
  .token { width: 36px; height: 36px; margin: -40px 0 0 -18px; border-width: 2px; font-size: 12px; }
  /* no room on the floor: the play sits under it, at a fixed height so nothing jumps */
  .play-card.to-right, .play-card.to-left { position: static; translate: none; margin: 8px 0 0; width: auto; max-width: none; min-height: 68px; align-content: start; background: var(--theme-background); box-shadow: none; }
}
</style>
