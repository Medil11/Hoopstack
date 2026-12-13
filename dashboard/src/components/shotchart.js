import * as d3 from "npm:d3";

// Court geometry in feet, hoop at (0, 0), y toward half court. Must match R in data/shots.arrow.py.
export const R = 1.5;
const DX = R * Math.sqrt(3), DY = R * 1.5;
const TOP = 34; // last foot of court drawn; the 3-point arc peaks at 23.75
const BASE = -5.25; // baseline
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const ms = (t) => (reduceMotion ? 0 : t);

// Same rounding as hexagon() in data/shots.arrow.py
function hexagon(x, y) {
  const py = y / DY;
  let pj = Math.round(py);
  const px = x / DX - (pj & 1) / 2;
  let pi = Math.round(px);
  const py1 = py - pj;
  if (Math.abs(py1) * 3 > 1) {
    const px1 = px - pi, pi2 = pi + (px < pi ? -1 : 1) / 2, pj2 = pj + (py < pj ? -1 : 1);
    const px2 = px - pi2, py2 = py - pj2;
    if (px1 * px1 + py1 * py1 > px2 * px2 + py2 * py2) (pi = pi2 + (pj & 1 ? 1 : -1) / 2), (pj = pj2);
  }
  return [pi, pj];
}

// 1-ft cells per hexagon over the loader's lattice, so shot density is per square foot
const cellsPerHex = d3.rollup(
  d3.cross(d3.range(-25, 26), d3.range(-6, 41)),
  (v) => v.length,
  ([x, y]) => hexagon(x, y).join(",")
);
const center = (i, j) => [(i + (j & 1) / 2) * DX, j * DY];
const hexPath = d3.range(6).map((k) => [Math.sin((k * Math.PI) / 3) * R, -Math.cos((k * Math.PI) / 3) * R]);
const hexD = "M" + hexPath.join("L") + "Z";

// Sums fga/fgm per hexagon over rows [start, end) of the columns, optionally one season
export function hexTotals(cols, [start, end], season) {
  const out = new Map();
  for (let r = start; r < end; ++r) {
    if (season && cols.season[r] !== season) continue;
    const key = cols.i[r] + "," + cols.j[r];
    const h = out.get(key) ?? out.set(key, {i: cols.i[r], j: cols.j[r], fga: 0, fgm: 0}).get(key);
    h.fga += cols.fga[r];
    h.fgm += cols.fgm[r];
  }
  return out;
}

function courtLines(g) {
  const arcY = Math.sqrt(23.75 ** 2 - 22 ** 2);
  const a0 = Math.atan2(arcY, 22);
  const arc = (r, from, to, cy = 0) =>
    d3.range(0, 49).map((k) => {
      const a = from + ((to - from) * k) / 48;
      return [r * Math.cos(a), -(cy + r * Math.sin(a))];
    });
  const line = d3.line();
  const paths = [
    [[-25, -BASE], [25, -BASE]], // baseline
    [[-25, -BASE], [-25, -TOP]], [[25, -BASE], [25, -TOP]],
    [[-8, -BASE], [-8, -13.75], [8, -13.75], [8, -BASE]], // paint and free-throw line
    arc(6, 0, Math.PI, 13.75), // free-throw circle, top half
    [[-22, -BASE], [-22, -arcY], ...arc(23.75, Math.PI - a0, a0), [22, -arcY], [22, -BASE]], // 3-point line
    [[-4, 1.25], [-4, 0], ...arc(4, Math.PI, 0), [4, 1.25]], // restricted area
    [[-3, 1.25], [3, 1.25]] // backboard
  ];
  g.selectAll("path.line").data(paths).join("path").attr("class", "line").attr("d", line);
  g.append("path").attr("class", "line dashed").attr("d", line(arc(6, Math.PI, 2 * Math.PI, 13.75)));
  g.append("circle").attr("class", "line").attr("r", 0.75);
}

// The chart: create once, then update(hexes, league) animates to a new selection
export function shotChart({dark}) {
  const cold = dark ? "#338ced" : "#257de0", hot = dark ? "#eb6263" : "#ec4647", mid = dark ? "#383838" : "#e4e4e4";
  const color = d3.scaleDiverging([-0.12, 0, 0.12], d3.piecewise(d3.interpolateLab, [cold, mid, hot])).clamp(true);

  const wrap = d3.create("div").attr("class", "shotchart");
  const svg = wrap
    .append("svg")
    .attr("viewBox", [-25.5, -TOP, 51, TOP - BASE + 0.5])
    .attr("role", "img");
  svg.append("clipPath").attr("id", "court-clip").append("rect").attr("x", -25).attr("y", -TOP).attr("width", 50).attr("height", TOP - BASE);
  const hexLayer = svg.append("g").attr("clip-path", "url(#court-clip)");
  courtLines(svg.append("g").attr("class", "court"));
  const tip = wrap.append("div").attr("class", "hovercard").style("opacity", 0);

  function showTip(event, d) {
    const [x, y] = d3.pointer(event, wrap.node());
    const rows = [
      [`${d.fga.toLocaleString("en-US")} shots`, `${d3.format(".1%")(d.share)} of all`],
      [`${d3.format(".1%")(d.fgm / d.fga)} FG`, `league ${d3.format(".1%")(d.league)}`],
      [`${d3.format("+.1f")(100 * d.diff)} pts`, "vs league, smoothed"]
    ];
    tip.selectAll("div.row").data(rows).join("div").attr("class", "row")
      .call((row) => row.selectAll("span").data((r) => r).join("span").text((t) => t));
    tip.select("div.head").remove();
    tip.insert("div", ":first-child").attr("class", "head").text(`${Math.round(Math.hypot(d.cx, d.cy))} ft`);
    const w = wrap.node().clientWidth;
    tip.style("left", `${Math.min(x + 14, w - 170)}px`).style("top", `${y + 14}px`).style("opacity", 1);
  }

  function update(hexes, league, total) {
    const data = [];
    const minShots = Math.max(2, Math.ceil(total * 0.0006)); // stray shots are noise, not a spot
    for (const [key, h] of hexes) {
      const lg = league.get(key);
      if (!lg || h.fga < minShots) continue;
      const lgPct = lg.fgm / lg.fga;
      const k = 8; // shrink small samples toward the league rate, so a 2-for-2 corner doesn't glow
      const [cx, cy] = center(h.i, h.j);
      if (cy > TOP + R) continue;
      data.push({
        key, cx, cy, fga: h.fga, fgm: h.fgm, league: lgPct,
        share: h.fga / total,
        diff: (h.fgm + k * lgPct) / (h.fga + k) - lgPct,
        density: h.fga / total / (cellsPerHex.get(key) ?? 1)
      });
    }
    // radius by shot density (share per sq ft); full size at 0.28% of the shots per square foot
    const size = (d) => Math.min(1, Math.sqrt(d.density / 0.0028)) * 0.94;
    const delay = (d) => ms(Math.hypot(d.cx, d.cy) * 9); // ripple out from the hoop
    const t = svg.transition().duration(ms(750)).ease(d3.easeCubicInOut);

    hexLayer
      .selectAll("g.hex")
      .data(data, (d) => d.key)
      .join(
        (enter) => {
          const g = enter.append("g").attr("class", "hex").attr("transform", (d) => `translate(${d.cx},${-d.cy})`);
          g.append("path").attr("class", "hit").attr("d", hexD);
          g.append("path").attr("class", "mark").attr("d", hexD).attr("transform", "scale(0)").attr("fill", (d) => color(d.diff));
          return g;
        },
        (update) => update,
        (exit) => exit.call((g) => g.select(".mark").transition(t).delay(delay).attr("transform", "scale(0)")).transition(t).delay(ms(900)).remove()
      )
      .on("pointerenter pointermove", showTip)
      .on("pointerleave", () => tip.style("opacity", 0))
      .call((g) =>
        g.select(".mark").transition(t).delay(delay).attr("transform", (d) => `scale(${size(d)})`).attr("fill", (d) => color(d.diff))
      );
    svg.attr("aria-label", `Shot chart: ${total.toLocaleString("en-US")} shots in ${data.length} court areas`);
  }

  return {node: wrap.node(), update, color};
}

// Number that counts to its new value
export function tween(el, value, format) {
  const from = el.__value ?? value;
  el.__value = value;
  d3.select(el).transition().duration(ms(650)).ease(d3.easeCubicOut)
    .tween("text", () => {
      const i = d3.interpolateNumber(from, value);
      return (t) => (el.textContent = format(i(t)));
    });
}

// Legend for the hexagons: size = how often, color = FG% against the league from the same spots
export function legend(color) {
  const w = 220;
  const svg = d3.create("svg").attr("viewBox", [0, 0, 460, 46]).attr("class", "legend");
  const sizes = svg.append("g").attr("transform", "translate(8,20)");
  [0.3, 0.55, 0.8, 1].forEach((s, k) =>
    sizes.append("path").attr("d", hexD).attr("transform", `translate(${k * 22 + 6},0) scale(${s * 6})`).attr("class", "swatch")
  );
  sizes.append("text").attr("x", 0).attr("y", 22).text("Less often → more often");
  const grad = svg.append("defs").append("linearGradient").attr("id", "fg-grad");
  d3.range(0, 1.01, 0.1).forEach((o) => grad.append("stop").attr("offset", o).attr("stop-color", color(-0.12 + o * 0.24)));
  const g = svg.append("g").attr("transform", `translate(${460 - w - 8},8)`);
  g.append("rect").attr("width", w).attr("height", 10).attr("rx", 3).attr("fill", "url(#fg-grad)");
  g.append("text").attr("y", 26).text("−12 pts");
  g.append("text").attr("x", w / 2).attr("y", 26).attr("text-anchor", "middle").text("FG% = league");
  g.append("text").attr("x", w).attr("y", 26).attr("text-anchor", "end").text("+12 pts");
  return svg.node();
}
