/**
 * Dessin des tranchées, des barbelés et des murs de guerre (béton, ruine).
 *
 * Une tranchée est un chemin de la carte marqué `trench` : elle se déplace, se courbe, s'élargit et
 * se gomme comme lui. Toutes les tranchées sont réunies avant d'être dessinées : leurs croisements
 * sont ouverts. Du dehors vers le fond : déblai de terre, sacs de sable, parois de planches et leurs
 * poteaux, fond de boue et flaques, caillebotis. Lumière du nord-ouest.
 * Un chemin marqué `wire` est un réseau de barbelés, un mur `style` : "concrete" ou "ruin".
 */
import * as poly from "./poly.js";
import { mulberry32 } from "./catalog.js";
import { flattenNodes } from "./curves.js";
import { blot, bagRow } from "./war-props.js";
import { up, CAST } from "./depth.js";

const f = (n) => Math.round(n * 100) / 100;
const WOOD = ["#5e4a33", "#6a543a", "#54412c", "#725b40", "#4a3926"];

/** Terre retournée d'un biome : boue, sable ou neige sale. */
const FAMILY = { desert: "sand", savanna: "sand", lavender: "sand", canyonsand: "sand", taiga: "snow", highmountain: "snow" };
export const churnSoil = (biomeId) => ({ sand: "churnsand", snow: "churnsnow" }[FAMILY[biomeId]] ?? "churn");
const EARTH = {
  churn: { spoil: "#54412d", light: "#8a7152", clod: "#40301f", floor: "#1d140c", water: "#3a4131" },
  churnsand: { spoil: "#94744a", light: "#cfae78", clod: "#7a5c38", floor: "#4a341d", water: "#5a5440" },
  churnsnow: { spoil: "#6f655b", light: "#c6ccd2", clod: "#4a3f35", floor: "#211a15", water: "#7f929c" }
};

const seedOf = (id) => { let h = 2166136261; for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const pathD = (rings) => rings.map((r) => { let d = `M${f(r[0])} ${f(r[1])}`; for (let k = 2; k < r.length; k += 2) d += `L${f(r[k])} ${f(r[k + 1])}`; return d + "Z"; }).join("");
const linePts = (q, tol = 0.02) => { const p = flattenNodes(q.nodes, q.closed, tol); return q.closed ? [...p, p[0]] : p; };
const inBox = (map, x, y, m = 1) => x > -m && y > -m && x < map.width + m && y < map.height + m;

/** Bande des tranchées (réunies), en anneaux. walled : seulement celles qui ont un mur Foundry. */
export function trenchRings(map, { walled = false } = {}) {
  const strokes = [];
  for (const q of map.paths ?? []) if (q.trench && (!walled || q.walled)) { const p = linePts(q); if (p.length > 1) strokes.push(...poly.strokeRings(p, q.width / 2)); }
  if (!strokes.length) return [];
  // Un îlot de terre minuscule entre deux tranchées qui se croisent s'effondre.
  const rings = poly.union([], strokes), areas = rings.map((r) => poly.ringArea(r));
  const outer = Math.sign(areas.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0));
  return rings.filter((_, k) => Math.sign(areas[k]) === outer || Math.abs(areas[k]) > 2.5);
}

/** Points tous les `step` le long d'une ligne : position, direction, abscisse. */
export function along(pts, step, start = 0) {
  const out = [];
  let acc = 0, next = start;
  for (let k = 0; k + 1 < pts.length; k++) {
    const [ax, ay] = pts[k], [bx, by] = pts[k + 1], L = Math.hypot(bx - ax, by - ay);
    if (!L) continue;
    while (next <= acc + L) { const t = (next - acc) / L; out.push({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t, dx: (bx - ax) / L, dy: (by - ay) / L, s: next }); next += step; }
    acc += L;
  }
  return out;
}

/** Contour échantillonné ; n pointe vers le dehors de la tranchée. */
function outline(rings, step) {
  return rings.map((r) => {
    const pts = poly.ringPoints(r);
    pts.push(pts[0]);
    const s = along(pts, step), N = s.length;
    if (N < 3) return [];
    const list = s.map((p, k) => { const a = s[(k + N - 1) % N], b = s[(k + 1) % N], dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1; return { x: p.x, y: p.y, s: p.s, tx: dx / L, ty: dy / L, nx: dy / L, ny: -dx / L }; });
    const p = list[Math.floor(N / 2)];
    if (poly.pointInRings(rings, p.x + p.nx * 0.06, p.y + p.ny * 0.06)) for (const q of list) { q.nx = -q.nx; q.ny = -q.ny; }
    return list;
  });
}

let cache = { key: null, svg: "" };

/** Toutes les tranchées de la carte. */
export function renderTrenches(map, prefix = "cad") {
  const list = (map.paths ?? []).filter((q) => q.trench);
  if (!list.length) return "";
  const gaps = (map.props ?? []).filter((p) => p.type === "ladder").map((p) => [p.x, p.y, 0.75 * p.k]);
  for (const q of map.paths) if (q.planks) for (const p of along(linePts(q), 0.5)) gaps.push([p.x, p.y, q.width / 2 + 0.2]);
  const key = JSON.stringify([prefix, map.width, map.height, map.biome?.id, list, gaps]);
  if (cache.key !== key) cache = { key, svg: draw(map, prefix, list, gaps) };
  return cache.svg;
}

function draw(map, prefix, list, gaps) {
  const soil = churnSoil(map.biome?.id), E = EARTH[soil], snow = soil === "churnsnow";
  const F = trenchRings(map), d = pathD(F), id = (k) => `${prefix}-tr${k}`, rand = mulberry32(seedOf(list[0].id) + list.length);
  const region = `filterUnits="userSpaceOnUse" x="-2" y="-2" width="${map.width + 4}" height="${map.height + 4}"`;
  let out = `<defs><clipPath id="${id("clip")}"><path d="${d}" clip-rule="nonzero"/></clipPath>`
    + `<filter id="${id("soft")}" ${region}><feGaussianBlur stdDeviation="0.28"/></filter><filter id="${id("fine")}" ${region}><feGaussianBlur stdDeviation="0.1"/></filter></defs>`;

  // Déblai : la terre sortie du trou, en talus de chaque côté.
  const stroke = (w, color, o, extra = "") => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-opacity="${o}" stroke-linejoin="round" ${extra}/>`;
  out += `<g filter="url(#${id("soft")})">${stroke(2.6, "#0c0805", 0.35, `${CAST} transform="translate(0.22 0.26)"`)}${stroke(2.3, E.spoil, 0.95)}${stroke(1.0, E.light, 0.4, `transform="translate(-0.3 -0.34)"`)}</g>`;
  const edge = outline(F, 0.1), clods = ["", "", ""];
  for (const ring of edge) for (const p of ring) {
    if (rand() > 0.55 || !inBox(map, p.x, p.y)) continue;
    const o = 0.35 + rand() * rand() * 1.3, s = 0.02 + rand() * 0.055, x = p.x + p.nx * o, y = p.y + p.ny * o;
    clods[0] += blot(x + 0.02, y + 0.03, s, rand, 0.3, 5);
    clods[1] += blot(x, y, s, rand, 0.3, 5);
    clods[2] += blot(x - s * 0.3, y - s * 0.35, s * 0.4, rand, 0.2, 4);
  }
  out += `<path d="${clods[0]}" fill="#0c0805" fill-opacity="0.45"/><path data-z="+0.06~0.01" d="${clods[1]}" fill="${E.clod}"/><path d="${clods[2]}" fill="${E.light}" fill-opacity="0.7"/>`;

  // Fond : boue sombre, flaques, puis caillebotis.
  let inner = `<path d="${d}" fill="${E.floor}"/><path d="${d}" fill="url(#${prefix}-t-${soil})" fill-opacity="0.6"/>`;
  let pools = "", glints = "", boards = "", rails = "";
  const drawn = [];
  for (const q of list) {
    const pts = linePts(q), r = mulberry32(seedOf(q.id)), w = q.width, bw = Math.min(1.05, w * 0.42);
    const free = drawn.length ? (x, y) => !poly.pointInRings(drawn, x, y) : () => true;
    for (const p of along(pts, 1.1, 0.4)) {
      if (r() > 0.38 || !inBox(map, p.x, p.y)) continue;
      const side = r() < 0.5 ? -1 : 1, o = side * w * (0.1 + r() * 0.24), x = p.x - p.dy * o, y = p.y + p.dx * o, s = 0.16 + r() * 0.3;
      pools += blot(x, y, s, r, 0.28, 10);
      glints += `M${f(x - s * 0.4)} ${f(y - s * 0.1)}q${f(s * 0.35)} ${f(-s * 0.2)} ${f(s * 0.75)} 0`;
    }
    let run = [];
    const flush = () => {
      if (run.length > 2) for (const k of [-0.32, 0.32]) rails += run.map((p, i) => `${i ? "L" : "M"}${f(p.x - p.dy * bw * k)} ${f(p.y + p.dx * bw * k)}`).join("");
      run = [];
    };
    let hole = 0;
    for (const p of along(pts, 0.19, 0.1)) {
      // Caillebotis : planches en travers, quelques-unes parties, des trous plus longs dans la boue.
      if (hole <= 0 && r() < 0.012) hole = 4 + Math.floor(r() * 9);
      if (hole-- > 0 || !inBox(map, p.x, p.y) || !free(p.x, p.y)) { flush(); continue; }
      run.push(p);
      if (r() < 0.05) continue;
      const a = (Math.atan2(p.dy, p.dx) * 180) / Math.PI + (r() - 0.5) * 8, L = bw * (0.9 + r() * 0.2), th = 0.125 + r() * 0.025;
      boards += `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(a)})"><rect data-z="0.12" data-m="wood" x="${f(-th / 2)}" y="${f(-L / 2)}" width="${f(th)}" height="${f(L)}" fill="${WOOD[Math.floor(r() * 5)]}" stroke="#150e07" stroke-width="0.02"/><path d="M${f(-th * 0.25)} ${f(-L / 2 + 0.04)}V${f(L / 2 - 0.06)}" stroke="#d8c39a" stroke-opacity="0.22" stroke-width="0.02"/></g>`;
    }
    flush();
    drawn.push(...poly.strokeRings(pts, bw / 2 + 0.08));
  }
  inner += `<path d="${pools}" fill="#0c0805" fill-opacity="0.6" stroke="#0c0805" stroke-opacity="0.4" stroke-width="0.08"/><path data-z="+-0.07~0" d="${pools}" fill="${E.water}"/><path d="${glints}" fill="none" stroke="#cdd3bd" stroke-opacity="0.45" stroke-width="0.025" stroke-linecap="round"/>`
    + `<path d="${rails}" fill="none" stroke="#0c0805" stroke-opacity="0.6" stroke-width="0.17" transform="translate(0.05 0.07)"/><path data-z="0.07" data-m="wood" d="${rails}" fill="none" stroke="#33271a" stroke-width="0.09"/>${boards}`;

  // Parois : planches debout tenues par des poteaux, quelques-unes tombées (la terre se voit).
  let seams = "", posts = "", tops = "", holes = "";
  const tones = ["", "", "", "", ""];
  for (const ring of outline(F, 0.17)) ring.forEach((p, k) => {
    if (!inBox(map, p.x, p.y, 0.4)) return;
    const at = (t, i) => `${f(p.x + p.tx * t - p.nx * i)} ${f(p.y + p.ty * t - p.ny * i)}`, depth = 0.27 + rand() * 0.06;
    if (rand() < 0.045) holes += `M${at(-0.09, 0)}L${at(0.09, 0)}L${at(0.09, depth)}L${at(-0.09, depth)}Z`;
    else tones[Math.floor(rand() * 5)] += `M${at(-0.095, 0)}L${at(0.095, 0)}L${at(0.095, depth)}L${at(-0.095, depth)}Z`;
    seams += `M${at(0.088, 0)}L${at(0.088, depth)}`;
    if (k % 7 === 3) { posts += `M${at(0, 0.02)}L${at(0, 0.38)}`; tops += `M${at(-0.03, 0.05)}L${at(-0.03, 0.34)}`; }
  });
  inner += `<g filter="url(#${id("fine")})">${stroke(1.05, "#050302", 0.6)}</g>` + stroke(0.6, "#1c130b", 1)
    + tones.map((t, k) => `<path d="${t}" fill="${WOOD[k]}"/>`).join("") + `<path data-z="+-0.12" d="${holes}" fill="${E.clod}"/><path data-z="+-0.04" d="${seams}" stroke="#120b06" stroke-width="0.028" fill="none"/>`
    + `<path data-z="+0.14~0.06" data-m="wood" d="${posts}" stroke="#120b06" stroke-width="0.15" stroke-linecap="round" fill="none"/><path d="${posts}" stroke="#5a452e" stroke-width="0.105" stroke-linecap="round" fill="none"/><path d="${tops}" stroke="#a48c66" stroke-opacity="0.6" stroke-width="0.025" fill="none"/>`
    // Dans l'éditeur, l'ombre du bord nord-ouest tombe au fond, la paroi sud-est prend la lumière.
    + `<g filter="url(#${id("fine")})">${stroke(0.95, "#050302", 0.62, `${CAST} transform="translate(0.24 0.28)"`)}</g>` + stroke(0.1, "#e2cfa4", 0.22, `transform="translate(-0.09 -0.1)"`);
  out += `<g clip-path="url(#${id("clip")})">${inner}</g>` + stroke(0.05, "#120b06", 0.9);

  // Sacs de sable : une rangée au bord, une seconde par endroits, rien devant une échelle ou un pont.
  const back = [], front = [];
  outline(F, 0.43).forEach((ring, n) => ring.forEach((p, k) => {
    if (!inBox(map, p.x, p.y, 0.3) || gaps.some(([x, y, g]) => Math.hypot(p.x - x, p.y - y) < g)) return;
    const wave = Math.sin(k * 0.21 + n * 2.1) + Math.sin(k * 0.083 + n), a = Math.atan2(p.ty, p.tx) + (rand() - 0.5) * 0.24;
    const put = (o, arr) => { const x = p.x + p.nx * o, y = p.y + p.ny * o; if (!poly.pointInRings(F, x, y)) arr.push({ x, y, a }); };
    if (wave > -1.35 && rand() > 0.03) put(0.17 + rand() * 0.04, front);
    if (wave > 0.1 && rand() > 0.06) put(0.43 + rand() * 0.06, back);
  }));
  return out + bagRow(back, rand, { snow }) + bagRow(front, rand, { snow, z: 0.3 });
}

/** Réseaux de barbelés : piquets croisés, rouleaux de fil et leurs barbes. */
export function renderWires(map) {
  let shadow = "", dark = "", steel = "", barbs = "", posts = "";
  for (const q of map.paths ?? []) {
    if (!q.wire) continue;
    const pts = linePts(q), r = mulberry32(seedOf(q.id)), R = q.width / 2;
    let coil = "", taut = ["", ""], th = r() * 6;
    along(pts, 0.05).forEach((p, k) => {
      th += 0.62 + r() * 0.06;
      const wob = 1 + Math.sin(k * 0.05) * 0.15, u = Math.cos(th) * R * 0.55, v = Math.sin(th) * R * wob;
      const x = p.x + p.dx * u - p.dy * v, y = p.y + p.dy * u + p.dx * v;
      coil += `${k ? "L" : "M"}${f(x)} ${f(y)}`;
      if (k % 5 === 2) { const a = r() * 3.14, c = Math.cos(a) * 0.045, s = Math.sin(a) * 0.045; barbs += `M${f(x - c)} ${f(y - s)}L${f(x + c)} ${f(y + s)}M${f(x + s)} ${f(y - c)}L${f(x - s)} ${f(y + c)}`; }
    });
    for (const p of along(pts, 1.7, 0.1)) {
      const a = r() * 0.5 - 0.25, c = Math.cos(a), s = Math.sin(a), ex = (u, v) => `${f(p.x + (u * c - v * s) * p.dx - (u * s + v * c) * p.dy)} ${f(p.y + (u * c - v * s) * p.dy + (u * s + v * c) * p.dx)}`;
      posts += `M${ex(-0.16, -R * 1.1)}L${ex(0.16, R * 1.1)}M${ex(0.16, -R * 1.1)}L${ex(-0.16, R * 1.1)}`;
      [-0.55, 0.55].forEach((v, k) => { taut[k] += `${taut[k] ? "L" : "M"}${ex(0, v * R)}`; });
    }
    dark += coil + taut.join("");
    steel += coil + taut.join("");
    shadow += coil;
  }
  if (!dark) return "";
  const p = (d, c, w, o = 1, extra = "") => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-opacity="${o}" stroke-linejoin="round" stroke-linecap="round" ${extra}/>`;
  return p(shadow + posts, "#0a0604", 0.05, 0.4, `transform="translate(0.08 0.1)"`) + up("0.5~0.1", p(posts, "#140d07", 0.15), "wood") + p(posts, "#6a5239", 0.095) + p(dark, "#120d0a", 0.058) + p(steel, "#a3968b", 0.026) + p(barbs, "#120d0a", 0.05) + p(barbs, "#c4b6a6", 0.022);
}

/**
 * Mur de béton (blockhaus : épais, créneau de tir au milieu des longs côtés) ou de ruine (moellons
 * et briques inégaux, bouts effondrés).
 * @param {number[][]} pts  ligne du mur, portes retirées
 */
export function styledWall(pts, style, seed) {
  const r = mulberry32(seed), r2 = mulberry32(seed + 1), d = pts.map(([x, y], k) => `${k ? "L" : "M"}${f(x)} ${f(y)}`).join("");
  const s = (c, w, o = 1, t = "") => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-opacity="${o}" stroke-linejoin="${style === "ruin" ? "round" : "miter"}" stroke-linecap="${style === "ruin" ? "round" : "square"}" ${t}/>`;
  let out = s("#000", 0.85, 0.35, `${CAST} transform="translate(0.12 0.15)"`);
  if (style === "concrete") {
    out += up(2, s("#1d1b17", 0.86), "stone") + s("#858073", 0.76) + s("#a39d8c", 0.42, 0.55, `transform="translate(-0.05 -0.06)"`);
    let marks = "", stain = "", slits = "";
    for (const p of along(pts, 0.55, 0.3)) { const o = (r() - 0.5) * 0.5; if (r() < 0.6) marks += `M${f(p.x - p.dy * o)} ${f(p.y + p.dx * o)}l${f((r() - 0.5) * 0.4)} ${f((r() - 0.5) * 0.4)}`; if (r() < 0.35) stain += blot(p.x - p.dy * o, p.y + p.dx * o, 0.05 + r() * 0.12, r, 0.35, 8); }
    for (let k = 0; k + 1 < pts.length; k++) {
      const [ax, ay] = pts[k], [bx, by] = pts[k + 1], L = Math.hypot(bx - ax, by - ay);
      if (L > 3) slits += `<rect data-z="+-0.7" x="-0.55" y="-0.2" width="1.1" height="0.4" fill="#0b0907" stroke="#3a372f" stroke-width="0.04" transform="translate(${f((ax + bx) / 2)} ${f((ay + by) / 2)}) rotate(${f((Math.atan2(by - ay, bx - ax) * 180) / Math.PI)})"/>`;
    }
    return out + `<path d="${stain}" fill="#4a4438" fill-opacity="0.5"/><path d="${marks}" stroke="#3b372e" stroke-width="0.022" fill="none"/>${slits}`;
  }
  out += up(0.65, s("#1e1813", 0.6), "stone") + s("#5a5047", 0.48);
  for (const p of along(pts, 0.2, 0.04)) for (const side of [-0.13, 0.13]) {
    if (r() < 0.08) continue;
    const o = side + (r() - 0.5) * 0.06, w = 0.17 + r() * 0.07, h = 0.2 + r() * 0.07;
    out += `<rect data-z="${f(0.75 + r2() * 0.65)}" data-m="stone" x="${f(-w / 2)}" y="${f(-h / 2)}" width="${f(w)}" height="${f(h)}" rx="0.03" fill="${["#8a8378", "#77716a", "#969083", "#7d4a38", "#8a5542", "#69645d"][Math.floor(r() * 6)]}" stroke="#241d17" stroke-width="0.02" transform="translate(${f(p.x - p.dy * o)} ${f(p.y + p.dx * o)}) rotate(${f((Math.atan2(p.dy, p.dx) * 180) / Math.PI + (r() - 0.5) * 16)})"/>`;
  }
  // Éboulis au pied, surtout aux deux bouts.
  let bits = "";
  for (const end of [pts[0], pts.at(-1)]) for (let k = 0; k < 9; k++) bits += blot(end[0] + (r() - 0.5) * 1.1, end[1] + (r() - 0.5) * 1.1, 0.04 + r() * 0.09, r, 0.3, 5);
  for (const p of along(pts, 0.7)) bits += blot(p.x + (r() - 0.5) * 1.3, p.y + (r() - 0.5) * 1.3, 0.03 + r() * 0.06, r, 0.3, 5);
  return out + `<path d="${bits}" transform="translate(0.03 0.04)" fill="#0c0805" fill-opacity="0.45"/><path data-z="0.1~0.02" data-m="stone" d="${bits}" fill="#7f776b" stroke="#2a221b" stroke-width="0.018"/>`;
}
