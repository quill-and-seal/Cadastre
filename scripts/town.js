/**
 * Agglomérations : hameau, village, bourg, générés sur une carte à l'échelle des battlemaps
 * (1 case = 1,5 m). Tout sort en éléments ordinaires de la carte, retouchables à la main :
 *   routes et ruelles  → chemins courbes (terre ou pavés)
 *   place              → sol pavé (ou de terre), puits, étals
 *   maisons            → pièces (sol + mur fermé), porte côté rue, mobilier en option
 *   bâtiments spéciaux → temple, auberge, forge, maison commune (plus grands, près de la place)
 *   jardins            → potagers derrière une partie des maisons
 *   enceinte           → palissade ou muraille (mur fermé), une porte là où passe chaque route
 *   alentours          → un biome, écarté des maisons et des jardins
 *
 * Les maisons sont posées le long des routes, de la place vers l'extérieur : chaque route offre
 * des emplacements des deux côtés, tournés vers elle ; on garde les plus proches du centre qui ne
 * touchent ni une route ni une autre maison.
 */
import * as M from "./model.js";
import * as poly from "./poly.js";
import { flattenNodes } from "./curves.js";
import { applyBiome, BIOME_BY_ID } from "./biomes.js";
import { TREE_PREFIX, TREE_BY_TYPE } from "./trees.js";
import { rowSegments } from "./farm.js";

export const SETTLEMENT_KINDS = ["hamlet", "village", "bourg"];
export const ENCLOSURES = ["none", "palisade", "wall"];
export const MATERIALS = ["wood", "stone", "mix"];
/** Biomes proposés autour : ceux qui ne redessinent pas la carte (parcelles, canyons, marais). */
export const TOWN_BIOMES = ["plains", "broadleaf", "conifer", "heath", "mountain", "desert", "savanna", "taiga", "highmountain", "jungle"];

/**
 * Réglages de chaque type. houses : nombre de maisons à taille 1 ; size : carte conseillée (cases) ;
 * house : [largeur sur rue], [profondeur] ; gap : espace entre deux maisons ; setback : retrait
 * depuis le bord de la route ; specials : bâtiments près de la place.
 */
const KINDS = {
  hamlet: {
    houses: [5, 8], size: [60, 50], roads: 2, lanes: 0, place: 0, road: { width: 2, terrain: "dirt" },
    house: { w: [4, 6], d: [3.5, 5] }, gap: [1.5, 4], setback: [0.8, 2.5], gardens: 0.7, specials: [], well: true, spread: 0.5
  },
  village: {
    houses: [14, 22], size: [96, 80], roads: 3, lanes: 2, place: [5, 6.5], placeSoil: "dirt", road: { width: 2.4, terrain: "dirt" },
    house: { w: [4, 6], d: [3.5, 5] }, gap: [0.8, 2.5], setback: [0.5, 1.8], gardens: 0.5, specials: ["temple", "inn", "forge"], well: true, stalls: [2, 4], spread: 0.25
  },
  bourg: {
    houses: [40, 60], size: [120, 120], roads: 4, lanes: 5, place: [7, 9], placeSoil: "cobble", road: { width: 3, terrain: "cobble" },
    house: { w: [3.5, 5], d: [5, 7] }, gap: [0.3, 0.6], setback: [0.15, 0.5], gardens: 0.25, specials: ["temple", "hall", "inn", "forge"], well: true, stalls: [4, 7], spread: 0.08,
    enclosure: "wall"
  }
};

/** Bâtiments spéciaux : largeur sur rue, profondeur, sol, porte. */
const SPECIALS = {
  temple: { w: [6, 7], d: [10, 12], floor: "stone", door: 2 },
  hall: { w: [9, 10], d: [6.5, 7.5], floor: "stone", door: 1.4 },
  inn: { w: [8, 9], d: [6.5, 7.5], floor: "wood", door: 1.2 },
  forge: { w: [5, 6], d: [4.5, 5.5], floor: "stone", door: 1.6 }
};

/** Réglages par défaut d'un type (routes, enceinte) pour le panneau. */
export function settlementDefaults(kind) {
  const k = KINDS[kind] ?? KINDS.village;
  return { roads: k.roads, enclosure: k.enclosure ?? "none", size: k.size };
}

/* -------------------------------------------- */
/*  Géométrie (pure, testée)                    */
/* -------------------------------------------- */

const lerp = (a, b, t) => a + (b - a) * t;
const range = (rand, [a, b]) => lerp(a, b, rand());

/** Nœuds lissés (Catmull-Rom) passant par des points. */
export function smoothNodes(pts) {
  return pts.map((p, k) => {
    const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)];
    const tx = (b[0] - a[0]) / 6, ty = (b[1] - a[1]) / 6;
    return { x: p[0], y: p[1], i: k ? [-tx, -ty] : null, o: k < pts.length - 1 ? [tx, ty] : null };
  });
}

/** Parcours d'une polyligne : longueur totale et point (avec la direction) à une abscisse. */
export function walker(pts, closed = false) {
  const segs = [], n = pts.length, count = closed ? n : n - 1;
  let total = 0;
  for (let k = 0; k < count; k++) {
    const a = pts[k], b = pts[(k + 1) % n], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segs.push({ a, b, len, s: total });
    total += len;
  }
  return {
    total,
    at(s) {
      const seg = segs.find((q) => s <= q.s + q.len) ?? segs[segs.length - 1];
      const t = seg.len ? Math.min(1, Math.max(0, (s - seg.s) / seg.len)) : 0;
      return { x: lerp(seg.a[0], seg.b[0], t), y: lerp(seg.a[1], seg.b[1], t), ux: seg.len ? (seg.b[0] - seg.a[0]) / seg.len : 1, uy: seg.len ? (seg.b[1] - seg.a[1]) / seg.len : 0 };
    },
    /** Morceau de la polyligne entre deux abscisses. */
    slice(s0, s1) {
      const out = [];
      const p0 = this.at(s0);
      out.push([p0.x, p0.y]);
      for (const q of segs) if (q.s > s0 && q.s < s1) out.push(q.a);
      const p1 = this.at(s1);
      out.push([p1.x, p1.y]);
      return out;
    }
  };
}

/** Deux polygones convexes se chevauchent-ils (axes séparateurs) ? */
export function convexOverlap(a, b) {
  for (const P of [a, b]) {
    for (let k = 0; k < P.length; k++) {
      const p = P[k], q = P[(k + 1) % P.length], nx = q[1] - p[1], ny = p[0] - q[0];
      let amin = Infinity, amax = -Infinity, bmin = Infinity, bmax = -Infinity;
      for (const r of a) { const v = r[0] * nx + r[1] * ny; amin = Math.min(amin, v); amax = Math.max(amax, v); }
      for (const r of b) { const v = r[0] * nx + r[1] * ny; bmin = Math.min(bmin, v); bmax = Math.max(bmax, v); }
      if (amax <= bmin || bmax <= amin) return false;
    }
  }
  return true;
}

/** Enveloppe convexe (chaîne monotone). */
export function convexHull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), q) <= 0) lower.pop(); lower.push(q); }
  for (const q of p.reverse()) { while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), q) <= 0) upper.pop(); upper.push(q); }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/** Intersection de deux segments : paramètre t sur [a, b], ou null. */
function segHit(a, b, c, d) {
  const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1], den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

/** Abscisses, le long d'une boucle, des points où une polyligne la traverse. */
export function crossings(loop, line) {
  const out = [];
  let acc = 0;
  for (let k = 0; k < loop.length; k++) {
    const a = loop[k], b = loop[(k + 1) % loop.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let j = 0; j + 1 < line.length; j++) {
      const t = segHit(a, b, line[j], line[j + 1]);
      if (t !== null) out.push(acc + t * len);
    }
    acc += len;
  }
  return out;
}

/**
 * Repère d'un bâtiment : centre, axe u le long de la rue, axe n vers le fond (loin de la rue).
 * local(x, y) : x le long de la façade depuis le coin avant gauche, y vers le fond.
 */
export function frame(cx, cy, ux, uy, w, d) {
  const nx = -uy, ny = ux;
  const local = (x, y) => [cx + ux * (x - w / 2) + nx * (y - d / 2), cy + uy * (x - w / 2) + ny * (y - d / 2)];
  return { cx, cy, ux, uy, nx, ny, w, d, local, corners: [local(0, 0), local(w, 0), local(w, d), local(0, d)], angle: Math.atan2(uy, ux) * 180 / Math.PI };
}

/* -------------------------------------------- */
/*  Génération                                  */
/* -------------------------------------------- */

/** Vide la carte (garde sa taille, sa grille, le vent et le rendu de l'eau). */
export function clearMap(map) {
  for (const k of ["rooms", "walls", "paths", "cliffs", "doors", "props"]) map[k] = [];
  map.terrains = {};
  map.biome = null;
  if (map.waterData) map.waterData = { ...map.waterData, currents: [] };
}

/**
 * Remplace le contenu de la carte par une agglomération.
 * @param {object} map
 * @param {() => number} rand
 * @param {{kind?:string, size?:number, roads?:number, enclosure?:string, material?:string, furnish?:boolean, biome?:string|null, grow?:boolean}} [o]
 *   size : multiplicateur du nombre de maisons (0,5 à 1,5) ; grow : agrandit la carte à la taille conseillée
 * @returns {{houses:number, specials:string[], gates:number, width:number, height:number}}
 */
export function generateSettlement(map, rand, o = {}) {
  const kind = KINDS[o.kind] ? o.kind : "village", K = KINDS[kind];
  const size = Math.min(1.5, Math.max(0.5, Number(o.size) || 1));
  const material = MATERIALS.includes(o.material) ? o.material : "mix";
  const enclosure = ENCLOSURES.includes(o.enclosure) ? o.enclosure : (K.enclosure ?? "none");
  const nRoads = Math.min(4, Math.max(1, Math.round(o.roads ?? K.roads)));
  clearMap(map);
  if (o.grow !== false) {
    const want = K.size.map((v) => Math.round(v * Math.sqrt(size)));
    M.resizeMap(map, Math.max(map.width, Math.min(120, want[0])), Math.max(map.height, Math.min(120, want[1])));
  }
  const W = map.width, H = map.height, C = [W / 2 + (rand() - 0.5) * W * 0.1, H / 2 + (rand() - 0.5) * H * 0.1];

  // Place : une tache irrégulière au centre.
  const placeR = K.place ? range(rand, K.place) * Math.min(1, Math.min(W, H) / 60) : 0;
  let placePts = null;
  if (placeR) {
    placePts = [];
    const ph = rand() * 6.28;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2, r = placeR * (0.88 + 0.16 * Math.sin(a * 3 + ph) + rand() * 0.08);
      placePts.push([C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r]);
    }
    M.paintArea(map, [poly.pointsRing(placePts)], K.placeSoil);
  }

  // Routes : des rayons de la place jusqu'au bord de la carte, en courbes douces.
  const lines = [];
  const base = rand() * Math.PI * 2;
  for (let r = 0; r < nRoads; r++) {
    const a = base + (r / nRoads) * Math.PI * 2 + (rand() - 0.5) * (nRoads > 1 ? 0.6 : 0);
    const dx = Math.cos(a), dy = Math.sin(a);
    const tx = dx > 0 ? (W - C[0]) / dx : dx < 0 ? -C[0] / dx : Infinity, ty = dy > 0 ? (H - C[1]) / dy : dy < 0 ? -C[1] / dy : Infinity;
    const len = Math.min(tx, ty) + 1, start = placeR * 0.85;
    const n = Math.max(3, Math.ceil((len - start) / 9)), amp = 1.5 + rand() * 3, ph = rand() * 6.28;
    const pts = [];
    for (let k = 0; k <= n; k++) {
      const t = k / n, s = lerp(start, len, t), off = amp * Math.sin(t * Math.PI * 1.6 + ph) * Math.min(1, t * 3);
      pts.push([C[0] + dx * s - dy * off, C[1] + dy * s + dx * off]);
    }
    lines.push(addLine(map, pts, K.road.width, K.road.terrain));
  }

  // Ruelles : depuis une route, à peu près en travers, vers l'intérieur de la carte.
  const nLanes = Math.round(K.lanes * size);
  for (let l = 0, tries = 0; l < nLanes && tries < nLanes * 8; tries++) {
    const road = lines[Math.floor(rand() * nRoads)], s = placeR + 6 + rand() * Math.min(road.walk.total * 0.5, 28);
    if (s >= road.walk.total - 4) continue;
    const p = road.walk.at(s), side = rand() < 0.5 ? 1 : -1, turn = (rand() - 0.5) * 0.3;
    let dx = -p.uy * side, dy = p.ux * side;
    [dx, dy] = [dx * Math.cos(turn) - dy * Math.sin(turn), dx * Math.sin(turn) + dy * Math.cos(turn)];
    const len = 10 + rand() * 14, bend = (rand() - 0.5) * 2;
    const pts = [[p.x, p.y]];
    for (let k = 1; k <= 3; k++) {
      const t = k / 3, x = p.x + dx * len * t - dy * bend * t * t, y = p.y + dy * len * t + dx * bend * t * t;
      if (x < 2 || y < 2 || x > W - 2 || y > H - 2) break;
      pts.push([x, y]);
    }
    if (pts.length < 3) continue;
    // Pas deux ruelles l'une sur l'autre.
    if (lines.some((q) => q.lane && Math.hypot(q.pts[0][0] - p.x, q.pts[0][1] - p.y) < 7)) continue;
    const lane = addLine(map, pts, 1.6, "dirt");
    lane.lane = true;
    lines.push(lane);
    l++;
  }

  let blocked = poly.union([], lines.flatMap((q) => poly.strokeRings(q.pts, q.width / 2 + 0.25)));
  if (placePts) blocked = poly.union(blocked, [poly.pointsRing(placePts)]);
  const footprints = [];
  const fits = (f, gap, margin = 1) => f.corners.every(([x, y]) => x > margin && y > margin && x < W - margin && y < H - margin)
    && !footprints.some((g) => convexOverlap(grow(f, gap / 2).corners, grow(g, gap / 2).corners))
    && poly.totalArea(poly.intersection([poly.pointsRing(f.corners)], blocked)) < 0.01;

  // Emplacements le long des routes, de la place et des ruelles, tournés vers elles.
  const slots = (dims, gapR, setR) => {
    const out = [];
    const fronts = lines.map((q) => ({ walk: q.walk, half: q.width / 2, sides: [1, -1] }));
    if (placePts) fronts.push({ walk: walker(placePts, true), half: 0, sides: [-1] });
    for (const fr of fronts) for (const side of fr.sides) {
      for (let s = 1 + rand() * 2; s < fr.walk.total - 1;) {
        const w = range(rand, dims.w), d = range(rand, dims.d), p = fr.walk.at(s + w / 2);
        // Axe de la façade : la rue, dans le sens qui met le fond du côté `side`.
        const ux = p.ux * side, uy = p.uy * side, back = fr.half + 0.35 + range(rand, setR) + d / 2;
        const cx = p.x - uy * back, cy = p.y + ux * back;
        const f = frame(cx, cy, ux, uy, w, d);
        out.push({ f, dist: Math.hypot(cx - C[0], cy - C[1]) });
        s += w + range(rand, gapR);
      }
    }
    return out;
  };

  // Bâtiments spéciaux d'abord, au plus près de la place.
  const specials = [];
  for (const id of K.specials.slice(0, Math.max(0, Math.round(K.specials.length * Math.min(1, size + 0.25))))) {
    const S = SPECIALS[id];
    const list = slots(S, [0.5, 1], [0.3, 0.8]).sort((a, b) => a.dist - b.dist);
    const pick = list.find((c) => fits(c.f, 1.2));
    if (!pick) continue;
    footprints.push(pick.f);
    specials.push(id);
    building(map, pick.f, id, S.floor, S.door, rand, o.furnish !== false);
  }

  // Maisons : les emplacements les plus proches du centre, avec un peu de désordre.
  const target = Math.round(range(rand, K.houses) * size);
  const cands = slots(K.house, K.gap, K.setback).map((c) => ({ ...c, key: c.dist * (1 + (rand() - 0.5) * 2 * K.spread) })).sort((a, b) => a.key - b.key);
  let houses = 0;
  const gardens = [];
  for (const c of cands) {
    if (houses >= target) break;
    if (!fits(c.f, K.gap[0])) continue;
    footprints.push(c.f);
    houses++;
    const floor = material === "mix" ? (rand() < 0.6 ? "wood" : "stone") : material;
    building(map, c.f, "house", floor, 0.8, rand, o.furnish !== false);
    // Potager derrière la maison.
    if (rand() < K.gardens) {
      const gd = 3 + rand() * 3, g = frame(c.f.cx + c.f.nx * (c.f.d / 2 + 0.6 + gd / 2), c.f.cy + c.f.ny * (c.f.d / 2 + 0.6 + gd / 2), c.f.ux, c.f.uy, c.f.w, gd);
      if (fits(g, 0.6)) { footprints.push(g); gardens.push(g); }
    }
  }
  for (const g of gardens) garden(map, g, rand);

  // Place : puits au centre, étals autour.
  if (K.well) well(map, placeR ? C : lines[0].pts[0], placeR ? 0 : K.road.width / 2 + 1.5, rand);
  if (placeR && K.stalls) {
    const n = Math.round(range(rand, K.stalls)), a0 = rand() * 6.28;
    for (let k = 0; k < n; k++) {
      const a = a0 + (k / n) * Math.PI * 2 + (rand() - 0.5) * 0.4, r = placeR * (0.5 + rand() * 0.2);
      stall(map, C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r, a * 180 / Math.PI + 90, rand);
    }
  }

  // Enceinte autour des maisons, une porte là où passe chaque route.
  let gates = 0, inside = null;
  if (enclosure !== "none" && footprints.length >= 3) {
    const res = addEnclosure(map, footprints, placePts, lines, enclosure);
    gates = res.gates;
    inside = res.ring;
  }

  // Alentours : le biome, mais pas d'arbres dans les jardins ni collés aux maisons.
  const biome = o.biome === null || o.biome === "" ? null : TOWN_BIOMES.includes(o.biome) ? o.biome : "plains";
  if (biome && BIOME_BY_ID.has(biome)) {
    applyBiome(map, biome, rand, { density: o.density ?? 1 });
    let clear = poly.union([], footprints.map((f) => poly.pointsRing(grow(f, 3).corners)));
    if (inside) clear = poly.union(clear, [inside]);
    map.props = map.props.filter((p) => {
      if (!p.b) return true;
      const def = TREE_BY_TYPE.get(p.type), big = def && (def.canopy || def.w > 1.6);
      return !big || !poly.pointInRings(clear, p.x, p.y);
    });
  }
  return { houses, specials, gates, width: W, height: H };
}

/** Polyligne d'une route : chemin courbe ajouté à la carte, et sa forme aplatie. */
function addLine(map, pts, width, terrain) {
  const nodes = smoothNodes(pts);
  M.addPath(map, nodes, { width, terrain });
  const flat = flattenNodes(nodes, false, 0.05);
  return { pts: flat, walk: walker(flat), width };
}

/** Rectangle agrandi de `m` tout autour. */
const grow = (f, m) => frame(f.cx, f.cy, f.ux, f.uy, f.w + 2 * m, f.d + 2 * m);

/** Bâtiment : sol, mur fermé (façade en premier côté), porte, cloison et mobilier selon le rôle. */
function building(map, f, role, floor, doorW, rand, furnish) {
  const ring = [poly.pointsRing(f.corners)];
  M.paintArea(map, ring, floor);
  const wall = M.addWall(map, f.corners.map(([x, y]) => ({ x, y })), true);
  map.rooms = poly.union(map.rooms, ring);
  const door = role === "house" ? f.w * (0.3 + rand() * 0.4) : f.w / 2;
  M.addDoor(map, wall.id, door, doorW);
  const P = (x, y, type, a = 0, k = 1) => { const [px, py] = f.local(x, y); M.addProp(map, type, px, py, f.angle + a, k); };
  // Cloison : l'arrière-salle de l'auberge (cuisine), le chœur du temple n'en a pas.
  if (role === "inn" || role === "hall") {
    const y = f.d * 0.68, a = f.local(0, y), b = f.local(f.w, y);
    const part = M.addWall(map, [{ x: a[0], y: a[1] }, { x: b[0], y: b[1] }], false);
    M.addDoor(map, part.id, f.w * 0.75, 0.9);
  }
  if (!furnish) return;
  const { w, d } = f;
  switch (role) {
    case "house":
      if (d >= 4) P(w - 1, d - 1.45, "bed", 0, 0.8);
      P(w / 2 - 0.4, d / 2, "table", 0, 0.7);
      P(w / 2 - 0.4, d / 2 - 0.85, "chair", 180, 0.55);
      P(w / 2 - 0.4, d / 2 + 0.85, "chair", 0, 0.55);
      P(0.75, d - 0.75, "chest", 180, 0.7);
      if (rand() < 0.6) P(0.7, 0.75, "barrel", 0, 0.6);
      break;
    case "inn": {
      const front = d * 0.68;
      for (let x = 1.8; x < w - 1; x += 2.6) for (let y = 1.6; y < front - 1; y += 2.2) {
        P(x, y, "table", 90, 0.55);
        P(x - 0.8, y, "chair", 90, 0.5);
        P(x + 0.8, y, "chair", 270, 0.5);
      }
      for (let x = 0.7; x < w - 0.5; x += 0.9) P(x, d - 0.7, "barrel", 0, 0.6);
      P(w - 1.2, front + 0.9, "table", 0, 0.6);
      break;
    }
    case "temple":
      for (let y = 2.5; y < d - 3; y += 2.4) { P(1.3, y, "pillar", 0, 0.7); P(w - 1.3, y, "pillar", 0, 0.7); }
      for (let y = 2.5; y < d - 4; y += 1.6) P(w / 2, y, "table", 0, 0.5);
      P(w / 2, d - 1.3, "table", 0, 0.8);
      break;
    case "hall": {
      P(w / 2, d * 0.34, "table", 0, 1.4);
      for (let x = w / 2 - 1.1; x <= w / 2 + 1.1; x += 1.1) { P(x, d * 0.34 - 1, "chair", 180, 0.5); P(x, d * 0.34 + 1, "chair", 0, 0.5); }
      P(0.8, d - 0.8, "chest", 180, 0.7);
      P(w - 0.8, d - 0.8, "chest", 180, 0.7);
      break;
    }
    case "forge":
      P(w / 2, d / 2, "table", 0, 0.6);
      P(0.8, d - 0.8, "barrel", 0, 0.65);
      P(w - 0.8, d - 0.8, "crate", 0, 0.7);
      P(w - 1.6, d - 0.8, "crate", 20, 0.6);
      P(0.8, 1, "chest", 90, 0.6);
      break;
  }
}

/** Potager : terre, rangs de plantes basses, un arbre fruitier de temps en temps. */
function garden(map, f, rand) {
  M.paintArea(map, [poly.pointsRing(f.corners)], "dirt");
  const kind = ["lavender", "wildflowers", "bilberry", "poppies"][Math.floor(rand() * 4)];
  const seed = Math.floor(rand() * 2 ** 20);
  for (const [a, b] of rowSegments(f.corners, Math.atan2(f.ny, f.nx), 0.9, 0.5)) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = 0; s <= L; s += 0.55) {
      const t = L ? s / L : 0;
      M.addProp(map, `${TREE_PREFIX}${kind}`, lerp(a[0], b[0], t), lerp(a[1], b[1], t), Math.round(rand() * 360), 0.8, seed + Math.floor(rand() * 6));
    }
  }
  if (rand() < 0.35) {
    const [x, y] = f.local(f.w - 1, f.d - 1);
    M.addProp(map, `${TREE_PREFIX}appletree`, x, y, Math.round(rand() * 360), 0.8, seed + 99);
  }
}

/** Puits : margelle ronde (mur fermé) sur un rond de pierre. */
function well(map, [cx, cy], offset, rand) {
  const a = rand() * 6.28, x = cx + Math.cos(a) * offset, y = cy + Math.sin(a) * offset, pts = [];
  for (let k = 0; k < 12; k++) pts.push([x + Math.cos((k / 12) * Math.PI * 2) * 0.7, y + Math.sin((k / 12) * Math.PI * 2) * 0.7]);
  M.paintArea(map, [poly.pointsRing(pts)], "stone");
  M.addWall(map, smoothNodes([...pts, pts[0]]).slice(0, -1), true);
}

/** Étal : une table, des caisses et des tonneaux autour. */
function stall(map, x, y, a, rand) {
  M.addProp(map, "table", x, y, a, 0.8);
  const r = (a * Math.PI) / 180, ux = Math.cos(r), uy = Math.sin(r);
  for (let k = 0; k < 2 + Math.floor(rand() * 2); k++) {
    const s = (k - 1) * 0.8, t = 0.9;
    M.addProp(map, rand() < 0.5 ? "crate" : "barrel", x + ux * s - uy * t, y + uy * s + ux * t, a + (rand() - 0.5) * 40, 0.55);
  }
}

/**
 * Enceinte : l'enveloppe des maisons (et de la place), écartée de quelques cases, en mur fermé ;
 * une porte sur chaque route qui la traverse. Muraille : un chemin de pierre sous le mur.
 */
function addEnclosure(map, footprints, placePts, lines, kind) {
  const W = map.width, H = map.height, m = kind === "wall" ? 3 : 2.5;
  const hull = convexHull([...footprints.flatMap((f) => f.corners), ...(placePts ?? [])]);
  const out = poly.offsetRings([poly.pointsRing(hull)], m).sort((a, b) => Math.abs(poly.ringArea(b)) - Math.abs(poly.ringArea(a)))[0];
  if (!out) return { gates: 0, ring: null };
  // Un point toutes les 3 cases environ, gardé dans la carte.
  const raw = poly.ringPoints(out), wk = walker(raw, true), n = Math.max(8, Math.round(wk.total / 3)), loop = [];
  for (let k = 0; k < n; k++) {
    const p = wk.at((k / n) * wk.total);
    loop.push([Math.min(W - 1.2, Math.max(1.2, p.x)), Math.min(H - 1.2, Math.max(1.2, p.y))]);
  }
  const wall = M.addWall(map, loop.map(([x, y]) => ({ x, y })), true);
  const lw = walker(loop, true);
  const gates = [];
  for (const q of lines) for (const s of crossings(loop, q.pts)) {
    if (gates.some((g) => Math.abs(g.s - s) < 2)) continue;
    gates.push({ s, w: q.width + 0.6 });
    M.addDoor(map, wall.id, s, q.width + 0.6);
  }
  // Muraille : une bande de pierre sous le mur, interrompue aux portes.
  if (kind === "wall") {
    const cuts = gates.map((g) => [g.s - g.w / 2, g.s + g.w / 2]).sort((a, b) => a[0] - b[0]);
    const pieces = [];
    if (!cuts.length) pieces.push([...loop, loop[0]]);
    else for (let k = 0; k < cuts.length; k++) {
      const s0 = cuts[k][1], s1 = k + 1 < cuts.length ? cuts[k + 1][0] : cuts[0][0] + lw.total;
      if (s1 - s0 < 0.5) continue;
      const a = lw.slice(s0, Math.min(s1, lw.total)), b = s1 > lw.total ? lw.slice(0, s1 - lw.total) : [];
      pieces.push([...a, ...b.slice(1)]);
    }
    for (const pts of pieces) M.addPath(map, pts.map(([x, y]) => ({ x, y })), { width: 1.1, terrain: "stone" });
  }
  return { gates: gates.length, ring: poly.pointsRing(loop) };
}
