import assert from "node:assert/strict";
import {test} from "node:test";
import {boxScore, clock, gameStory, period, periodEnd, periodName, SHOT, TURNOVER} from "../src/components/story.js";

test("clock and periods, buzzer beaters and overtime included", () => {
  assert.deepEqual([0, 720, 720.1, 2880, 2881, 3180, 3181].map(period), [1, 1, 2, 4, 5, 5, 6]);
  assert.deepEqual([1, 4, 5, 7].map(periodEnd), [720, 2880, 3180, 3780]);
  assert.deepEqual([4, 5, 6].map(periodName), ["Q4", "OT", "2OT"]);
  assert.deepEqual([0, 448, 660, 660.1, 2879.6, 2880, 2940].map(clock), ["12:00", "4:32", "1:00", "59.9", "0.4", "0.0", "4:00"]);
});

test("a tie is not a lead change, a run ends when the other team scores, not when it misses", () => {
  const b = (t, home, points) => ({t, home, points});
  const s = gameStory([b(10, true, 2), b(20, false, 2), b(30, true, 3), b(40, false, 3), b(50, false, 3), b(55, true, 0), b(60, false, 2), b(70, true, 1)]);
  assert.deepEqual(s.plays.map((d) => d.diff), [2, 0, 3, 0, -3, -3, -5, -4]);
  assert.deepEqual(s.leadChanges.map((d) => d.t), [50]);
  assert.deepEqual(s.lead, {home: {by: 3, t: 30}, away: {by: 5, t: 60}});
  assert.deepEqual(s.run, {home: false, points: 8, from: 40, to: 60});
  assert.deepEqual(gameStory([]), {plays: [], leadChanges: [], lead: {home: {by: 0, t: 0}, away: {by: 0, t: 0}}, run: null});
});

test("box score: passer, blocker and stealer get their stat on the right team, up to play k only", () => {
  const a = {id: 1, player: "A"}, b = {id: 2, player: "B"}, z = {id: 9, player: "Z"};
  const plays = [
    {...a, t: 10, home: true, kind: SHOT, points: 3, second: b, rebounds: []},
    {...a, t: 20, home: true, kind: SHOT, points: 0, second: z, rebounds: [{...z, home: false}]},
    {...b, t: 730, home: true, kind: TURNOVER, points: 0, second: z, rebounds: []},
    {id: 0, player: "Team", t: 740, home: true, kind: TURNOVER, points: 0, second: null, rebounds: []}
  ];
  const {players, periods} = boxScore(plays, 3), pick = (id, ...stats) => stats.map((s) => players.get(id)[s]);
  assert.deepEqual(pick(1, "pts", "fgm", "fga", "tpm"), [3, 1, 2, 1]);
  assert.deepEqual(pick(2, "ast", "tov"), [1, 1]);
  assert.deepEqual([players.get(9).home, ...pick(9, "blk", "reb", "stl")], [false, 1, 1, 1]);
  assert.deepEqual(periods, [{home: 3, away: 0}, {home: 0, away: 0}]);
  assert.equal(players.size, 3);
  assert.equal(boxScore(plays, 0).players.get(1).fga, 1);
});
