import * as d3 from "npm:d3";
import {html} from "npm:htl";
import {headshotUrl, logoUrl} from "./ui.js";
import {settle} from "./hero.js";
import {SHOT, FREE_THROW, TURNOVER, FOUL} from "./story.js";

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

// A camera above the near sideline. Feet in (x along the floor 0-94, y across 0-50, z up), drawing units out.
const CAMERA = [47, 215, 135], AIM = [47, 27, 0], ZOOM = 2600;
const forward = (() => {
  const d = AIM.map((v, k) => v - CAMERA[k]), n = Math.hypot(...d);
  return d.map((v) => v / n);
})();
function project([x, y, z = 0]) {
  const dx = x - CAMERA[0], dy = y - CAMERA[1], dz = z - CAMERA[2];
  const scale = ZOOM / (dy * forward[1] + dz * forward[2]);
  return [dx * scale, (dz * forward[1] - dy * forward[2]) * scale, scale];
}
const line = (points) => "M" + points.map((p) => project(p).slice(0, 2).map((v) => v.toFixed(1)).join(",")).join("L");
const arc = (cx, cy, r, from = 0, to = 2 * Math.PI, z = 0) => d3.range(41).map((k) => {
  const a = from + ((to - from) * k) / 40;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a), z];
});

// The visitors attack the left hoop, the home team the right one, all game long
const HOOP = 5.25; // feet from the baseline
const onFloor = (home, along, across, z = 0) => (home ? [94 - along, 50 - across, z] : [along, across, z]);
const hoop = (home) => onFloor(home, HOOP, 25, 10);
export function spot(d) {
  const home = d.kind === FOUL ? !d.home : d.home; // a shooting foul happens at the shooter's hoop
  if (d.kind === FREE_THROW || d.x == null) return onFloor(home, 19, 25);
  return onFloor(home, Math.max(1, Math.min(93, HOOP + d.y - 1)), Math.max(1, Math.min(49, d.x)));
}

// The ball's way to the hoop. ESPN gives the start only: the arc, and the bounce of a miss, are drawn.
function flight(d) {
  const [x, y] = spot(d), [hx, hy] = hoop(d.home), far = Math.hypot(hx - x, hy - y), rise = 2 + far * 0.28;
  const at = (s) => [x + (hx - x) * s, y + (hy - y) * s, 7 + 3 * s + 4 * rise * s * (1 - s)];
  const drop = ([ax, ay, az], dx, dy) => d3.range(1, 13).map((k) => [ax + (dx * k) / 12, ay + (dy * k) / 12, az * (1 - (k / 12) ** 2)]);
  if (d.points) return [...d3.range(0, 1.001, 1 / 30).map(at), [hx, hy, 8.4]];
  const away = d.home ? -1 : 1;
  if (d.second) return [...d3.range(0, 0.21, 1 / 30).map(at), ...drop(at(0.2), away * 5, 3)]; // blocked
  return [...d3.range(0, 1.001, 1 / 30).map(at), ...drop([hx, hy, 10], away * 5, y > 25 ? -4 : 4)];
}

function drawFloor(svg, teams) {
  const g = svg.append("g").attr("fill", "none").attr("stroke-linejoin", "round");
  const add = (points, cls) => g.append("path").attr("d", line(points)).attr("class", cls);
  const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
  add(rect(-5, -4, 99, 54), "apron");
  add(rect(0, 0, 94, 50), "wood");
  for (const y of d3.range(2.5, 50, 2.5)) add([[0, y], [94, y]], "plank");
  // the home logo lies flat at center court: squeezed by the camera's tilt
  const [cx, cy, s] = project([47, 25]), tilt = (project([47, 30])[1] - project([47, 20])[1]) / 10 / s;
  g.append("image").attr("href", logoUrl(teams.home, false, 300)).attr("class", "center-logo")
    .attr("x", -7 * s).attr("y", -7 * s).attr("width", 14 * s).attr("height", 14 * s).attr("transform", `translate(${cx},${cy}) scale(1,${tilt})`);
  for (const home of [false, true]) {
    const side = (points) => points.map(([a, c]) => onFloor(home, a, c));
    const corner = Math.sqrt(23.75 ** 2 - 22 ** 2), angle = Math.atan2(22, corner);
    add(side(rect(0, 17, 19, 33)), `paint ${home ? "home" : "away"}`);
    add(side(arc(19, 25, 6)), "mark");
    add(side([[0, 3], ...arc(HOOP, 25, 23.75, -angle, angle), [0, 47]]), "mark");
    add(side(arc(HOOP, 25, 4, -Math.PI / 2, Math.PI / 2)), "mark");
  }
  add([[47, 0], [47, 50]], "mark");
  add(arc(47, 25, 6), "mark");
  add(rect(0, 0, 94, 50), "mark");
}

function drawHoop(svg, home) {
  const g = svg.append("g").attr("fill", "none").attr("stroke-linecap", "round").attr("stroke-linejoin", "round");
  const at = (a, c, z) => onFloor(home, a, c, z), [hx, hy] = hoop(home);
  g.append("path").attr("class", "pole").attr("d", line([at(-3, 25, 0), at(-3, 25, 9), at(3.8, 25, 11)]));
  g.append("path").attr("class", "board").attr("d", line([at(4, 22, 9.5), at(4, 28, 9.5), at(4, 28, 13), at(4, 22, 13)]) + "Z");
  for (const [x, y] of arc(hx, hy, 1).filter((_, k) => k % 5 === 0)) g.append("path").attr("class", "net").attr("d", line([[x, y, 10], [hx + (x - hx) * 0.5, hy + (y - hy) * 0.5, 8.2]]));
  g.append("path").attr("class", "rim").attr("d", line(arc(hx, hy, 1, 0, 2 * Math.PI, 10)));
}

// "Step Back Jump Shot" -> "Step back jump shot"
const sentence = (type) => type[0] + type.slice(1).toLowerCase().replace(" - ", ", ");
const HELP = {[SHOT]: (d) => (d.points ? "Assist" : "Block"), [TURNOVER]: () => "Steal"};
const result = (d) =>
  d.points ? `+${d.points}` : d.kind === TURNOVER ? "Turnover" : d.kind === FOUL ? "Foul" : d.kind === SHOT && d.second ? "Blocked" : "Missed";

// The floor for one game. show(k, {ms}) puts play k on it, with every shot so far; ms is how long the play lasts on screen,
// 0 for a still. onHover(k) fires when the pointer is on a shot, onHover(null) when it leaves.
export function court(plays, teams, {onHover = () => {}} = {}) {
  const corners = [[-5, -4, 0], [99, -4, 0], [-5, 54, 0], [99, 54, 0], [0, 25, 15]].map(project);
  const [x0, x1] = d3.extent(corners, (p) => p[0]), [y0, y1] = d3.extent(corners, (p) => p[1]);
  const svg = d3.create("svg").attr("viewBox", [x0, y0, x1 - x0, y1 - y0]).attr("role", "img").attr("aria-label", `Basketball court: ${teams.away} shoot on the left hoop, ${teams.home} on the right`);
  drawFloor(svg, teams);

  const squeeze = -forward[2]; // a circle on the floor, seen from the camera
  const disc = (g) => g.attr("cx", (p) => p[0]).attr("cy", (p) => p[1]).attr("rx", (p) => p[2] * 0.62).attr("ry", (p) => p[2] * 0.62 * squeeze);
  const shots = plays.map((d, k) => ({d, k, at: project(spot(d))})).filter(({d}) => d.kind === SHOT);
  const marks = svg.append("g").selectAll("ellipse").data(shots).join("ellipse")
    .attr("class", ({d}) => `shot ${d.home ? "home" : "away"} ${d.points ? "in" : "out"}`)
    .each(function (s) { disc(d3.select(this).datum(s.at)); d3.select(this).datum(s); })
    .on("pointerenter", (_, {k}) => onHover(k))
    .on("pointerleave", () => onHover(null));
  const shadow = svg.append("ellipse").attr("class", "shadow");
  drawHoop(svg, false);
  drawHoop(svg, true);
  const trace = svg.append("path"), pulse = svg.append("path").attr("class", "pulse").attr("opacity", 0), ball = svg.append("circle").attr("class", "ball");

  const face = html`<img alt="">`, initials = html`<span></span>`, token = html`<div class="token">${initials}${face}</div>`;
  face.onerror = () => (face.style.visibility = "hidden");
  const name = html`<b></b>`, chip = html`<span class="chip"></span>`, detail = html`<span class="detail"></span>`, help = html`<span class="detail"></span>`;
  const card = html`<div class="play-card"><div class="play-head">${name}${chip}</div>${detail}${help}</div>`;
  const node = html`<div class="floor"><div class="floor-view">${svg.node()}${token}</div>${card}</div>`;

  function show(k, {ms = 0} = {}) {
    const d = plays[k], [px, py] = project(spot(d));
    const left = `${((px - x0) / (x1 - x0)) * 100}%`, top = `${((py - y0) / (y1 - y0)) * 100}%`;
    marks.attr("display", (s) => (s.k <= k ? null : "none")).classed("now", (s) => s.k === k);

    const team = d.home ? "home" : "away", moves = ms >= 250 && !reduceMotion;
    token.className = `token ${team}`;
    Object.assign(token.style, {left, top});
    initials.textContent = d.player.split(" ").map((w) => w[0]).slice(0, 2).join("");
    const src = d.id ? headshotUrl(d.id, 120) : "";
    if (face.getAttribute("src") !== src) (face.style.visibility = src ? "" : "hidden"), (face.src = src);

    name.textContent = d.player;
    chip.textContent = result(d);
    chip.className = `chip ${d.points ? team : ""}`;
    detail.textContent = sentence(d.type) + (d.feet ? ` · ${d.feet} ft` : "");
    const others = [d.second && HELP[d.kind] && `${HELP[d.kind](d)}: ${d.second.player}`, d.rebounds[0] && `Rebound: ${d.rebounds[0].player}`];
    help.textContent = others.filter(Boolean).join(" · ");
    card.className = `play-card ${(px - x0) / (x1 - x0) < 0.5 ? "to-right" : "to-left"}`;
    Object.assign(card.style, {left, top});
    if (moves) settle(token), settle(card);

    const path = d.kind === SHOT || d.kind === FREE_THROW ? flight(d) : [];
    for (const el of [trace, pulse, ball]) el.interrupt();
    pulse.attr("opacity", 0);
    for (const el of [trace, ball, shadow]) el.attr("display", path.length ? null : "none");
    if (!path.length) return;
    trace.attr("class", `trace ${team} ${d.points ? "in" : "out"}`);
    const draw = (s) => {
      const n = Math.max(1, Math.round(s * (path.length - 1))), p = path[n], [bx, by, scale] = project(p), [sx, sy] = project([p[0], p[1]]);
      trace.attr("d", line(path.slice(0, n + 1)));
      ball.attr("cx", bx).attr("cy", by).attr("r", scale * 0.6);
      shadow.attr("cx", sx).attr("cy", sy).attr("rx", scale * 0.55).attr("ry", scale * 0.55 * squeeze);
    };
    if (!moves) return draw(1);
    const fly = Math.min(900, ms * 0.65), [hx, hy] = hoop(d.home);
    draw(0);
    ball.transition().duration(fly).ease(d3.easeLinear).tween("fly", () => draw);
    if (d.points) pulse.attr("d", line(arc(hx, hy, 1, 0, 2 * Math.PI, 10))).transition().delay(fly).duration(350).ease(d3.easeCubicOut)
      .attrTween("d", () => (s) => line(arc(hx, hy, 1 + 2.5 * s, 0, 2 * Math.PI, 10))).attrTween("opacity", () => (s) => String(1 - s));
  }
  return {node, show};
}
