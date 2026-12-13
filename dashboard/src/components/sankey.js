import * as d3 from "npm:d3";
import {sankey, sankeyLinkHorizontal} from "npm:d3-sankey";

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const ms = (t) => (reduceMotion ? 0 : t);
const W = 960, H = 540, TOP = 28;
const num = d3.format(","), pct = d3.format(".0%");

// A Sankey that stays on the page: new data morphs nodes and flows into place.
// nodes: [{id, name, stage, order, color}], links: [{source, target, value}] (ids). onPick(node or link) on click.
export function sankeyChart({onPick, stages}) {
  const layout = sankey().nodeId((d) => d.id).nodeWidth(14).nodePadding(16)
    .nodeSort((a, b) => a.order - b.order).linkSort(null)
    .extent([[1, TOP], [W - 1, H - 4]]);
  const wrap = d3.create("div").attr("class", "sankey");
  const svg = wrap.append("svg").attr("viewBox", [0, 0, W, H]).attr("role", "img");
  const heads = svg.append("g").attr("class", "sk-heads");
  const linkLayer = svg.append("g").attr("class", "sk-links");
  const nodeLayer = svg.append("g");
  const labelLayer = svg.append("g").attr("class", "sk-labels");
  const tip = wrap.append("div").attr("class", "sk-tip").style("opacity", 0);
  let graph, picked = null;

  const linkKey = (l) => `${l.source.id}>${l.target.id}`;
  // what a flow's path needs, so a transition can morph one shape into the next
  const geom = (l) => ({y0: l.y0, y1: l.y1, width: l.width, x0: l.source.x1, x1: l.target.x0});
  const pathOf = (g) => sankeyLinkHorizontal()({y0: g.y0, y1: g.y1, source: {x1: g.x0}, target: {x0: g.x1}});

  function show(e, html) {
    const [x, y] = d3.pointer(e, wrap.node());
    tip.style("opacity", 1).style("left", `${x + 14}px`).style("top", `${y + 14}px`).html(html);
  }
  function focus(test) {
    linkLayer.selectAll("path").classed("faded", test ? (l) => !test(l) : false);
  }

  function update({nodes, links}) {
    graph = layout({nodes: nodes.map((d) => ({...d})), links: links.filter((l) => l.value > 0).map((d) => ({...d}))});
    const stageTotal = d3.rollup(graph.nodes, (v) => d3.sum(v, (d) => d.value), (d) => d.stage);
    const last = d3.max(graph.nodes, (d) => d.stage);
    const t = svg.transition().duration(ms(800)).ease(d3.easeCubicInOut);

    heads.selectAll("text").data(stages.slice(0, last + 1)).join("text")
      .attr("x", (d, k) => (k === 0 ? 0 : k === last ? W : (W * k) / last))
      .attr("y", 12).attr("text-anchor", (d, k) => (k === 0 ? "start" : k === last ? "end" : "middle")).text((d) => d);

    linkLayer.selectAll("path").data(graph.links, linkKey).join(
      (enter) => enter.append("path")
        .attr("d", (l) => pathOf({...geom(l), width: 0}))
        .each(function (l) { this.__geom = {...geom(l), width: 0}; })
        .attr("stroke-width", 0)
        .on("pointermove", (e, l) => {
          focus((x) => x === l);
          show(e, `<b>${l.source.name} → ${l.target.name}</b><br>${num(l.value)} player-seasons<br>${pct(l.value / l.source.value)} of ${l.source.name}`);
        })
        .on("pointerleave", () => (focus(null), tip.style("opacity", 0)))
        .on("click", (e, l) => pick(l)),
      (update) => update,
      (exit) => exit.transition(t).attr("stroke-width", 0).remove()
    )
      .attr("stroke", (l) => l.source.color)
      .classed("picked", (l) => picked === linkKey(l))
      .transition(t)
      .attr("stroke-width", (l) => Math.max(1, l.width))
      .attrTween("d", function (l) {
        const i = d3.interpolate(this.__geom, geom(l));
        this.__geom = geom(l);
        return (k) => pathOf(i(k));
      });

    nodeLayer.selectAll("rect").data(graph.nodes, (d) => d.id).join(
      (enter) => enter.append("rect").attr("x", (d) => d.x0).attr("y", (d) => (d.y0 + d.y1) / 2).attr("height", 0)
        .attr("width", (d) => d.x1 - d.x0).attr("rx", 3)
        .on("pointermove", (e, d) => {
          focus((l) => l.source.id === d.id || l.target.id === d.id);
          show(e, `<b>${d.name}</b><br>${num(d.value)} player-seasons · ${pct(d.value / stageTotal.get(d.stage))}<br><span>Click to see the players</span>`);
        })
        .on("pointerleave", () => (focus(null), tip.style("opacity", 0)))
        .on("click", (e, d) => pick(d)),
      (update) => update,
      (exit) => exit.transition(t).attr("height", 0).remove()
    )
      .attr("fill", (d) => d.color)
      .classed("picked", (d) => picked === d.id)
      .transition(t)
      .attr("x", (d) => d.x0).attr("y", (d) => d.y0).attr("height", (d) => Math.max(1, d.y1 - d.y0));

    labelLayer.selectAll("text").data(graph.nodes, (d) => d.id).join(
      (enter) => enter.append("text").attr("y", (d) => (d.y0 + d.y1) / 2).attr("opacity", 0)
        .call((s) => s.append("tspan").attr("class", "sk-name"))
        .call((s) => s.append("tspan").attr("class", "sk-val").attr("dx", 6)),
      (update) => update,
      (exit) => exit.transition(t).attr("opacity", 0).remove()
    )
      .attr("x", (d) => (d.stage === last ? d.x0 - 6 : d.x1 + 6))
      .attr("text-anchor", (d) => (d.stage === last ? "end" : "start"))
      .call((s) => s.select(".sk-name").text((d) => d.name))
      .call((s) => s.select(".sk-val").text((d) => `${num(d.value)} · ${pct(d.value / stageTotal.get(d.stage))}`))
      .transition(t)
      .attr("y", (d) => (d.y0 + d.y1) / 2).attr("dy", "0.35em").attr("opacity", (d) => (d.y1 - d.y0 < 9 ? 0 : 1));

    svg.attr("aria-label", `Flow of ${num(d3.sum(graph.nodes.filter((d) => d.stage === 0), (d) => d.value))} player-seasons from draft slot to role`);
  }

  function pick(x) {
    picked = x.id ?? linkKey(x);
    nodeLayer.selectAll("rect").classed("picked", (d) => picked === d.id);
    linkLayer.selectAll("path").classed("picked", (l) => picked === linkKey(l));
    onPick?.(x.id ? {node: x.id} : {source: x.source.id, target: x.target.id});
  }

  return {node: wrap.node(), update};
}
