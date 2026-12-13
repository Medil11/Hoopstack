import * as d3 from "npm:d3";
import {html} from "npm:htl";

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const ms = (t) => (reduceMotion ? 0 : t);
const W = 960, H = 500;
const FACES_FROM = 4; // zoom level from which city dots become faces
const MAX_FACES = 40; // the biggest cities in view, so faces don't pile up
export const US = "United States of America";
const num = d3.format(","), pct = d3.format(".1%");
const short = (name) => (name === US ? "United States" : name);

// ESPN's headshot, resized by its image service; initials show if there is none
const headshot = (id) => `https://a.espncdn.com/combiner/i?img=/i/headshots/nba/players/full/${id}.png&w=96&h=70&scale=crop`;
export function face(p, size = 32) {
  const initials = p.player.split(" ").map((w) => w[0]).slice(0, 2).join("");
  return html`<span class="face" style=${`--s:${size}px`}><span>${initials}</span><img src=${headshot(p.athlete_id)} alt="" loading="lazy" onerror=${(e) => e.target.remove()}></span>`;
}

// The biggest polygon of a feature, so zooming to France frames France and not French Guiana too
function mainland(f) {
  if (f.geometry.type !== "MultiPolygon") return f;
  const polys = f.geometry.coordinates.map((coordinates) => ({type: "Feature", geometry: {type: "Polygon", coordinates}}));
  return d3.greatest(polys, (p) => d3.geoArea(p));
}

// A world map you can zoom into: countries, US states and birth cities. Clicking one flies there and lists its players.
export function worldMap({countries, states, dark}) {
  const ramp = dark ? ["#1d3354", "#7cb8ff"] : ["#d6e6fb", "#1f5fbf"];
  const empty = "var(--theme-foreground-faintest)";
  const projection = d3.geoEqualEarth().fitExtent([[8, 8], [W - 8, H - 8]], {type: "Sphere"});
  const path = d3.geoPath(projection);
  const byName = new Map(countries.map((f) => [f.properties.name, f]));
  const stateByName = new Map(states.map((f) => [f.properties.name, f]));
  let data = null, selected = {country: null, state: null, city: null}, intro = true, transform = d3.zoomIdentity;
  let radius = () => 2;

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
  const cityLayer = g.append("g").attr("class", "wm-cities").style("opacity", 0);
  let cityDots = cityLayer.selectAll("circle");

  const faceLayer = box.append("div").attr("class", "wm-faces");
  const tip = box.append("div").attr("class", "wm-tip").style("opacity", 0);
  const legend = box.append("div").attr("class", "wm-legend");
  const panel = root.append("div").attr("class", "wm-panel");

  // plain scrolling keeps scrolling the page: the wheel zooms only with Ctrl (or ⌘)
  const zoom = d3.zoom().scaleExtent([1, 80]).translateExtent([[0, 0], [W, H]])
    .filter((e) => (e.type === "wheel" ? e.ctrlKey || e.metaKey : !e.button))
    .on("zoom", (e) => {
      transform = e.transform;
      g.attr("transform", transform);
      sizeDots();
      drawFacesSoon();
    });
  svg.call(zoom).on("dblclick.zoom", null);
  const buttons = box.append("div").attr("class", "wm-buttons");
  buttons.append("button").attr("type", "button").attr("aria-label", "Zoom in").text("+")
    .on("click", () => svg.transition().duration(ms(300)).call(zoom.scaleBy, 1.8));
  buttons.append("button").attr("type", "button").attr("aria-label", "Zoom out").text("−")
    .on("click", () => svg.transition().duration(ms(300)).call(zoom.scaleBy, 1 / 1.8));
  buttons.append("button").attr("type", "button").attr("aria-label", "Whole world").text("⟲").on("click", () => select(null));
  new ResizeObserver(() => drawFacesSoon()).observe(box.node());

  function scale(map) {
    const max = d3.max(map.values(), (d) => d.value) ?? 1;
    return d3.scaleSequentialLog([1, Math.max(2, max)], d3.interpolateLab(...ramp)).clamp(true);
  }
  const fill = (color, d) => (d && d.value > 0 ? color(d.value) : empty);

  function hover(e, name, d, faces = false) {
    const [x, y] = d3.pointer(e, box.node());
    tip.style("opacity", 1).style("left", `${x + 14}px`).style("top", `${y + 14}px`);
    tip.node().replaceChildren(html`<div class="head">${name}</div>
      <div>${d ? `${num(d.value)} ${data.unit} · ${pct(d.value / data.total)}` : "Nobody born here"}</div>
      ${d && faces ? html`<div class="wm-tipfaces">${d.players.slice(0, 6).map((p) => face(p, 28))}</div>` : ""}
      ${d ? html`<div class="names">${d.players.slice(0, 3).map((p) => p.player).join(", ")}${d.players.length > 3 ? ", …" : ""}</div>` : ""}`);
  }

  // dots keep about the same size on screen, growing a little as you zoom in
  function sizeDots() {
    cityDots.attr("r", (d) => (radius(d.value) * Math.min(2.5, transform.k ** 0.4)) / transform.k);
  }

  // From FACES_FROM on, the biggest cities in view show their top player's face instead of a dot
  let frame = 0;
  function drawFacesSoon() {
    if (!frame) frame = requestAnimationFrame(() => ((frame = 0), drawFaces()));
  }
  function drawFaces() {
    const s = box.node().clientWidth / W;
    const inView = (c) => {
      const x = transform.applyX(c.x), y = transform.applyY(c.y);
      return x > 0 && x < W && y > 0 && y < H;
    };
    // biggest first; a city too close to a face already placed stays a dot until you zoom in further
    const shown = [], gap = 40 / s; // 40 px on screen, in map units
    if (data && transform.k >= FACES_FROM) {
      for (const c of data.cities.filter(inView).sort((a, b) => b.value - a.value)) {
        const x = transform.applyX(c.x), y = transform.applyY(c.y);
        if (shown.every((o) => Math.hypot(transform.applyX(o.x) - x, transform.applyY(o.y) - y) > gap)) shown.push(c);
        if (shown.length === MAX_FACES) break;
      }
    }
    const keys = new Set(shown.map((c) => c.key));
    cityDots.classed("faced", (c) => keys.has(c.key));
    faceLayer.selectAll(".wm-face")
      .data(shown.toReversed(), (c) => c.key) // biggest last, so on top
      .join((enter) => enter.append((c) => html`<button type="button" class="wm-face" aria-label=${c.name}>
          ${face(c.players[0], 36)}${c.players.length > 1 ? html`<span class="wm-count">${c.players.length}</span>` : ""}
        </button>`)
        .on("click", (e, c) => select(c.country, c.state, c.key))
        .on("pointermove", (e, c) => hover(e, c.name, c, true))
        .on("pointerleave", () => tip.style("opacity", 0)))
      .classed("active", (c) => c.key === selected.city)
      .style("left", (c) => `${transform.applyX(c.x) * s}px`)
      .style("top", (c) => `${transform.applyY(c.y) * s}px`)
      .order();
  }

  function zoomTo(feature) {
    if (!feature) return svg.transition().duration(ms(900)).ease(d3.easeCubicInOut).call(zoom.transform, d3.zoomIdentity);
    const [[x0, y0], [x1, y1]] = path.bounds(mainland(feature));
    const k = Math.max(1, Math.min(60, 0.8 / Math.max((x1 - x0) / W, (y1 - y0) / H)));
    zoomPoint((x0 + x1) / 2, (y0 + y1) / 2, k);
  }
  function zoomPoint(x, y, k) {
    const t = d3.zoomIdentity.translate(W / 2, H / 2).scale(k).translate(-x, -y);
    svg.transition().duration(ms(1000)).ease(d3.easeCubicInOut).call(zoom.transform, t);
  }

  function select(country, state = null, city = null) {
    selected = {country, state, city};
    const usView = country === US;
    stateLayer.style("pointer-events", usView ? "all" : "none").transition().duration(ms(500)).style("opacity", usView ? 1 : 0);
    countryPaths.classed("dim", (f) => country !== null && f.properties.name !== country).classed("active", (f) => f.properties.name === country);
    statePaths.classed("dim", (f) => state !== null && f.properties.name !== state).classed("active", (f) => f.properties.name === state);
    cityDots.classed("active", (c) => c.key === city);
    tip.style("opacity", 0);
    const c = city && data.cities.find((d) => d.key === city);
    // a country too small for the map still gets its panel, the view just stays where it is
    if (c) zoomPoint(c.x, c.y, Math.max(transform.k, 24));
    else if (state) zoomTo(stateByName.get(state));
    else if (!country) zoomTo(null);
    else if (byName.has(country)) zoomTo(byName.get(country));
    renderPanel();
    renderLegend();
    drawFacesSoon();
  }

  function back() {
    if (selected.city) select(selected.country, selected.state);
    else if (selected.state) select(US);
    else if (selected.country) select(null);
  }

  function renderLegend() {
    const map = selected.country === US ? data.states : data.countries;
    const max = d3.max(map.values(), (d) => d.value) ?? 1;
    legend.node().replaceChildren(html`<div>
      <span class="wm-ramp" style=${`background: linear-gradient(90deg, ${ramp[0]}, ${ramp[1]})`}></span>
      <span class="wm-scale"><span>1</span><span>${num(max)} ${data.unit}${selected.country === US ? " per state" : ""}</span></span>
      <span class="wm-dotkey"><i></i> birth city · zoom in to see faces</span>
    </div>`);
  }

  function renderPanel() {
    const {country, state, city} = selected;
    const c = city && data.cities.find((d) => d.key === city);
    const crumb = (label, go) => (go ? html`<button type="button" onclick=${go}>${label}</button>` : html`<b>${label}</b>`);
    const crumbs = [crumb("World", country ? () => select(null) : null)];
    if (country) crumbs.push(crumb(short(country), state || city ? () => select(country) : null));
    if (state) crumbs.push(crumb(state, city ? () => select(US, state) : null));
    if (city) crumbs.push(crumb(c ? c.name.split(", ")[0] : "City", null));
    const entry = city ? c : state ? data.states.get(state) : country ? data.countries.get(country) : null;
    const value = (p) => (data.measure === "players" ? `${num(p.points)} pts` : num(p[data.measure]));

    let body;
    if (!country) {
      const top = [...data.countries].sort((a, b) => b[1].value - a[1].value).slice(0, 15);
      body = html`<p class="wm-hint">Click a country or a city dot on the map, or a country here, to zoom in and see its players.</p>
        <div class="wm-list">${top.map(([name, d], k) => html`<button type="button" class="wm-row rise" style=${`--i:${k}`} onclick=${() => select(name)}>
          <span class="rank">${k + 1}</span><span class="wm-name">${short(name)}</span><span class="wm-val">${num(d.value)}</span>
        </button>`)}</div>`;
    } else if (!entry) {
      body = html`<p class="wm-hint">Nobody born here in this range.</p>`;
    } else {
      const cities = city ? [] : data.cities.filter((d) => d.country === country && (!state || d.state === state)).sort((a, b) => b.value - a.value).slice(0, 8);
      body = html`<div class="wm-total"><span class="big">${num(entry.value)}</span> ${data.unit} · ${pct(entry.value / data.total)} of the league</div>
        ${cities.length > 1 ? html`<div class="wm-chips">${cities.map((d) => html`<button type="button" onclick=${() => select(d.country, d.state, d.key)}>${d.name.split(", ")[0]} <span>${d.players.length}</span></button>`)}</div>` : ""}
        <div class="wm-list">${entry.players.map((p, k) => html`<div class="wm-row rise" style=${`--i:${Math.min(k, 30)}`}>
          <span class="rank">${k + 1}</span>${face(p)}
          <span class="wm-name"><b>${p.player}</b><small>${[p.birth_city, p.birth_state].filter(Boolean).join(", ")}</small></span>
          <span class="abbr">${p.team}</span><span class="wm-val">${value(p)}</span>
        </div>`)}</div>`;
    }
    panel.node().replaceChildren(html`<div class="wm-crumbs">${crumbs.flatMap((x, k) => (k ? [html`<span>›</span>`, x] : [x]))}</div>`, body);
  }

  // data: {countries, states: Map name -> {value, players}, cities: [{key, name, country, state, lat, lon, value, players}], unit, total, measure}
  function update(next) {
    data = next;
    for (const c of data.cities) [c.x, c.y] = projection([c.lon, c.lat]);
    radius = d3.scaleSqrt([0, d3.max(data.cities, (c) => c.value) ?? 1], [1.4, 9]);
    const cc = scale(data.countries), sc = scale(data.states);
    const delay = (f) => (intro ? ms(Math.max(0, path.centroid(f)[0]) * 1.4) : 0); // first draw sweeps west to east
    countryPaths.transition().duration(ms(intro ? 900 : 600)).delay(delay).attr("fill", (f) => fill(cc, data.countries.get(f.properties.name)));
    statePaths.transition().duration(ms(600)).attr("fill", (f) => fill(sc, data.states.get(f.properties.name)));
    cityDots = cityLayer.selectAll("circle")
      .data(data.cities.toSorted((a, b) => b.value - a.value), (c) => c.key) // small dots last, so on top
      .join((enter) => enter.append("circle")
        .on("pointermove", (e, c) => hover(e, c.name, c, true))
        .on("pointerleave", () => tip.style("opacity", 0))
        .on("click", (e, c) => (e.stopPropagation(), select(c.country, c.state, c.key))))
      .attr("class", "wm-city")
      .attr("cx", (c) => c.x).attr("cy", (c) => c.y)
      .classed("active", (c) => c.key === selected.city);
    sizeDots();
    cityLayer.transition().delay(ms(intro ? 900 : 0)).duration(ms(500)).style("opacity", 1);
    intro = false;
    renderPanel();
    renderLegend();
    drawFacesSoon();
  }

  return {node: root.node(), update};
}
