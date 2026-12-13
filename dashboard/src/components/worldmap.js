import * as d3 from "npm:d3";
import {html} from "npm:htl";

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const ms = (t) => (reduceMotion ? 0 : t);
const W = 960, H = 500;
export const US = "United States of America";
const num = d3.format(","), pct = d3.format(".1%");
const short = (name) => (name === US ? "United States" : name);

// The biggest polygon of a feature, so zooming to France frames France and not French Guiana too
function mainland(f) {
  if (f.geometry.type !== "MultiPolygon") return f;
  const polys = f.geometry.coordinates.map((coordinates) => ({type: "Feature", geometry: {type: "Polygon", coordinates}}));
  return d3.greatest(polys, (p) => d3.geoArea(p));
}

// A world map you can zoom into: click a country (in the US, a state) to fly there and list its players
export function worldMap({countries, states, dark}) {
  const ramp = dark ? ["#1d3354", "#7cb8ff"] : ["#d6e6fb", "#1f5fbf"];
  const empty = "var(--theme-foreground-faintest)";
  const projection = d3.geoEqualEarth().fitExtent([[8, 8], [W - 8, H - 8]], {type: "Sphere"});
  const path = d3.geoPath(projection);
  const byName = new Map(countries.map((f) => [f.properties.name, f]));
  const stateByName = new Map(states.map((f) => [f.properties.name, f]));
  let data = null, selected = {country: null, state: null}, intro = true;

  const root = d3.create("div").attr("class", "worldmap");
  const box = root.append("div").attr("class", "wm-map");
  const svg = box.append("svg").attr("viewBox", [0, 0, W, H]).attr("role", "img").attr("aria-label", "World map of NBA player birthplaces");
  svg.append("rect").attr("width", W).attr("height", H).attr("fill", "transparent").on("click", () => back());
  const g = svg.append("g");
  g.append("path").attr("class", "wm-sphere").attr("d", path({type: "Sphere"})).on("click", () => back());

  const countryPaths = g.append("g").selectAll("path").data(countries).join("path")
    .attr("class", "wm-country").attr("d", path).attr("fill", empty)
    .on("pointermove", (e, f) => hover(e, short(f.properties.name), data?.countries.get(f.properties.name)))
    .on("pointerleave", () => tip.style("opacity", 0))
    .on("click", (e, f) => (e.stopPropagation(), select(f.properties.name)));
  const stateLayer = g.append("g").style("opacity", 0).style("pointer-events", "none");
  const statePaths = stateLayer.selectAll("path").data(states).join("path")
    .attr("class", "wm-state").attr("d", path).attr("fill", empty)
    .on("pointermove", (e, f) => hover(e, f.properties.name, data?.states.get(f.properties.name)))
    .on("pointerleave", () => tip.style("opacity", 0))
    .on("click", (e, f) => (e.stopPropagation(), select(US, f.properties.name)));

  const tip = box.append("div").attr("class", "wm-tip").style("opacity", 0);
  const legend = box.append("div").attr("class", "wm-legend");
  const panel = root.append("div").attr("class", "wm-panel");

  // plain scrolling keeps scrolling the page: the wheel zooms only with Ctrl (or ⌘)
  const zoom = d3.zoom().scaleExtent([1, 60]).translateExtent([[0, 0], [W, H]])
    .filter((e) => (e.type === "wheel" ? e.ctrlKey || e.metaKey : !e.button))
    .on("zoom", (e) => g.attr("transform", e.transform));
  svg.call(zoom).on("dblclick.zoom", null);
  const buttons = box.append("div").attr("class", "wm-buttons");
  buttons.append("button").attr("type", "button").attr("aria-label", "Zoom in").text("+")
    .on("click", () => svg.transition().duration(ms(300)).call(zoom.scaleBy, 1.8));
  buttons.append("button").attr("type", "button").attr("aria-label", "Zoom out").text("−")
    .on("click", () => svg.transition().duration(ms(300)).call(zoom.scaleBy, 1 / 1.8));
  buttons.append("button").attr("type", "button").attr("aria-label", "Whole world").text("⟲").on("click", () => select(null));

  function scale(map) {
    const max = d3.max(map.values(), (d) => d.value) ?? 1;
    return d3.scaleSequentialLog([1, Math.max(2, max)], d3.interpolateLab(...ramp)).clamp(true);
  }
  const fill = (color, d) => (d && d.value > 0 ? color(d.value) : empty);

  function hover(e, name, d) {
    const [x, y] = d3.pointer(e, box.node());
    const top = d ? d.players.slice(0, 3).map((p) => p.player).join(", ") : "";
    tip.style("opacity", 1).style("left", `${x + 14}px`).style("top", `${y + 14}px`)
      .html("")
      .call((t) => t.append("div").attr("class", "head").text(name))
      .call((t) => t.append("div").text(d ? `${num(d.value)} ${data.unit} · ${pct(d.value / data.total)}` : "Nobody born here"))
      .call((t) => top && t.append("div").attr("class", "names").text(top));
  }

  function zoomTo(feature) {
    if (!feature) return svg.transition().duration(ms(900)).ease(d3.easeCubicInOut).call(zoom.transform, d3.zoomIdentity);
    const [[x0, y0], [x1, y1]] = path.bounds(mainland(feature));
    const k = Math.max(1, Math.min(60, 0.8 / Math.max((x1 - x0) / W, (y1 - y0) / H)));
    const t = d3.zoomIdentity.translate(W / 2, H / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
    svg.transition().duration(ms(1000)).ease(d3.easeCubicInOut).call(zoom.transform, t);
  }

  function select(country, state = null) {
    selected = {country, state};
    const usView = country === US;
    stateLayer.style("pointer-events", usView ? "all" : "none").transition().duration(ms(500)).style("opacity", usView ? 1 : 0);
    countryPaths.classed("dim", (f) => country !== null && f.properties.name !== country).classed("active", (f) => f.properties.name === country);
    statePaths.classed("dim", (f) => state !== null && f.properties.name !== state).classed("active", (f) => f.properties.name === state);
    tip.style("opacity", 0);
    // a country too small for the map still gets its panel, the view just stays where it is
    if (state) zoomTo(stateByName.get(state));
    else if (!country) zoomTo(null);
    else if (byName.has(country)) zoomTo(byName.get(country));
    renderPanel();
    renderLegend();
  }

  function back() {
    if (selected.state) select(US);
    else if (selected.country) select(null);
  }

  function renderLegend() {
    const map = selected.country === US ? data.states : data.countries;
    const max = d3.max(map.values(), (d) => d.value) ?? 1;
    legend.html("").append(() => html`<div>
      <span class="wm-ramp" style=${`background: linear-gradient(90deg, ${ramp[0]}, ${ramp[1]})`}></span>
      <span class="wm-scale"><span>1</span><span>${num(max)} ${data.unit}${selected.country === US ? " per state" : ""}</span></span>
    </div>`);
  }

  function renderPanel() {
    const {country, state} = selected;
    const crumb = (label, go) => (go ? html`<button type="button" onclick=${go}>${label}</button>` : html`<b>${label}</b>`);
    const crumbs = [crumb("World", country ? () => select(null) : null)];
    if (country) crumbs.push(crumb(short(country), state ? () => select(country) : null));
    if (state) crumbs.push(crumb(state, null));
    const entry = state ? data.states.get(state) : country ? data.countries.get(country) : null;
    const value = (p) => (data.measure === "players" ? `${num(p.points)} pts` : num(p[data.measure]));

    let body;
    if (!country) {
      const top = [...data.countries].sort((a, b) => b[1].value - a[1].value).slice(0, 15);
      body = html`<p class="wm-hint">Click a country on the map, or here, to zoom in and see its players.</p>
        <div class="wm-list">${top.map(([name, d], k) => html`<button type="button" class="wm-row rise" style=${`--i:${k}`} onclick=${() => select(name)}>
          <span class="rank">${k + 1}</span><span class="wm-name">${short(name)}</span><span class="wm-val">${num(d.value)}</span>
        </button>`)}</div>`;
    } else if (!entry) {
      body = html`<p class="wm-hint">Nobody born here in this range.</p>`;
    } else {
      body = html`<div class="wm-total"><span class="big">${num(entry.value)}</span> ${data.unit} · ${pct(entry.value / data.total)} of the league</div>
        ${country === US && !state ? html`<p class="wm-hint">Click a state to zoom in.</p>` : ""}
        <div class="wm-list">${entry.players.map((p, k) => html`<div class="wm-row rise" style=${`--i:${Math.min(k, 30)}`}>
          <span class="rank">${k + 1}</span>
          <span class="wm-name"><b>${p.player}</b><small>${[p.birth_city, p.birth_state].filter(Boolean).join(", ")}</small></span>
          <span class="abbr">${p.team}</span><span class="wm-val">${value(p)}</span>
        </div>`)}</div>`;
    }
    panel.node().replaceChildren(html`<div class="wm-crumbs">${crumbs.flatMap((c, k) => (k ? [html`<span>›</span>`, c] : [c]))}</div>`, body);
  }

  // data: {countries, states: Map name -> {value, players}, unit, total, measure}
  function update(next) {
    data = next;
    const cc = scale(data.countries), sc = scale(data.states);
    const delay = (f) => (intro ? ms(Math.max(0, path.centroid(f)[0]) * 1.4) : 0); // first draw sweeps west to east
    countryPaths.transition().duration(ms(intro ? 900 : 600)).delay(delay).attr("fill", (f) => fill(cc, data.countries.get(f.properties.name)));
    statePaths.transition().duration(ms(600)).attr("fill", (f) => fill(sc, data.states.get(f.properties.name)));
    intro = false;
    renderPanel();
    renderLegend();
  }

  return {node: root.node(), update};
}
