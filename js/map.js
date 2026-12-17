import {
  VB_W,
  VB_H,
  project,
  LAND,
  WEI,
  SHU,
  WU,
  YELLOW,
  YANGTZE,
  HUAI,
  QINLING,
  BATTLES,
  CAPITALS,
  STATE_LABELS,
} from "./geo.js";

const NS = "http://www.w3.org/2000/svg";

function svgEl(name, attrs) {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

function polyPath(points) {
  return points
    .map((p, i) => {
      const [x, y] = project(p[0], p[1]);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ") + " Z";
}

function curvePath(points) {
  const pts = points.map((p) => project(p[0], p[1]));
  if (!pts.length) return "";
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

function clampLabel(x, y) {
  return [
    Math.min(VB_W - 34, Math.max(34, x)),
    Math.min(VB_H - 36, Math.max(34, y)),
  ];
}

function makeButton(className, entry, zh, sub, extra) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = className;
  btn.dataset.entry = entry;
  if (extra) {
    for (const [key, value] of Object.entries(extra)) btn.dataset[key] = value;
  }
  const name = document.createElement("span");
  name.lang = "zh-Hans";
  name.textContent = zh;
  const small = document.createElement("small");
  small.textContent = sub;
  btn.append(name, small);
  return btn;
}

export function mountMap(root) {
  root.replaceChildren();

  const frame = document.createElement("div");
  frame.className = "map-frame";

  const stage = document.createElement("div");
  stage.className = "map-stage";

  const svg = svgEl("svg", {
    viewBox: `0 0 ${VB_W} ${VB_H}`,
    role: "img",
    "aria-label": "Cao Wei, Shu Han, and Eastern Wu around 230 CE, with the Yellow River and the Yangtze",
  });
  svg.style.pointerEvents = "none";

  svg.append(svgEl("rect", { width: VB_W, height: VB_H, fill: "#d5dde8" }));
  svg.append(svgEl("path", { d: polyPath(LAND), fill: "#f4ead6" }));
  svg.append(svgEl("path", { d: polyPath(WEI), fill: "rgba(70, 96, 128, 0.38)" }));
  svg.append(svgEl("path", { d: polyPath(SHU), fill: "rgba(27, 115, 92, 0.34)" }));
  svg.append(svgEl("path", { d: polyPath(WU), fill: "rgba(197, 51, 42, 0.30)" }));
  svg.append(svgEl("path", {
    d: polyPath(WEI),
    fill: "none",
    stroke: "rgba(26,18,12,0.45)",
    "stroke-width": "1.2",
  }));
  svg.append(svgEl("path", {
    d: polyPath(SHU),
    fill: "none",
    stroke: "rgba(26,18,12,0.45)",
    "stroke-width": "1.2",
  }));
  svg.append(svgEl("path", {
    d: polyPath(WU),
    fill: "none",
    stroke: "rgba(26,18,12,0.45)",
    "stroke-width": "1.2",
  }));
  svg.append(svgEl("path", {
    d: curvePath(QINLING),
    fill: "none",
    stroke: "#5c4632",
    "stroke-width": "2",
    "stroke-dasharray": "1.5 2.4",
    "stroke-linecap": "round",
  }));
  svg.append(svgEl("path", {
    d: curvePath(HUAI),
    fill: "none",
    stroke: "#5d6e86",
    "stroke-width": "1.6",
    "stroke-linecap": "round",
  }));
  svg.append(svgEl("path", {
    d: curvePath(YANGTZE),
    fill: "none",
    stroke: "#243044",
    "stroke-width": "2.6",
    "stroke-linecap": "round",
  }));
  svg.append(svgEl("path", {
    d: curvePath(YELLOW),
    fill: "none",
    stroke: "#a8742c",
    "stroke-width": "3.4",
    "stroke-linecap": "round",
  }));

  const riverLabels = [
    { line: YELLOW, lon: 115.5, text: "黄河", fill: "#6a4516", dy: -8 },
    { line: YANGTZE, lon: 115.4, text: "长江", fill: "#1c2838", dy: 14 },
    { line: HUAI, lon: 116.2, text: "淮河", fill: "#3d4c62", dy: -7 },
  ];
  for (const label of riverLabels) {
    const point = label.line.find((p) => Math.abs(p[0] - label.lon) < 0.35) || label.line[4];
    const [x, y] = project(point[0], point[1]);
    const text = svgEl("text", {
      x: x.toFixed(1),
      y: (y + label.dy).toFixed(1),
      fill: label.fill,
      "font-size": "11",
      "font-family": "Songti SC, Palatino, serif",
      "text-anchor": "middle",
    });
    text.textContent = label.text;
    svg.append(text);
  }

  const qin = project(107.4, 33.15);
  const qinText = svgEl("text", {
    x: qin[0].toFixed(1),
    y: (qin[1] - 8).toFixed(1),
    fill: "#5c4632",
    "font-size": "10",
    "font-family": "Songti SC, Palatino, serif",
  });
  qinText.textContent = "秦岭";
  svg.append(qinText);

  for (const battle of BATTLES) {
    const [x, y] = project(battle.lon, battle.lat);
    const [lx, ly] = clampLabel(x + battle.dx, y + battle.dy);
    svg.append(svgEl("line", {
      x1: x.toFixed(1),
      y1: y.toFixed(1),
      x2: lx.toFixed(1),
      y2: ly.toFixed(1),
      stroke: "rgba(26,18,12,0.55)",
      "stroke-width": "1",
    }));
    svg.append(svgEl("circle", {
      cx: x.toFixed(1),
      cy: y.toFixed(1),
      r: battle.playable ? "4.2" : "3.1",
      fill: battle.playable ? "#c5332a" : "#1a120c",
      stroke: battle.playable ? "#f0d48a" : "#f3e6cf",
      "stroke-width": battle.playable ? "1.6" : "1",
    }));
    const btn = makeButton(
      battle.playable ? "map-pin is-live" : "map-pin",
      battle.id,
      battle.zh,
      battle.playable ? "Play 可战" : "Coming Soon",
      { playable: battle.playable ? "true" : "false" }
    );
    btn.style.left = `${(lx / VB_W) * 100}%`;
    btn.style.top = `${(ly / VB_H) * 100}%`;
    btn.setAttribute(
      "aria-label",
      battle.playable
        ? `${battle.en} ${battle.zh}, playable`
        : `${battle.en} ${battle.zh}, Coming Soon`
    );
    stage.append(btn);
  }

  for (const cap of CAPITALS) {
    const [x, y] = project(cap.lon, cap.lat);
    svg.append(svgEl("rect", {
      x: (x - 2.2).toFixed(1),
      y: (y - 2.2).toFixed(1),
      width: "4.4",
      height: "4.4",
      fill: "#1a120c",
    }));
    const text = svgEl("text", {
      x: (x + cap.dx).toFixed(1),
      y: (y + cap.dy).toFixed(1),
      fill: "#1a120c",
      "font-size": "9",
      "font-family": "Songti SC, Palatino, serif",
    });
    text.textContent = cap.zh;
    svg.append(text);
  }

  for (const state of STATE_LABELS) {
    const [x, y] = project(state.lon, state.lat);
    const [lx, ly] = clampLabel(x, y);
    const btn = makeButton("map-state", state.id, state.zh, state.en, { state: state.id });
    btn.style.left = `${(lx / VB_W) * 100}%`;
    btn.style.top = `${(ly / VB_H) * 100}%`;
    btn.setAttribute("aria-label", `${state.en} ${state.zh} ${state.py}`);
    stage.append(btn);
  }

  const north = svgEl("text", {
    x: "332",
    y: "40",
    fill: "#1a120c",
    "font-size": "12",
    "font-family": "Songti SC, Palatino, serif",
    "text-anchor": "middle",
  });
  north.textContent = "北";
  svg.append(svgEl("path", { d: "M332 22 L337 34 L327 34 Z", fill: "#1a120c" }));
  svg.append(north);

  const caption = svgEl("text", {
    x: "18",
    y: "428",
    fill: "#3a2a1e",
    "font-size": "9",
    "font-family": "Palatino, Songti SC, serif",
  });
  caption.textContent = "约公元230年 · circa 230 CE";
  svg.append(caption);

  stage.prepend(svg);

  const legend = document.createElement("div");
  legend.className = "map-legend";
  const items = [
    ["wei", "swatch swatch-wei", "曹魏 Cao Wei"],
    ["shu", "swatch swatch-shu", "蜀汉 Shu Han"],
    ["wu", "swatch swatch-wu", "东吴 Eastern Wu"],
    ["baima", "dot dot-live", "白马可战"],
    ["chibi", "dot dot-live", "赤壁可战"],
    ["atlas", "dot", "Coming Soon 尚未出战"],
  ];
  for (const [entry, markClass, label] of items) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "legend-btn";
    btn.dataset.entry = entry;
    const mark = document.createElement("i");
    mark.className = markClass;
    mark.setAttribute("aria-hidden", "true");
    btn.append(mark, document.createTextNode(label));
    legend.append(btn);
  }

  const note = document.createElement("p");
  note.className = "map-caption";
  note.append(
    document.createTextNode("Borders circa 230 CE, after Yiling and before Shu fell. Pins for 200 and 208 sit on that later map. Baima and Red Cliffs can be fought. "),
  );
  const zh = document.createElement("span");
  zh.lang = "zh-Hans";
  zh.textContent = "约公元230年。200年与208年的战地标在后来的疆界上。简图，不是实测军图。";
  note.append(zh);

  frame.append(stage, legend, note);
  root.append(frame);
}
