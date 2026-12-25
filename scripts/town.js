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
import { addHarbor } from "./town-harbor.js";
import * as M from "./model.js";
import * as poly from "./poly.js";
import { flattenNodes } from "./curves.js";
import { applyBiome, BIOME_BY_ID } from "./biomes.js";
import { TREE_PREFIX, TREE_BY_TYPE } from "./trees.js";
import { rowSegments, parcels } from "./farm.js";
import { MAX_CELLS as MAX } from "./constants.js";
import { cityToMap } from "./city/to-map.js";
import { dressTown, TOWN_STATES } from "./town-dress.js";

export const SETTLEMENT_KINDS = ["hamlet", "village", "bourg", "city"];
export const ENCLOSURES = ["none", "palisade", "wall"];
export const MATERIALS = ["wood", "stone", "mix"];
/** Biomes proposés autour : ceux qui ne redessinent pas la carte (parcelles, canyons, marais). */
export const TOWN_BIOMES = ["plains", "broadleaf", "conifer", "heath", "mountain", "desert", "savanna", "taiga", "highmountain", "jungle"];

/**
 * Réglages de chaque type. houses : nombre de maisons à taille 1 ; plot : surface du village par
 * maison (cases², rues, cours et arbres compris) : elle donne la taille de l'ovale du village ;
 * house : [largeur sur rue], [profondeur] ; gap : espace entre deux maisons ; setback : retrait
 * depuis le bord de la rue ; lanes : écart entre les ruelles (0 : pas de ruelles) ; yardTrees :
 * arbres dans les cours, par maison ; fields : largeur de la ceinture de champs (cases).
 */
const KINDS = {
  hamlet: {
    houses: [5, 9], plot: 220, roads: 2, lanes: 0, place: 0, road: { width: 2, terrain: "dirt" },
    house: { w: [4, 6], d: [3.5, 5] }, gap: [1.5, 4], setback: [0.8, 2.5], gardens: 0.7, specials: [], well: true,
    yardTrees: 0.8, fields: 22, fieldSize: 260
  },
  village: {
    houses: [55, 80], plot: 140, roads: 3, lanes: 21, place: [5, 6.5], placeSoil: "dirt", road: { width: 2.4, terrain: "dirt" },
    house: { w: [4, 6.5], d: [3.5, 5] }, gap: [0.8, 2.5], setback: [0.5, 1.6], gardens: 0.25, specials: ["temple", "inn", "forge"], well: true, stalls: [2, 4],
    yardTrees: 0.7, fields: 34, fieldSize: 420, enclosure: "palisade"
  },
  bourg: {
    houses: [120, 170], plot: 100, roads: 4, lanes: 19, laneDrop: 0.1, place: [8, 10], placeSoil: "cobble", road: { width: 3, terrain: "cobble" },
    house: { w: [3.5, 5], d: [4.5, 6.5] }, gap: [0.3, 0.6], setback: [0.35, 0.6], gardens: 0.15, specials: ["temple", "hall", "inn", "forge"], well: true, stalls: [5, 8],
    yardTrees: 0.15, fields: 30, fieldSize: 500, enclosure: "wall"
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
  if (kind === "city") return { roads: 3, enclosure: "wall" };
  const k = KINDS[kind] ?? KINDS.village;
  return { roads: k.roads, enclosure: k.enclosure ?? "none" };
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

/** Distance d'un point à un segment. */
function pointSegDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
}

/** Distance d'un polygone convexe à un segment (0 s'ils se touchent ou si le segment est dedans). */
export function polySegDist(pts, a, b) {
  let inside = true, d = Infinity;
  for (let k = 0; k < pts.length; k++) {
    const p = pts[k], q = pts[(k + 1) % pts.length];
    if (segHit(p, q, a, b) !== null) return 0;
    d = Math.min(d, pointSegDist(a, p, q), pointSegDist(b, p, q), pointSegDist(p, a, b));
    const c = (q[0] - p[0]) * (a[1] - p[1]) - (q[1] - p[1]) * (a[0] - p[0]);
    if (k === 0) inside = c; else if (Math.sign(c) !== Math.sign(inside)) inside = false;
  }
  return inside ? 0 : d;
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
  delete map.finish;
  if (map.waterData) map.waterData = { ...map.waterData, currents: [] };
}

/** Distance « elliptique » au centre de l'ovale : 1 sur son bord. */
const ovalDist = (ov, x, y) => {
  const dx = x - ov.cx, dy = y - ov.cy, u = dx * ov.ca + dy * ov.sa, v = -dx * ov.sa + dy * ov.ca;
  return Math.hypot(u / ov.rx, v / ov.ry);
};

/**
 * Remplace le contenu de la carte par une agglomération.
 * @param {object} map
 * @param {() => number} rand
 * @param {{kind?:string, size?:number, roads?:number, enclosure?:string, material?:string, furnish?:boolean, biome?:string|null, fields?:boolean, grow?:boolean, roofs?:boolean, state?:"intact"|"attacked", harbor?:boolean}} [o]
 *   harbor : un côté de la carte au bord de l'eau, avec quai et pontons
 *   roofs : toits posés sur les maisons ; state : intacte ou attaquée (toits en feu, impacts, sang)
 *   size : multiplicateur du nombre de maisons (0,5 à 1,5) ; grow : agrandit la carte à la taille voulue
 * @returns {{houses:number, specials:string[], gates:number, width:number, height:number, centre:number[], harbor:boolean}}
 */
export function generateSettlement(map, rand, o = {}) {
  const out = settle(map, rand, o);
  // Bord de l'eau en dernier : il recouvre champs et biome, et coupe les routes qui y descendent.
  const harbor = !!o.harbor && addHarbor(map, rand, { centre: out.centre, attacked: o.state === "attacked" });
  return { ...out, harbor, width: map.width, height: map.height };
}

function settle(map, rand, o) {
  // Ville : le modèle porté de TownGeneratorOS (quartiers, rues, muraille, citadelle).
  if (o.kind === "city") {
    clearMap(map);
    const size = Math.min(1.5, Math.max(0.5, Number(o.size) || 1));
    return cityToMap(map, 1 + Math.floor(rand() * 2147483000), {
      patches: Math.round(15 * size), walls: o.enclosure ? o.enclosure !== "none" : undefined, palisade: o.enclosure === "palisade",
      biome: o.biome === null || o.biome === "" ? null : TOWN_BIOMES.includes(o.biome) ? o.biome : "plains", material: o.material, grow: o.grow, density: o.density, roofs: o.roofs, attacked: o.state === "attacked"
    });
  }
  const kind = KINDS[o.kind] ? o.kind : "village", K = KINDS[kind];
  const size = Math.min(1.5, Math.max(0.5, Number(o.size) || 1));
  const material = MATERIALS.includes(o.material) ? o.material : "mix";
  const enclosure = ENCLOSURES.includes(o.enclosure) ? o.enclosure : (K.enclosure ?? "none");
  const nRoads = Math.min(4, Math.max(1, Math.round(o.roads ?? K.roads)));
  const target = Math.round(range(rand, K.houses) * size);
  const attacked = TOWN_STATES.includes(o.state) && o.state === "attacked", homes = [];
  const raise = (f, role, floor, doorW) => { const h = building(map, f, role, floor, doorW, rand, o.furnish !== false); if (o.roofs !== false) Object.assign(h.wall, roofFor(role, floor, kind, rand)); homes.push(h); };
  clearMap(map);

  // L'ovale du village : sa surface vient du nombre de maisons ; les champs l'entourent.
  const area = target * K.plot, e = 1.15 + rand() * 0.5;
  let rx = Math.sqrt((area * e) / Math.PI), ry = area / (Math.PI * rx);
  if (o.grow !== false) {
    const side = 2 * (rx + (o.fields === false ? 10 : K.fields * 0.8));
    M.resizeMap(map, Math.max(map.width, Math.min(MAX, Math.round(side))), Math.max(map.height, Math.min(MAX, Math.round(side * 0.8))));
  }
  const W = map.width, H = map.height;
  // L'ovale tient dans la carte (tourné pour suivre sa grande longueur).
  const ang = (W >= H ? 0 : Math.PI / 2) + (rand() - 0.5) * 0.6;
  const fit = Math.min(1, (W / 2 - 4) / (Math.abs(rx * Math.cos(ang)) + Math.abs(ry * Math.sin(ang))), (H / 2 - 4) / (Math.abs(rx * Math.sin(ang)) + Math.abs(ry * Math.cos(ang))));
  rx *= fit; ry *= fit;
  const C = [W / 2 + (rand() - 0.5) * Math.max(0, W - 2 * rx - 8) * 0.4, H / 2 + (rand() - 0.5) * Math.max(0, H - 2 * ry - 8) * 0.4];
  const ov = { cx: C[0], cy: C[1], rx, ry, ca: Math.cos(ang), sa: Math.sin(ang) };
  const wob = [rand() * 6.28, rand() * 6.28];
  const ovalPts = (k, grow = 0) => {
    const out = [];
    for (let i = 0; i < k; i++) {
      const t = (i / k) * Math.PI * 2, f = 1 + 0.04 * Math.sin(t * 3 + wob[0]) + 0.025 * Math.sin(t * 5 + wob[1]);
      const u = Math.cos(t) * (rx * f + grow), v = Math.sin(t) * (ry * f + grow);
      out.push([C[0] + u * ov.ca - v * ov.sa, C[1] + u * ov.sa + v * ov.ca]);
    }
    return out;
  };

  // Place : une tache irrégulière au centre.
  const placeR = K.place ? range(rand, K.place) : 0;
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
  const base = ang + (rand() < 0.5 ? 0 : Math.PI) + (rand() - 0.5) * 0.5;
  for (let r = 0; r < nRoads; r++) {
    const a = base + (r / nRoads) * Math.PI * 2 + (rand() - 0.5) * (nRoads > 1 ? 0.6 : 0);
    const dx = Math.cos(a), dy = Math.sin(a);
    const tx = dx > 0 ? (W - C[0]) / dx : dx < 0 ? -C[0] / dx : Infinity, ty = dy > 0 ? (H - C[1]) / dy : dy < 0 ? -C[1] / dy : Infinity;
    const len = Math.min(tx, ty) + 1, start = placeR * 0.85;
    const n = Math.max(3, Math.ceil((len - start) / 10)), amp = 1.5 + rand() * 4, ph = rand() * 6.28;
    const pts = [];
    for (let k = 0; k <= n; k++) {
      const t = k / n, s = lerp(start, len, t), off = amp * Math.sin(t * Math.PI * 1.6 + ph) * Math.min(1, t * 3);
      pts.push([C[0] + dx * s - dy * off, C[1] + dy * s + dx * off]);
    }
    lines.push(addLine(map, pts, K.road.width, K.road.terrain));
  }

  // Ruelles : un réseau à peu près en damier dans l'ovale, calé sur la première route, un peu
  // tordu ; une ruelle presque toute le long d'une route (doublon) est laissée.
  if (K.lanes) {
    const inner = [poly.pointsRing(ovalPts(48, -2.5))];
    const u0 = lines[0].walk.at(Math.min(8, lines[0].walk.total / 2)), A = Math.atan2(u0.uy, u0.ux);
    const roadZone = poly.union([], lines.flatMap((q) => poly.strokeRings(q.pts, 4.5)));
    const R = Math.max(rx, ry) + 4, sp = K.lanes;
    for (const dir of [A, A + Math.PI / 2]) {
      const ux = Math.cos(dir), uy = Math.sin(dir), nx = -uy, ny = ux;
      for (let off = -R + rand() * sp; off <= R; off += sp * (0.85 + rand() * 0.3)) {
        if (rand() < (K.laneDrop ?? 0.3)) continue;
        const pts = [], bend = (rand() - 0.5) * 6, ph = rand() * 6.28;
        for (let t = -R; t <= R; t += 4) {
          const w = bend * Math.sin((t / R) * Math.PI + ph);
          pts.push([C[0] + ux * t + nx * (off + w), C[1] + uy * t + ny * (off + w)]);
        }
        for (const piece of poly.clipPolyline(pts, false, inner, { inside: true })) {
          const L = walker(piece).total;
          if (L < 8) continue;
          const free = poly.clipPolyline(piece, false, roadZone).reduce((s, q) => s + walker(q).total, 0);
          if (free < L * 0.5) continue;
          const lane = addLine(map, piece, 1.6, kind === "bourg" ? "cobble" : "dirt", false);
          lane.lane = true;
          lines.push(lane);
        }
      }
    }
  }

  // Rues : chaque segment avec sa demi-largeur ; un bâtiment ne doit approcher aucun axe de plus près.
  const segs = lines.flatMap((q) => q.pts.slice(1).map((b, k) => ({ a: q.pts[k], b, r: q.width / 2 + 0.25 })));
  const placeHull = placePts ? convexHull(placePts) : null;
  const blocked = poly.union([], [...lines.flatMap((q) => poly.strokeRings(q.pts, q.width / 2 + 0.25)), ...(placePts ? [poly.pointsRing(placePts)] : [])]);
  const onStreet = (corners) => {
    if (placeHull && convexOverlap(corners, placeHull)) return true;
    const xs = corners.map((c) => c[0]), ys = corners.map((c) => c[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    for (const { a, b, r } of segs) {
      if (Math.max(a[0], b[0]) < x0 - r || Math.min(a[0], b[0]) > x1 + r || Math.max(a[1], b[1]) < y0 - r || Math.min(a[1], b[1]) > y1 + r) continue;
      if (polySegDist(corners, a, b) < r) return true;
    }
    return false;
  };
  const footprints = [];
  // Maisons et jardins dans l'ovale (un peu en dedans de l'enceinte).
  const limit = enclosure === "none" ? 1.08 : 1 - 2.5 / Math.min(rx, ry);
  const fits = (f, gap, margin = 1) => f.corners.every(([x, y]) => x > margin && y > margin && x < W - margin && y < H - margin && ovalDist(ov, x, y) < limit)
    && !footprints.some((g) => convexOverlap(grow(f, gap / 2).corners, grow(g, gap / 2).corners))
    && !onStreet(f.corners);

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
        s += w + range(rand, gapR);
        if (ovalDist(ov, cx, cy) > limit + 0.1) continue;
        out.push({ f: frame(cx, cy, ux, uy, w, d), dist: ovalDist(ov, cx, cy) });
      }
    }
    return out;
  };

  // Bâtiments spéciaux d'abord, au plus près de la place.
  const specials = [];
  for (const id of K.specials.slice(0, Math.max(0, Math.round(K.specials.length * Math.min(1, size + 0.25))))) {
    const S = SPECIALS[id];
    const pick = slots(S, [0.5, 1], [0.3, 0.8]).sort((a, b) => a.dist - b.dist).find((c) => fits(c.f, 1.2));
    if (!pick) continue;
    footprints.push(pick.f);
    specials.push(id);
    raise(pick.f, id, S.floor, S.door);
  }

  // Maisons : du centre vers le bord de l'ovale, avec un peu de désordre.
  const cands = slots(K.house, K.gap, K.setback).map((c) => ({ ...c, key: c.dist + (rand() - 0.5) * 0.25 })).sort((a, b) => a.key - b.key);
  let houses = 0;
  const gardens = [];
  for (const c of cands) {
    if (houses >= target) break;
    if (!fits(c.f, K.gap[0])) continue;
    footprints.push(c.f);
    houses++;
    const floor = material === "mix" ? (rand() < 0.6 ? "wood" : "stone") : material;
    raise(c.f, "house", floor, 0.8);
    // Potager derrière la maison.
    if (rand() < K.gardens) {
      const gd = 3 + rand() * 3, g = frame(c.f.cx + c.f.nx * (c.f.d / 2 + 0.6 + gd / 2), c.f.cy + c.f.ny * (c.f.d / 2 + 0.6 + gd / 2), c.f.ux, c.f.uy, c.f.w, gd);
      if (fits(g, 0.6)) { footprints.push(g); gardens.push(g); }
    }
  }
  for (const g of gardens) garden(map, g, rand);

  // Place : puits au centre (les étals viennent avec la mise en scène).
  if (K.well) well(map, placeR ? C : lines[0].pts[0], placeR ? 0 : K.road.width / 2 + 1.5, rand);
  // Arbres dans les cours, entre les maisons.
  const houseZone = poly.union(blocked, footprints.map((f) => poly.pointsRing(grow(f, 1.2).corners)));
  const yard = [];
  for (let t = 0, want = Math.round(houses * K.yardTrees); t < want * 30 && yard.length < want; t++) {
    const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * Math.min(limit, 1) * 0.97, u = Math.cos(a) * r * rx, v = Math.sin(a) * r * ry;
    const x = C[0] + u * ov.ca - v * ov.sa, y = C[1] + u * ov.sa + v * ov.ca;
    if (x < 1 || y < 1 || x > W - 1 || y > H - 1 || poly.pointInRings(houseZone, x, y) || yard.some(([px, py]) => Math.hypot(px - x, py - y) < 3.5)) continue;
    yard.push([x, y]);
    const k = ["appletree", "appletree", "oak", "birch", "bush"][Math.floor(rand() * 5)];
    M.addProp(map, `${TREE_PREFIX}${k}`, x, y, Math.round(rand() * 360), k === "oak" ? 0.45 + rand() * 0.2 : 0.7 + rand() * 0.3, Math.floor(rand() * 2 ** 20));
  }

  // Enceinte ovale, une porte là où passe chaque route ou ruelle.
  let gates = 0;
  const doors = [];
  if (enclosure !== "none") gates = addEnclosure(map, ovalPts(Math.max(16, Math.round((Math.PI * (rx + ry)) / 3)), 0.5), lines, enclosure, doors);

  // Étals, objets de rue, clôtures, et l'attaque s'il y en a une.
  dressTown(map, rand, {
    houses: homes, lines, gates: doors, gardens: gardens.map((g) => g.corners), urban: kind === "bourg", attacked,
    place: placeR ? { x: C[0], y: C[1], r: placeR, hub: 1.4 } : null, stalls: placeR && K.stalls ? Math.round(range(rand, K.stalls)) : 0,
    inside: (x, y) => ovalDist(ov, x, y) < (enclosure === "none" ? 1.1 : 1 - 1.6 / Math.min(rx, ry))
  });

  const village = [poly.pointsRing(ovalPts(48, 3))];
  // Alentours : le biome, mais rien de grand dans le village, (les champs viennent après).
  const biome = o.biome === null || o.biome === "" ? null : TOWN_BIOMES.includes(o.biome) ? o.biome : "plains";
  if (biome && BIOME_BY_ID.has(biome)) {
    applyBiome(map, biome, rand, { density: o.density ?? 1 });
    const clear = poly.union(village, footprints.map((f) => poly.pointsRing(grow(f, 3).corners)));
    map.props = map.props.filter((p) => {
      if (!p.b) return true;
      // Les touffes semées autour d'un arbre peuvent déborder dans une maison.
      if (poly.pointInRings(map.rooms, p.x, p.y)) return false;
      const def = TREE_BY_TYPE.get(p.type), big = def && (def.canopy || def.w > 1.6);
      return !big || !poly.pointInRings(clear, p.x, p.y);
    });
  }
  // Le biome a recouvert la place et les abords : la terre y est tassée par les pas, sans rien qui pousse.
  const trodden = placePts ? [poly.pointsRing(placePts)] : [];
  if (placePts) M.paintArea(map, trodden, K.placeSoil);
  const yards = [];
  for (const h of homes) yards.push(poly.pointsRing(apron(h, rand)));
  if (yards.length) M.paintArea(map, poly.difference(poly.difference(poly.union([], yards), map.rooms), trodden), "dirt");
  for (const g of gardens) M.paintArea(map, [poly.pointsRing(g.corners)], "dirt");
  const busy = map.props.filter((p) => !p.b && !p.type.startsWith(TREE_PREFIX));
  map.props = map.props.filter((p) => !p.b || !(poly.pointInRings(trodden, p.x, p.y) || poly.pointInRings(yards, p.x, p.y) || gardens.some((g) => poly.pointInRings([poly.pointsRing(g.corners)], p.x, p.y)) || busy.some((q) => Math.abs(q.x - p.x) < 1.7 && Math.abs(q.y - p.y) < 1.7)));
  // Champs : une ceinture de parcelles autour du village, hors des routes.
  let fieldZone = [];
  if (o.fields !== false && K.fields) {
    const roadsOut = poly.union([], lines.filter((q) => !q.lane).flatMap((q) => poly.strokeRings(q.pts, q.width / 2 + 1.2)));
    const ring = [poly.pointsRing(ovalPts(48, K.fields * Math.min(1, Math.max(rx, ry) / 25)))];
    for (const { pts, angle } of parcels(W, H, rand, K.fieldSize).parcels) {
      const c = pts.reduce((s, q) => [s[0] + q[0] / pts.length, s[1] + q[1] / pts.length], [0, 0]);
      if (!poly.pointInRings(ring, c[0], c[1]) || rand() < 0.15) continue;
      const shape = poly.difference(poly.difference(poly.intersection(poly.offsetRings([poly.pointsRing(pts)], -0.9), ring), village), roadsOut);
      if (poly.totalArea(shape) < 30) continue;
      const soil = ["wheat", "wheat", "dirt", "grass"][Math.floor(rand() * 4)];
      M.paintArea(map, shape, soil);
      fieldZone = poly.union(fieldZone, shape);
      // Rien du biome ne pousse dans un champ.
      map.props = map.props.filter((p) => !p.b || !poly.pointInRings(shape, p.x, p.y));
      // Terre cultivée : des rangs de plantes basses.
      if (soil === "dirt") {
        const crop = ["lavender", "bilberry", "wildflowers"][Math.floor(rand() * 3)], seed = Math.floor(rand() * 2 ** 20);
        for (const [a, b] of rowSegments(pts, angle, 1.1, 1.2)) {
          const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
          for (let s = 0; s <= L; s += 0.7) {
            const x = lerp(a[0], b[0], L ? s / L : 0), y = lerp(a[1], b[1], L ? s / L : 0);
            if (poly.pointInRings(shape, x, y)) M.addProp(map, `${TREE_PREFIX}${crop}`, x, y, Math.round(rand() * 360), 0.7, seed + Math.floor(rand() * 6));
          }
        }
      }
    }
  }

  return { houses, specials, gates, width: W, height: H, centre: C };
}

/** Polyligne d'une route : chemin courbe ajouté à la carte, et sa forme aplatie. */
function addLine(map, pts, width, terrain, smooth = true) {
  const nodes = smooth ? smoothNodes(pts) : pts.map(([x, y]) => ({ x, y }));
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
  const home = { pts: f.corners, face: 0, door: f.local(door, 0), role, wall };
  const P = (x, y, type, a = 0, k = 1) => { const [px, py] = f.local(x, y); M.addProp(map, type, px, py, f.angle + a, k); };
  // Cloison : l'arrière-salle de l'auberge (cuisine), le chœur du temple n'en a pas.
  if (role === "inn" || role === "hall") {
    const y = f.d * 0.68, a = f.local(0, y), b = f.local(f.w, y);
    const part = M.addWall(map, [{ x: a[0], y: a[1] }, { x: b[0], y: b[1] }], false);
    M.addDoor(map, part.id, f.w * 0.75, 0.9);
  }
  if (!furnish) return home;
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
  return home;
}

/** Couverture d'un bâtiment : chaume et bardeaux au village, tuiles et ardoises au bourg ; une cheminée allumée çà et là. */
export function roofFor(role, floor, kind, rand) {
  const q = rand(), rural = kind === "hamlet" || kind === "village";
  const roof = role === "temple" || role === "hall" ? "slate" : role === "inn" ? "tile" : role === "forge" ? "shingle"
    : rural ? (floor === "wood" ? (q < 0.68 ? "thatch" : "shingle") : q < 0.7 ? "tile" : "slate")
      : floor === "wood" ? (q < 0.6 ? "tile" : q < 0.88 ? "shingle" : "slate") : q < 0.45 ? "slate" : "tile";
  return { roof, ...(role === "inn" || role === "forge" || (role === "house" && rand() < 0.16) ? { smoke: 1 } : {}) };
}

/** Abords d'une maison : une tache de terre battue, plus large devant la porte. */
function apron(h, rand) {
  const n = h.pts.length, cx = h.pts.reduce((s, p) => s + p[0], 0) / n, cy = h.pts.reduce((s, p) => s + p[1], 0) / n, out = [];
  for (let k = 0; k < n; k++) {
    const a = h.pts[k], b = h.pts[(k + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, m = Math.max(2, Math.round(L / 1.1));
    for (let i = 0; i < m; i++) {
      const x = lerp(a[0], b[0], i / m), y = lerp(a[1], b[1], i / m), d = Math.hypot(x - cx, y - cy) || 1, near = h.door ? Math.max(0, 1 - Math.hypot(x - h.door[0], y - h.door[1]) / 2.6) : 0, e = 0.25 + rand() * 0.65 + near * 1.1;
      out.push([x + ((x - cx) / d) * e, y + ((y - cy) / d) * e]);
    }
  }
  return out;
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
  M.addWall(map, smoothNodes([...pts, pts[0]]).slice(0, -1), true).style = "well";
}

/**
 * Enceinte le long d'une boucle : mur fermé, une porte sur chaque route qui la traverse.
 * Muraille : chemin de ronde à créneaux, tours rondes de loin en loin. doors : reçoit la place de chaque porte.
 * @returns {number} nombre de portes
 */
function addEnclosure(map, loop, lines, kind, doors = []) {
  const W = map.width, H = map.height;
  loop = loop.map(([x, y]) => [Math.min(W - 1.2, Math.max(1.2, x)), Math.min(H - 1.2, Math.max(1.2, y))]);
  const wall = M.addWall(map, loop.map(([x, y]) => ({ x, y })), true);
  wall.style = kind === "wall" ? "rampart" : "palisade";
  const lw = walker(loop, true);
  const gates = [];
  for (const q of lines) for (const s of crossings(loop, q.pts)) {
    if (gates.some((g) => Math.abs(g.s - s) < 2.5)) continue;
    gates.push({ s, w: q.width + 0.6 });
    M.addDoor(map, wall.id, s, q.width + 0.6);
  }
  for (const g of gates) { const p = lw.at(g.s); doors.push([p.x, p.y]); }
  if (kind !== "wall") return gates.length;
  // Tours : de part et d'autre de chaque porte, puis environ toutes les 28 cases.
  const mod = (s) => ((s % lw.total) + lw.total) % lw.total;
  const near = (a, b) => Math.min(Math.abs(mod(a) - mod(b)), lw.total - Math.abs(mod(a) - mod(b)));
  const towers = gates.flatMap((g) => [mod(g.s - g.w / 2 - 1.6), mod(g.s + g.w / 2 + 1.6)]);
  for (let s = 0; s < lw.total - 8; s += 28) if (!towers.some((t) => near(t, s) < 10)) towers.push(s);
  for (const s of towers) {
    const p = lw.at(s), pts = [];
    for (let k = 0; k < 14; k++) pts.push([p.x + Math.cos((k / 14) * Math.PI * 2) * 1.5, p.y + Math.sin((k / 14) * Math.PI * 2) * 1.5]);
    M.paintArea(map, [poly.pointsRing(pts)], "stone");
    M.addWall(map, pts.map(([x, y]) => ({ x, y })), true).style = "tower";
  }
  return gates.length;
}
