// What happened in a game, from its plays. No imports, so test/story.test.js can run it in Node.

// "kind" in data/replay-[season].arrow.py
export const SHOT = 0, FREE_THROW = 1, TURNOVER = 2, FOUL = 3, REBOUND = 4;

// t = seconds since tip-off. A period includes its final buzzer: nobody can score at 12:00.
export const period = (t) => (t <= 2880 ? Math.max(1, Math.ceil(t / 720)) : 4 + Math.ceil((t - 2880) / 300));
export const periodEnd = (p) => (p <= 4 ? p * 720 : 2880 + (p - 4) * 300);
export const periodName = (p) => (p <= 4 ? `Q${p}` : p === 5 ? "OT" : `${p - 4}OT`);
// time left in the period, like the arena clock: 4:32, then tenths in the last minute
export function clock(t) {
  const left = Math.round((periodEnd(period(t)) - t) * 10) / 10;
  return left < 60 ? left.toFixed(1) : `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, "0")}`;
}

// plays: [{t, points, home}] in game order, points = 0 on misses and the rest. diff = home score minus away score after each one.
export function gameStory(list) {
  let h = 0, a = 0, leader = 0, run = null, best = null;
  const lead = {home: {by: 0, t: 0}, away: {by: 0, t: 0}}, leadChanges = [];
  const plays = list.map((b) => {
    b.home ? (h += b.points) : (a += b.points);
    const play = {...b, h, a, diff: h - a}, side = Math.sign(play.diff);
    const top = side > 0 ? lead.home : lead.away;
    if (Math.abs(play.diff) > top.by) (top.by = Math.abs(play.diff)), (top.t = b.t);
    if (side && side === -leader) leadChanges.push(play);
    leader = side || leader; // a tie leaves the last leader in place
    if (!b.points) return play;
    // a run: one team's points in a row, until the other team scores
    run = run?.home === b.home ? {...run, points: run.points + b.points, to: b.t} : {home: b.home, points: b.points, from: b.t, to: b.t};
    if (!best || run.points > best.points) best = run;
    return play;
  });
  return {plays, leadChanges, lead, run: best};
}

// Every player's numbers after play k, in order of first appearance; periods[p - 1] = points by period
export function boxScore(plays, k) {
  const players = new Map(), periods = [];
  const add = (who, home, stat, n = 1) => {
    if (!who?.id) return; // a team turnover
    const row = players.get(who.id) ?? players.set(who.id, {id: who.id, player: who.player, home, pts: 0, reb: 0, ast: 0, fgm: 0, fga: 0, tpm: 0, ftm: 0, fta: 0, stl: 0, blk: 0, tov: 0}).get(who.id);
    row[stat] += n;
  };
  for (const d of plays.slice(0, k + 1)) {
    const p = (periods[period(d.t) - 1] ??= {home: 0, away: 0});
    p[d.home ? "home" : "away"] += d.points;
    add(d, d.home, "pts", d.points);
    if (d.kind === SHOT) {
      add(d, d.home, "fga");
      if (d.points) add(d, d.home, "fgm"), add(d.second, d.home, "ast");
      else add(d.second, !d.home, "blk");
      if (d.points === 3) add(d, d.home, "tpm");
    } else if (d.kind === FREE_THROW) {
      add(d, d.home, "fta");
      if (d.points) add(d, d.home, "ftm");
    } else if (d.kind === TURNOVER) add(d, d.home, "tov"), add(d.second, !d.home, "stl");
    for (const r of d.rebounds) add(r, r.home, "reb");
  }
  return {players, periods};
}
