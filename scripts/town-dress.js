/**
 * Mise en scène d'une agglomération : ce qui traîne devant les maisons, le marché, les lanternes, les
 * clôtures, et l'état « attaqué » (toits crevés ou en feu, impacts, sang, objets brisés).
 * Tout est fait d'objets et de murs ordinaires, retouchables à la main ; seules les traces au sol sont
 * dans map.finish.
 */
import * as M from "./model.js";
import { PROP_BY_ID } from "./catalog.js";
import { ruinTown } from "./town-ruin.js";

export const TOWN_STATES = ["intact", "attacked", "ruin"];
const DEG = 180 / Math.PI;
const pick = (list, rand) => list[Math.floor(rand() * list.length)];

/** Distance d'un point à un polygone (négative dedans). */
function polyDist(pts, x, y) {
  let d = Infinity, inside = false;
  for (let k = 0, j = pts.length - 1; k < pts.length; j = k++) {
    const [ax, ay] = pts[j], [bx, by] = pts[k], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    d = Math.min(d, Math.hypot(x - ax - dx * t, y - ay - dy * t));
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside ? -d : d;
}
const lineDist = (pts, x, y) => { let d = Infinity; for (let k = 0; k + 1 < pts.length; k++) { const [ax, ay] = pts[k], dx = pts[k + 1][0] - ax, dy = pts[k + 1][1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); d = Math.min(d, Math.hypot(x - ax - dx * t, y - ay - dy * t)); } return d; };

/** Place libre : grille de disques posés, maisons, rues. */
function ground(map, houses, lines) {
  const cells = new Map(), key = (x, y) => `${Math.floor(x / 4)},${Math.floor(y / 4)}`, near = (grid, x, y, reach) => { const out = []; for (let i = Math.floor((x - reach) / 4); i <= Math.floor((x + reach) / 4); i++) for (let j = Math.floor((y - reach) / 4); j <= Math.floor((y + reach) / 4); j++) out.push(...(grid.get(`${i},${j}`) ?? [])); return out; };
  const homes = new Map(), roads = new Map(), push = (g, k, v) => (g.get(k) ?? g.set(k, []).get(k)).push(v);
  for (const h of houses) { const xs = h.pts.map((p) => p[0]), ys = h.pts.map((p) => p[1]); for (let i = Math.floor(Math.min(...xs) / 4); i <= Math.floor(Math.max(...xs) / 4); i++) for (let j = Math.floor(Math.min(...ys) / 4); j <= Math.floor(Math.max(...ys) / 4); j++) push(homes, `${i},${j}`, h); }
  for (const q of lines) for (let k = 0; k + 1 < q.pts.length; k++) { const [a, b] = [q.pts[k], q.pts[k + 1]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2) || 1, seen = new Set(); for (let i = 0; i <= n; i++) { const c = key(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n); if (!seen.has(c)) { seen.add(c); push(roads, c, { pts: [a, b], half: q.width / 2 }); } } }
  const road = (x, y) => near(roads, x, y, 4).reduce((d, q) => Math.min(d, lineDist(q.pts, x, y) - q.half), Infinity);
  return {
    road,
    take(discs) { for (const [x, y, r] of discs) push(cells, key(x, y), [x, y, r]); },
    free: (discs, onRoad = -0.15) => discs.every(([x, y, r]) => x > r + 0.3 && y > r + 0.3 && x < map.width - r - 0.3 && y < map.height - r - 0.3
      && near(cells, x, y, 3).every(([u, v, q]) => Math.hypot(u - x, v - y) >= q + r - 0.04) && near(homes, x, y, 2).every((h) => polyDist(h.pts, x, y) >= r + 0.1) && road(x, y) >= r + onRoad)
  };
}
/** Disques qui couvrent un objet w × h tourné de a degrés. */
function discsOf(def, x, y, a, k = 1) {
  const w = def.w * k * 0.92, h = def.h * k * 0.92, r = Math.min(w, h) / 2, L = Math.max(w, h) / 2 - r, n = Math.max(1, Math.ceil((L * 2) / r) + 1), t = (a / DEG) + (w >= h ? 0 : Math.PI / 2);
  return Array.from({ length: n }, (_, i) => { const s = n > 1 ? -L + (2 * L * i) / (n - 1) : 0; return [x + Math.cos(t) * s, y + Math.sin(t) * s, r]; });
}

/**
 * @param {object} map
 * @param {() => number} rand
 * @param {{houses:{pts:number[][], face:number, door:number[]|null, role:string, wall:object}[], lines:{pts:number[][], width:number, lane?:boolean}[],
 *   place?:{x:number, y:number, r:number}|null, stalls?:number, gates?:number[][], gardens?:number[][][], urban?:boolean, attacked?:boolean, ruin?:boolean, biome?:string|null, inside?:(x:number, y:number)=>boolean}} o
 *   face : côté de la façade (indice du premier point) ; urban : rues pavées, lanternes, bacs de pierre
 */
export function dressTown(map, rand, { houses, lines, place = null, stalls = 0, gates = [], gardens = [], urban = false, attacked = false, ruin = false, biome = "plains", inside = () => true }) {
  const G = ground(map, houses, lines), added = [];
  const put = (type, x, y, a, { k = 1, force = false, road = -0.15, s = Math.floor(rand() * 997) } = {}) => {
    const discs = discsOf(PROP_BY_ID.get(type), x, y, a, k);
    if (!force && !G.free(discs, road)) return null;
    G.take(discs);
    const p = M.addProp(map, type, x, y, a, k, s);
    if (p) added.push(p);
    return p;
  };
  // Places déjà prises : la fontaine ou le puits, les arbres des cours.
  if (place) G.take([[place.x, place.y, place.hub ?? 1]]);
  for (const p of map.props) if (!p.b) G.take([[p.x, p.y, 0.45]]);
  for (const h of houses) if (h.door) G.take([[h.door[0], h.door[1], 0.75]]);

  // Marché : étals en cercle, l'avant vers l'extérieur de la place, marchandises derrière.
  if (place && stalls) {
    const a0 = rand() * 6.28;
    for (let k = 0; k < stalls; k++) for (let t = 0; t < 6; t++) {
      const a = a0 + (k / stalls) * 6.283 + (rand() - 0.5) * 0.35, r = place.r * (0.5 + rand() * 0.28), x = place.x + Math.cos(a) * r, y = place.y + Math.sin(a) * r, turn = (a + (rand() < 0.75 ? Math.PI : 0)) * DEG + 90 + (rand() - 0.5) * 14;
      if (!put("hstall", x, y, turn, { road: 0.1 })) continue;
      const c = Math.cos(turn / DEG), s = Math.sin(turn / DEG), at = (u, v) => [x + u * c - v * s, y + u * s + v * c];
      for (const [type, u, v] of [["hbasket", -1.9, -0.9], ["hcrates", 0.6, 2.6], ["hsacks", -1.2, 2.3], ["hbarrels", 2.6, 0.4]]) if (rand() < 0.42) { const [px, py] = at(u, v); put(type, px, py, turn + (rand() - 0.5) * 60, { k: 0.8, road: 0 }); }
      break;
    }
    if (rand() < 0.8) for (let t = 0; t < 8; t++) { const a = rand() * 6.28; if (put("hcart", place.x + Math.cos(a) * place.r * 0.8, place.y + Math.sin(a) * place.r * 0.8, rand() * 360, { road: 0 })) break; }
  }

  // Devant et autour de chaque maison.
  for (const h of houses) {
    const n = h.pts.length, [ax, ay] = h.pts[h.face], [bx, by] = h.pts[(h.face + 1) % n], L = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / L, uy = (by - ay) / L;
    // Vers l'extérieur : du côté où l'on sort du polygone.
    const m = [(ax + bx) / 2, (ay + by) / 2], out = polyDist(h.pts, m[0] - uy * 0.2, m[1] + ux * 0.2) > 0 ? 1 : -1, nx = -uy * out, ny = ux * out, a = Math.atan2(ny, nx) * DEG - 90;
    const along = (type, s, gap = 0.32, turn = 0, o = {}) => { const def = PROP_BY_ID.get(type), k = o.k ?? 1, deep = ((Math.abs(turn) % 180 === 90 ? def.w : def.h) * k) / 2; return put(type, ax + ux * s + nx * (gap + deep), ay + uy * s + ny * (gap + deep), a + turn, o); };
    const free = () => { for (let t = 0; t < 5; t++) { const s = 0.9 + rand() * Math.max(0, L - 1.8); if (!h.door || Math.hypot(ax + ux * s - h.door[0], ay + uy * s - h.door[1]) > 1.5) return s; } return null; };
    const some = (list, n0) => { for (let k = 0; k < n0; k++) { const s = free(); if (s !== null) { const [type, o] = pick(list, rand); along(type, s, 0.3, o?.turn ?? (rand() - 0.5) * 8, { k: o?.k ?? 0.85 }); } } };
    const side = [["hbarrels"], ["hcrates"], ["hsacks"], ["hbasket", { k: 0.8 }], ["vbench", { turn: 0, k: 1 }], ["hplanter", { turn: 90, k: 0.8 }]];
    if (h.role === "inn") { some([["hbarrels", { k: 1 }]], 2); some([["vbench", { turn: 0, k: 1 }]], 2); some([["vtrough", { turn: 0, k: 1 }]], 1); const s = free(); if (s !== null) along("hcart", s, 0.5, 90 + (rand() - 0.5) * 10); }
    else if (h.role === "forge") { some([["vanvil", { k: 1 }]], 1); some([["hbarrels"], ["hcrates"]], 1); some([["vwoodpile", { turn: 0, k: 1 }]], 1); }
    else if (h.role === "temple") some([["hplanter", { turn: 90 }]], 4);
    else if (h.role === "hall") { some([["hplanter", { turn: 90 }]], 2); some([["vbench", { turn: 0, k: 1 }]], 1); }
    else some(urban ? side : [...side, ["vwoodpile", { turn: 0, k: 0.9 }], ["vbench", { turn: 0, k: 1 }], ["vtrough", { turn: 0, k: 0.9 }]], rand() < 0.35 ? 2 : rand() < 0.75 ? 1 : 0);
    if (h.door && (h.role === "inn" || h.role === "forge")) put("vsign", h.door[0] + ux * 1.15 + nx * 0.55, h.door[1] + uy * 1.15 + ny * 0.55, a + 90, { force: true });
    // Cour : bois, foin, poules, linge, tombes derrière le temple.
    const deep = Math.max(...h.pts.map((p) => -(p[0] - m[0]) * nx - (p[1] - m[1]) * ny));
    const back = (d, s) => [m[0] - nx * (deep + d) + ux * s, m[1] - ny * (deep + d) + uy * s];
    if (h.role === "temple") for (let i = 0; i < 3; i++) for (let j = -2; j <= 2; j++) { const [x, y] = back(1.6 + i * 1.9, j * 1.3 + (rand() - 0.5) * 0.3); if (rand() < 0.75 && inside(x, y)) put("vgrave", x, y, a + (rand() - 0.5) * 9, { road: 0.2 }); }
    else if (!urban || rand() < 0.2) {
      const [type, gap] = pick([["vlaundry", 1.4], ["vhay", 2], ["vhens", 2], ["vwoodpile", 0.8], ["hcart", 2.4], ["vhens", 1.8]], rand), [x, y] = back(gap, (rand() - 0.5) * L * 0.6);
      if (rand() < 0.6 && inside(x, y)) put(type, x, y, type === "vlaundry" || type === "vwoodpile" ? a + 180 + (rand() - 0.5) * 12 : rand() * 360, { road: 0.2 });
      // Contre un mur de côté.
      if (rand() < 0.35) { const e = rand() < 0.5 ? -0.75 : L + 0.75, x1 = ax + ux * e - nx * deep * 0.5, y1 = ay + uy * e - ny * deep * 0.5; put(pick(["vwoodpile", "hbarrels", "hcrates"], rand), x1, y1, a + 90, { k: 0.8, road: 0.1 }); }
    }
  }

  // Lanternes le long des rues, et de chaque côté des portes de l'enceinte.
  if (urban) for (const q of lines) {
    let left = 4 + rand() * 5, sgn = 1;
    for (let k = 0; k + 1 < q.pts.length; k++) {
      const [px, py] = q.pts[k], dx = q.pts[k + 1][0] - px, dy = q.pts[k + 1][1] - py, l = Math.hypot(dx, dy) || 1;
      for (; left < l; left += 11 + rand() * 4) { const x = px + (dx * left) / l - (dy / l) * sgn * (q.width / 2 + 0.05), y = py + (dy * left) / l + (dx / l) * sgn * (q.width / 2 + 0.05); if (inside(x, y) && put("hlamp", x, y, 0, { road: -0.9 })) sgn = -sgn; }
      left -= l;
    }
  }

  // Clôtures des potagers, ouvertes d'un côté.
  for (const g of gardens) g.forEach(([x0, y0], k) => {
    if (!k) return;
    const [x1, y1] = g[(k + 1) % g.length], l = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(l / 2));
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; if (G.road(x, y) > 0.2) put("vfence", x, y, Math.atan2(y1 - y0, x1 - x0) * DEG, { k: l / n / 2, force: true }); }
  });

  if (ruin) ruinTown(map, rand, { houses, lines, place, added, inside, polyDist, road: G.road, biome });
  if (attacked) assault(map, rand, { houses, lines, place, gates, added, inside, put, G });
}

/** L'attaque : quelques points d'assaut (portes, place, carrefours) ; autour, tout est plus ou moins abîmé. */
function assault(map, rand, { houses, lines, place, gates, added, inside, put, G }) {
  const spots = lines.filter((q) => !q.lane).flatMap((q) => q.pts.filter((_, k) => k % 6 === 3)).filter(([x, y]) => inside(x, y)), span = Math.sqrt(houses.length) * 3.4 + 6;
  const foci = [...(place ? [[place.x, place.y]] : []), ...gates.slice(0, 2)];
  for (let t = 0; t < 40 && foci.length < 2 + Math.min(5, houses.length / 25) && spots.length; t++) { const p = pick(spots, rand); if (foci.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > span * 0.5)) foci.push(p); }
  const heat = (x, y) => Math.max(0, ...foci.map(([u, v]) => Math.exp(-(((x - u) ** 2 + (y - v) ** 2) / (span * span * 0.32)))));
  const marks = [], soot = [], seed = () => Math.floor(rand() * 9999);
  for (const h of houses) {
    const [x, y] = h.pts.reduce((s, p) => [s[0] + p[0] / h.pts.length, s[1] + p[1] / h.pts.length], [0, 0]), q = heat(x, y) * (0.65 + rand() * 0.6), w = h.wall;
    if (!w) continue;
    delete w.smoke;
    if (q > 0.62) w.hurt = 2; else if (q > 0.38) w.hurt = 1;
    if (!w.hurt) continue;
    // Tuiles, poutres et suie au pied des murs.
    for (let k = 0; k < w.hurt + 1; k++) { const p = pick(h.pts, rand), a = Math.atan2(p[1] - y, p[0] - x) + (rand() - 0.5) * 0.7, d = Math.hypot(p[0] - x, p[1] - y) * (0.8 + rand() * 0.35) + 0.6; put("hdebris", x + Math.cos(a) * d, y + Math.sin(a) * d, rand() * 360, { road: -5 }); if (w.hurt > 1) soot.push({ x: x + Math.cos(a) * d * 0.95, y: y + Math.sin(a) * d * 0.95, r: 0.8 + rand() * 0.8 }); }
  }
  for (const p of added) if (rand() < heat(p.x, p.y) * 0.95) p.hurt = 1;
  // Dedans aussi : meubles renversés, sang sur le sol.
  for (const h of houses) {
    if (!h.wall?.hurt) continue;
    const xs = h.pts.map((p) => p[0]), ys = h.pts.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    for (const p of map.props) if (!p.b && p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1 && polyDist(h.pts, p.x, p.y) < 0 && rand() < 0.28 + h.wall.hurt * 0.2) p.hurt = 1;
    for (let k = 0; k < 6; k++) { const x = x0 + rand() * (x1 - x0), y = y0 + rand() * (y1 - y0); if (rand() < 0.3 && polyDist(h.pts, x, y) < -1) marks.push({ k: "pool", x, y, r: 0.25 + rand() * 0.35, seed: seed() }); }
  }
  for (const w of map.walls) if (["rampart", "palisade", "tower", "fountain"].includes(w.style)) { const p = w.nodes[0]; if (w.style === "rampart" || w.style === "palisade" || rand() < heat(p.x, p.y) * 0.7) w.hurt = 1; }
  // Sur les rues : impacts, combats, traînées de sang.
  const step = (x, y) => [x + (rand() - 0.5) * 2, y + (rand() - 0.5) * 2], open = (x, y, r) => inside(x, y) && houses.every((h) => Math.abs(h.pts[0][0] - x) > 25 || polyDist(h.pts, x, y) > r);
  for (const focus of foci) {
    const hits = [];
    for (let t = 0, n = 2 + Math.floor(rand() * 3); t < 30 && hits.length < n; t++) { const a = rand() * 6.28, d = rand() * span * 0.8, x = focus[0] + Math.cos(a) * d, y = focus[1] + Math.sin(a) * d, r = 0.6 + rand() * 0.5; if (open(x, y, r + 0.3) && G.free([[x, y, r]], -5) && hits.every((q) => Math.hypot(q.x - x, q.y - y) > 3.5)) { hits.push({ x, y, r }); G.take([[x, y, r]]); } }
    for (const q of hits) { marks.push({ k: "impact", ...q, seed: seed() }); soot.push({ x: q.x, y: q.y, r: q.r * 1.7 }); }
    for (let t = 0, n = 0; t < 40 && n < 5; t++) {
      const a = rand() * 6.28, d = rand() * span * 0.75, x = focus[0] + Math.cos(a) * d, y = focus[1] + Math.sin(a) * d;
      if (!open(x, y, 0.8) || G.road(x, y) > 1.5 || !G.free([[x, y, 0.5]], -9)) continue;
      n++;
      marks.push({ k: "pool", x, y, r: 0.3 + rand() * 0.42, seed: seed(), ...(rand() < 0.4 ? { dir: rand() * 6.28 } : {}) });
      for (const type of [pick(["hsword", "hspear", "hshield", "hhelmet"], rand), ...(rand() < 0.5 ? [pick(["hsword", "hshield", "hspear"], rand)] : [])]) { const [u, v] = step(x, y); const p = open(u, v, 0.4) && put(type, u, v, rand() * 360, { road: -9 }); if (p && rand() < 0.5) p.hurt = 1; }
      if (rand() < 0.5) { const pts = [[x, y]]; let b = rand() * 6.28; for (let i = 0; i < 3; i++) { const [u, v] = pts.at(-1); b += (rand() - 0.5) * 0.9; const q = [u + Math.cos(b) * (1.1 + rand()), v + Math.sin(b) * (1.1 + rand())]; if (!open(q[0], q[1], 0.5)) break; pts.push(q); } if (pts.length > 2) marks.push({ k: "drag", pts, w: 0.36 + rand() * 0.2, seed: seed() }); }
    }
  }
  const r2 = (n) => Math.round(n * 100) / 100;
  map.finish = { grime: false, marks: marks.map((m) => ({ ...m, ...(m.pts ? { pts: m.pts.map((p) => p.map(r2)) } : { x: r2(m.x), y: r2(m.y), r: r2(m.r) }) })), soot: soot.map((s) => ({ x: r2(s.x), y: r2(s.y), r: r2(s.r) })) };
}
