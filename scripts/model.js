/**
 * Modèle de carte vectoriel : données pures, sans Foundry ni DOM.
 * Unités : cases (une case = `gridSize` px dans la scène). La grille n'est qu'une aide.
 *
 *   terrains : { idDeSol: anneaux }   zones de sol, sans recouvrement entre sols
 *   rooms    : anneaux                emprise des pièces (non dessinée, sert à fusionner les pièces)
 *   walls    : [{ id, closed, nodes:[{x,y,i?,o?}] }]
 *   paths    : [{ id, closed, nodes, width, terrain, edge, edgeWidth, flow, speed }]
 *              flow : sens du courant d'une rivière (1 : sens du tracé, -1 : inverse, 0 : eau calme),
 *              speed : vitesse du courant (1 = normale)
 *              chemin : bande de sol le long d'une courbe (route, quai, rivière), avec une bordure
 *              optionnelle (edge : un sol, edgeWidth : largeur de chaque bord) ; purement visuel
 *              planks : passerelle ; trench : tranchée (walled : murs Foundry à ses bords) ;
 *              wire : barbelés (dessinés par trench.js)
 *   doors    : [{ id, wall, s, w, kind:"door"|"secret"|"breach" }]   s : position du centre le long du mur
 *   props    : [{ id, type, x, y, a, k }]                   centre, angle en degrés, échelle
 *   wind     : vent dans l'herbe (voir wind.js)
 *   water    : rendu et animation de l'eau (voir water.js)
 *   assets   : { id: asset }       copie des assets de bibliothèque utilisés (voir library.js)
 *
 * Un sol ou un type d'objet est soit un élément du catalogue intégré (« stone », « barrel »),
 * soit un asset de bibliothèque (« asset:<id> »).
 *
 * Les fonctions de modification changent la carte sur place et renvoient true si
 * quelque chose a changé (pour ne pas encombrer l'historique).
 */
import {
  FORMAT_VERSION, MIN_CELLS, MAX_CELLS, DEFAULT_GRID_SIZE, MIN_GRID_SIZE, MAX_GRID_SIZE
} from "./constants.js";
import { TERRAIN_IDS, PROP_BY_ID, BIOME_SOILS } from "./catalog.js";
import { normalizeAsset, mapAsset, pruneAssets } from "./library.js";
import { TREE_BY_TYPE, TREE_PREFIX, OLD_TREE_W } from "./trees.js";
import { normalizeWar } from "./war.js";
import { normalizeWind } from "./wind.js";
import { normalizeWater } from "./water.js";
import { normalizeWaterData, emptyWaterData } from "./water-data.js";
import { flattenNodes, flattenWithParams, subNodes, cleanNode, project, polylineLength, round3 } from "./curves.js";
import * as poly from "./poly.js";

export const DOOR_KINDS = ["door", "secret", "breach"];
/** Murs dessinés autrement (trench.js) : béton d'un blockhaus, mur en ruine. */
export const WALL_STYLES = ["timber", "concrete", "ruin", "rampart", "palisade", "tower", "well", "fountain"];
/** Toits posés sur un mur fermé (wall.roof), et leur état : 0 intact, 1 troué, 2 en feu. */
export const ROOFS = ["thatch", "tile", "shingle", "slate"];
export const WALL_TOLERANCE = 0.02;

const clamp = (v, min, max, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const clampInt = (v, min, max, fallback) => Math.round(clamp(v, min, max, fallback));
const isPoint = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);

/* -------------------------------------------- */
/*  Création et validation                      */
/* -------------------------------------------- */

export function createMap({ name = "", width = 30, height = 20, gridSize = DEFAULT_GRID_SIZE, background = "#1d1b19" } = {}) {
  return {
    v: FORMAT_VERSION,
    // Arbres à taille réelle (depuis la 0.2.2).
    real: 1,
    name: String(name ?? ""),
    width: clampInt(width, MIN_CELLS, MAX_CELLS, 30),
    height: clampInt(height, MIN_CELLS, MAX_CELLS, 20),
    gridSize: clampInt(gridSize, MIN_GRID_SIZE, MAX_GRID_SIZE, DEFAULT_GRID_SIZE),
    background: /^#[0-9a-f]{6}$/i.test(background) ? background : "#1d1b19",
    terrains: {},
    rooms: [],
    walls: [],
    paths: [],
    // Falaises : parois à pic dessinées le long de leur pied (cliff.js).
    cliffs: [],
    doors: [],
    props: [],
    assets: {},
    wind: normalizeWind(null),
    water: normalizeWater(null),
    waterData: emptyWaterData(),
    // Biome de toute la carte : son sol en fond, sa végétation semée (objets marqués b).
    biome: null,
    // Mètres par case : 1,5 pour une battlemap ; plus pour la scène d'une case entière de l'Atlas.
    scale: 1.5,
    seq: 0,
    sceneId: null
  };
}

const nextId = (map, prefix) => `${prefix}${++map.seq}`;

export const PATH_MIN_WIDTH = 0.2;
export const FLOW_MIN_SPEED = 0.2;
export const FLOW_MAX_SPEED = 3;
export const PATH_MAX_WIDTH = 20;

/** Mur ou chemin : les deux sont des courbes à nœuds, retouchées de la même façon. */
export function curveById(map, id) {
  return map.walls.find((w) => w.id === id) ?? map.paths?.find((q) => q.id === id) ?? null;
}

/** Sol connu de la carte : catalogue intégré ou texture de bibliothèque copiée dans la carte. */
export function isTerrain(map, id) {
  return TERRAIN_IDS.has(id) || mapAsset(map, id)?.kind === "texture";
}

/** Définition d'un type d'objet ({ w, h, svg } ou asset image), ou null. */
export function propDef(map, type) {
  if (PROP_BY_ID.has(type)) return PROP_BY_ID.get(type);
  if (TREE_BY_TYPE.has(type)) return TREE_BY_TYPE.get(type);
  const a = mapAsset(map, type);
  return a?.kind === "prop" ? a : null;
}

function cleanRings(rings) {
  return (Array.isArray(rings) ? rings : [])
    .filter((r) => Array.isArray(r) && r.length >= 6 && r.length % 2 === 0 && r.every(Number.isFinite))
    .map((r) => r.map(round3));
}

function cleanNodes(nodes) {
  return (Array.isArray(nodes) ? nodes : [])
    .filter((n) => n && Number.isFinite(n.x) && Number.isFinite(n.y))
    .map((n) => cleanNode({ x: n.x, y: n.y, i: isPoint(n.i) ? n.i : null, o: isPoint(n.o) ? n.o : null }));
}

/**
 * Remet en forme une carte venue de l'extérieur (sauvegarde, import) :
 * valeurs bornées, entrées inconnues ou abîmées écartées.
 */
export function normalizeMap(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const map = createMap(src);
  map.sceneId = typeof src.sceneId === "string" ? src.sceneId : null;
  map.wind = normalizeWind(src.wind);
  map.water = normalizeWater(src.water);
  map.waterData = normalizeWaterData(src.waterData);
  map.biome = src.biome && typeof src.biome.id === "string" && BIOME_SOILS[src.biome.id]
    ? { id: src.biome.id, density: round3(clamp(src.biome.density, 0.2, 3, 1)), ...(src.biome.war ? { war: normalizeWar(src.biome.war) } : {}) } : null;
  if (src.inches) map.inches = true;
  map.scale = Number.isFinite(src.scale) && src.scale > 0 ? Math.min(10000, src.scale) : 1.5;
  map.seq = clampInt(src.seq, 0, Number.MAX_SAFE_INTEGER, 0);
  const ids = new Set();
  const uid = (id, prefix) => {
    let out = typeof id === "string" && id && !ids.has(id) ? id : nextId(map, prefix);
    while (ids.has(out)) out = nextId(map, prefix);
    ids.add(out);
    return out;
  };

  for (const [id, asset] of Object.entries(src.assets ?? {})) {
    const a = normalizeAsset({ ...asset, id });
    if (a) { delete a.tags; map.assets[a.id] = a; }
  }

  for (const [terrain, rings] of Object.entries(src.terrains ?? {})) {
    if (!isTerrain(map, terrain)) continue;
    const clean = cleanRings(rings);
    if (clean.length) map.terrains[terrain] = clean;
  }
  map.rooms = cleanRings(src.rooms);

  for (const w of Array.isArray(src.walls) ? src.walls : []) {
    const nodes = cleanNodes(w?.nodes);
    if (nodes.length < 2) continue;
    // cliff : pied de falaise (canyon), un mur pour Foundry mais rien de dessiné ; b : posé par un biome.
    map.walls.push({ id: uid(w.id, "w"), closed: !!w.closed && nodes.length > 2, nodes, ...(w.cliff ? { cliff: true } : {}), ...(WALL_STYLES.includes(w.style) ? { style: w.style } : {}), ...(w.closed && ROOFS.includes(w.roof) ? { roof: w.roof, ...(w.smoke ? { smoke: 1 } : {}) } : {}), ...([1, 2, 3].includes(w.hurt) ? { hurt: w.hurt } : {}), ...(w.b ? { b: 1 } : {}) });
  }
  for (const c of Array.isArray(src.cliffs) ? src.cliffs : []) {
    const nodes = cleanNodes(c?.nodes).map(({ x, y }) => ({ x, y }));
    if (nodes.length < 2) continue;
    map.cliffs.push({
      id: uid(c.id, "f"), closed: !!c.closed && nodes.length > 2, nodes,
      width: round3(clamp(c.width, 0.5, 12, 3)), side: c.side === -1 ? -1 : 1, rock: c.rock === "red" ? "red" : "grey",
      wall: c.wall !== false, seed: Number.isInteger(c.seed) ? c.seed : 1, ...(c.b ? { b: 1 } : {})
    });
  }
  for (const q of Array.isArray(src.paths) ? src.paths : []) {
    const nodes = cleanNodes(q?.nodes);
    if (nodes.length < 2 || !isTerrain(map, q.terrain)) continue;
    map.paths.push({
      id: uid(q.id, "c"), closed: !!q.closed && nodes.length > 2, nodes,
      width: round3(clamp(q.width, PATH_MIN_WIDTH, PATH_MAX_WIDTH, 2)),
      terrain: q.terrain,
      edge: q.edge && isTerrain(map, q.edge) ? q.edge : null,
      edgeWidth: round3(clamp(q.edgeWidth, 0.05, 3, 0.35)),
      flow: [1, -1, 0].includes(q.flow) ? q.flow : 1,
      speed: round3(clamp(q.speed, FLOW_MIN_SPEED, FLOW_MAX_SPEED, 1)),
      ...(q.planks ? { planks: true } : {}), ...(q.trench ? { trench: true } : q.wire ? { wire: true } : {}), ...(q.trench && q.walled ? { walled: true } : {}), ...(q.b ? { b: true } : {})
    });
  }
  const wallIds = new Set(map.walls.map((w) => w.id));
  for (const d of Array.isArray(src.doors) ? src.doors : []) {
    if (!d || !wallIds.has(d.wall) || !Number.isFinite(d.s)) continue;
    map.doors.push({
      id: uid(d.id, "d"), wall: d.wall, s: round3(Math.max(0, d.s)),
      w: round3(clamp(d.w, 0.25, 8, 1)), kind: DOOR_KINDS.includes(d.kind) ? d.kind : "door"
    });
  }
  for (const p of Array.isArray(src.props) ? src.props : []) {
    if (!p || !propDef(map, p.type) || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    map.props.push({
      id: uid(p.id, "p"), type: p.type, x: round3(p.x), y: round3(p.y),
      a: round3(((Number(p.a) || 0) % 360 + 360) % 360), k: round3(clamp(p.k, 0.25, 4, 1)),
      ...(Number.isInteger(p.s) ? { s: p.s >>> 0 } : {}),
      ...(p.hurt ? { hurt: p.hurt === 2 ? 2 : 1 } : {}),
      ...(p.b ? { b: 1 } : {})
    });
  }
  if (src.finish && typeof src.finish === "object") map.finish = JSON.parse(JSON.stringify(src.finish));
  // Carte d'avant les tailles réelles : ses arbres gardent la taille qu'ils avaient.
  if (src.real !== 1) {
    for (const p of map.props) {
      const old = p.type.startsWith(TREE_PREFIX) ? OLD_TREE_W[p.type.slice(TREE_PREFIX.length)] : null, def = old && TREE_BY_TYPE.get(p.type);
      if (def) p.k = round3(clamp(p.k * old / def.w, 0.25, 4, 1));
    }
  }
  pruneAssets(map);
  return map;
}

export const cloneMap = (map) => JSON.parse(JSON.stringify(map));

export function isEmpty(map) {
  return !Object.keys(map.terrains).length && !map.walls.length && !map.props.length && !map.paths?.length && !map.biome;
}

/* -------------------------------------------- */
/*  Murs : géométrie                            */
/* -------------------------------------------- */

export const wallPoints = (wall, tol = WALL_TOLERANCE) => flattenNodes(wall.nodes, wall.closed, tol);

/** Mur le plus proche d'un point, à moins de `maxDist`. */
export function nearestWall(map, x, y, maxDist = Infinity) {
  let best = null;
  for (const wall of map.walls) {
    const pts = wallPoints(wall);
    const hit = project(pts, wall.closed, x, y);
    if (hit.d <= maxDist && (!best || hit.d < best.d)) best = { wall, ...hit, length: polylineLength(pts, wall.closed) };
  }
  return best;
}

/** Position des portes dans le plan (pour les raccrocher après une modification des murs). */
function doorAnchors(map) {
  const out = new Map();
  for (const door of map.doors) {
    const wall = map.walls.find((w) => w.id === door.wall);
    if (wall) out.set(door.id, pointOnWall(wall, door.s));
  }
  return out;
}

export function pointOnWall(wall, s) {
  const pts = wallPoints(wall);
  if (!pts.length) return null;
  // Abscisse → point : parcours simple.
  let acc = 0;
  const n = pts.length, segs = wall.closed ? n : n - 1;
  const total = polylineLength(pts, wall.closed);
  let target = wall.closed ? ((s % total) + total) % total : Math.min(total, Math.max(0, s));
  for (let k = 0; k < segs; k++) {
    const [ax, ay] = pts[k], [bx, by] = pts[(k + 1) % n];
    const len = Math.hypot(bx - ax, by - ay);
    if (acc + len >= target || k === segs - 1) {
      const t = len ? Math.min(1, (target - acc) / len) : 0;
      return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, tx: len ? (bx - ax) / len : 1, ty: len ? (by - ay) / len : 0 };
    }
    acc += len;
  }
  return { x: pts[0][0], y: pts[0][1], tx: 1, ty: 0 };
}

/** Raccroche chaque porte au mur le plus proche de sa position d'avant ; les portes orphelines disparaissent. */
function rebindDoors(map, anchors) {
  map.doors = map.doors.filter((door) => {
    const pos = anchors.get(door.id);
    if (!pos) return false;
    const hit = nearestWall(map, pos.x, pos.y, 0.05);
    if (!hit) return false;
    door.wall = hit.wall.id;
    door.s = round3(hit.s);
    return true;
  });
}

/* -------------------------------------------- */
/*  Sols                                        */
/* -------------------------------------------- */

/** Peint une zone avec un sol : elle remplace les autres sols à cet endroit. */
export function paintArea(map, rings, terrain) {
  if (!isTerrain(map, terrain) || !rings?.length) return false;
  const clipped = poly.intersection(rings, poly.rectRings(0, 0, map.width, map.height));
  if (!clipped.length) return false;
  const before = JSON.stringify(map.terrains);
  for (const id of Object.keys(map.terrains)) {
    if (id === terrain) continue;
    const rest = poly.difference(map.terrains[id], clipped);
    if (rest.length) map.terrains[id] = rest;
    else delete map.terrains[id];
  }
  map.terrains[terrain] = poly.union(map.terrains[terrain] ?? [], clipped);
  return JSON.stringify(map.terrains) !== before;
}

/**
 * Gomme une zone.
 * @param {{floor?:boolean, walls?:boolean, props?:boolean}} what
 */
export function eraseArea(map, rings, { floor = true, walls = true, props = true } = {}) {
  if (!rings?.length) return false;
  let changed = false;
  if (floor) {
    for (const id of Object.keys(map.terrains)) {
      const before = map.terrains[id];
      const rest = poly.difference(before, rings);
      if (JSON.stringify(rest) !== JSON.stringify(before)) changed = true;
      if (rest.length) map.terrains[id] = rest;
      else delete map.terrains[id];
    }
    map.rooms = poly.difference(map.rooms, rings);
    changed = clipPaths(map, rings) || changed;
  }
  if (walls) changed = clipWalls(map, rings) || changed;
  if (props) {
    const n = map.props.length;
    map.props = map.props.filter((p) => !poly.pointInRings(rings, p.x, p.y));
    changed = changed || map.props.length !== n;
  }
  return changed;
}

/* -------------------------------------------- */
/*  Murs : modifications                        */
/* -------------------------------------------- */

export function addWall(map, nodes, closed = false) {
  const clean = cleanNodes(nodes);
  if (clean.length < 2) return null;
  const wall = { id: nextId(map, "w"), closed: !!closed && clean.length > 2, nodes: clean };
  map.walls.push(wall);
  return wall;
}

/**
 * Falaise le long d'un pied (nœuds), qui monte du côté `side` (1 : à gauche du tracé) sur `width` cases.
 * @param {{width?:number, side?:1|-1, rock?:"grey"|"red", wall?:boolean, closed?:boolean, seed?:number}} [o]
 */
export function addCliff(map, nodes, { width = 3, side = 1, rock = "grey", wall = true, closed = false, seed } = {}) {
  const clean = cleanNodes(nodes).map(({ x, y }) => ({ x, y }));
  if (clean.length < 2) return null;
  map.cliffs ??= [];
  const cliff = {
    id: nextId(map, "f"), closed: !!closed && clean.length > 2, nodes: clean, width: round3(clamp(width, 0.5, 12, 3)),
    side: side === -1 ? -1 : 1, rock: rock === "red" ? "red" : "grey", wall: wall !== false,
    seed: Number.isInteger(seed) ? seed : Math.floor(Math.random() * 2 ** 31)
  };
  map.cliffs.push(cliff);
  return cliff;
}

/**
 * Retire les parties de murs à l'intérieur d'une zone (`keepInside` : garde l'intérieur).
 * Un mur coupé devient un ou plusieurs murs ouverts dont les courbes sont découpées
 * exactement : ils restent retouchables. Les portes suivent leur morceau.
 */
function clipWalls(map, rings, { keepInside = false } = {}) {
  const anchors = doorAnchors(map);
  let changed = false;
  const next = [];
  for (const wall of map.walls) {
    const pieces = clipNodes(wall.nodes, wall.closed, rings, keepInside);
    if (pieces === null) { next.push(wall); continue; }
    changed = true;
    for (const nodes of pieces) next.push({ id: nextId(map, "w"), closed: false, nodes, ...(wall.cliff ? { cliff: true } : {}), ...(wall.style ? { style: wall.style } : {}), ...(wall.hurt ? { hurt: wall.hurt } : {}), ...(wall.b ? { b: 1 } : {}) });
  }
  if (!changed) return false;
  map.walls = next;
  rebindDoors(map, anchors);
  return true;
}

/** Morceaux (en nœuds) d'un tracé coupé par une zone ; null s'il n'est pas touché. */
function clipNodes(nodes, closed, rings, keepInside = false) {
  const { points } = flattenWithParams(nodes, closed, 0.005);
  const intervals = poly.clipIntervals(points, closed, rings, { inside: keepInside });
  if (intervals.length === 1 && intervals[0][2] === "loop") return null;
  const total = polylineLength(points, closed);
  if (!closed && intervals.length === 1 && intervals[0][0] < 1e-9 && Math.abs(intervals[0][1] - total) < 1e-9) return null;
  return intervals
    .filter(([a, b]) => b - a >= 0.02)
    .map(([a, b]) => subNodes(nodes, closed, a, b, 0.005))
    .filter((n) => n.length >= 2);
}

/* -------------------------------------------- */
/*  Chemins                                     */
/* -------------------------------------------- */

export function addPath(map, nodes, { closed = false, width = 2, terrain = "cobble", edge = null, edgeWidth = 0.35, flow = 1, speed = 1, style = "soil" } = {}) {
  const clean = cleanNodes(nodes);
  if (clean.length < 2 || !isTerrain(map, terrain)) return null;
  const path = {
    id: nextId(map, "c"), closed: !!closed && clean.length > 2, nodes: clean,
    width: round3(clamp(width, PATH_MIN_WIDTH, PATH_MAX_WIDTH, 2)), terrain,
    edge: edge && isTerrain(map, edge) ? edge : null, edgeWidth: round3(clamp(edgeWidth, 0.05, 3, 0.35)),
    flow: [1, -1, 0].includes(flow) ? flow : 1, speed: round3(clamp(speed, FLOW_MIN_SPEED, FLOW_MAX_SPEED, 1))
  };
  setPathStyle(path, style);
  map.paths.push(path);
  return path;
}

/** Ce qu'est un chemin : bande de sol, passerelle, tranchée ou barbelés. */
export const PATH_STYLES = ["soil", "trench", "wire"];
export const pathStyle = (q) => (q.trench ? "trench" : q.wire ? "wire" : "soil");
function setPathStyle(q, style) {
  if (!PATH_STYLES.includes(style)) return;
  delete q.trench; delete q.wire;
  if (style !== "soil") { q[style] = true; delete q.planks; if (q.terrain === "water") q.terrain = "dirt"; }
  if (style !== "trench") delete q.walled;
}

/** Demi-largeur occupée par un chemin, talus et bordure compris (rien ne pousse dedans). */
export const pathReach = (q) => q.width / 2 + (q.trench ? 0.75 : q.wire ? 0.05 : q.edge ? q.edgeWidth : 0);

export function updatePath(map, id, changes) {
  const q = map.paths?.find((x) => x.id === id);
  if (!q) return false;
  const before = JSON.stringify(q);
  if (changes.width != null) q.width = round3(clamp(changes.width, PATH_MIN_WIDTH, PATH_MAX_WIDTH, q.width));
  if (changes.edgeWidth != null) q.edgeWidth = round3(clamp(changes.edgeWidth, 0.05, 3, q.edgeWidth));
  if (changes.terrain && isTerrain(map, changes.terrain)) q.terrain = changes.terrain;
  if ("edge" in changes) q.edge = changes.edge && isTerrain(map, changes.edge) ? changes.edge : null;
  if (changes.closed != null) q.closed = !!changes.closed && q.nodes.length > 2;
  if (changes.flow != null && [1, -1, 0].includes(Number(changes.flow))) q.flow = Number(changes.flow);
  if (changes.speed != null) q.speed = round3(clamp(changes.speed, FLOW_MIN_SPEED, FLOW_MAX_SPEED, q.speed));
  if ("style" in changes) setPathStyle(q, changes.style);
  if (changes.walled != null && q.trench) { if (changes.walled) q.walled = true; else delete q.walled; }
  if (changes.planks != null) { if (changes.planks) q.planks = true; else delete q.planks; }
  return JSON.stringify(q) !== before;
}

/** Chemin le plus proche d'un point, en tenant compte de sa largeur. */
export function nearestPath(map, x, y, maxDist = 0) {
  let best = null;
  for (const q of map.paths ?? []) {
    const pts = flattenNodes(q.nodes, q.closed, WALL_TOLERANCE);
    const hit = project(pts, q.closed, x, y);
    const d = Math.max(0, hit.d - q.width / 2 - (q.edge ? q.edgeWidth : 0));
    if (d <= maxDist && (!best || d < best.d)) best = { path: q, d, s: hit.s };
  }
  return best;
}

/** Gomme : un chemin coupé garde son style, ses morceaux restent retouchables. */
function clipPaths(map, rings) {
  if (!map.paths?.length) return false;
  let changed = false;
  const next = [];
  for (const q of map.paths) {
    const pieces = clipNodes(q.nodes, q.closed, rings);
    if (pieces === null) { next.push(q); continue; }
    changed = true;
    for (const nodes of pieces) next.push({ ...q, id: nextId(map, "c"), closed: false, nodes });
  }
  if (changed) map.paths = next;
  return changed;
}

/** Gomme d'eau : retire l'eau peinte et coupe les rivières sous la gomme, rien d'autre. */
export function eraseWater(map, rings) {
  if (!rings?.length) return false;
  let changed = false;
  if (map.terrains.water) {
    const rest = poly.difference(map.terrains.water, rings);
    changed = JSON.stringify(rest) !== JSON.stringify(map.terrains.water);
    if (rest.length) map.terrains.water = rest; else delete map.terrains.water;
  }
  const others = map.paths.filter((q) => q.terrain !== "water");
  const rivers = { paths: map.paths.filter((q) => q.terrain === "water"), seq: map.seq };
  if (clipPaths(rivers, rings)) {
    changed = true;
    map.seq = rivers.seq;
    map.paths = [...others, ...rivers.paths];
  }
  return changed;
}

/** Supprime un mur (et ses portes) ou un chemin. */
export function removeWall(map, id) {
  const n = map.walls.length + (map.paths?.length ?? 0);
  map.walls = map.walls.filter((w) => w.id !== id);
  map.doors = map.doors.filter((d) => d.wall !== id);
  if (map.paths) map.paths = map.paths.filter((q) => q.id !== id);
  return map.walls.length + (map.paths?.length ?? 0) !== n;
}

export function moveWall(map, id, dx, dy) {
  const wall = curveById(map, id);
  if (!wall || (!dx && !dy)) return false;
  for (const n of wall.nodes) { n.x = round3(n.x + dx); n.y = round3(n.y + dy); }
  return true;
}

/** Déplace un nœud ; les portes gardent leur position relative le long du mur. */
export function moveNode(map, id, index, x, y) {
  const wall = curveById(map, id);
  const node = wall?.nodes[index];
  if (!node) return false;
  const before = polylineLength(wallPoints(wall), wall.closed);
  node.x = round3(x); node.y = round3(y);
  rescaleDoors(map, wall, before);
  return true;
}

/** Change une poignée (`which` : "i" ou "o") ; `mirror` garde la poignée opposée alignée. */
export function moveHandle(map, id, index, which, dx, dy, mirror = true) {
  const wall = curveById(map, id);
  const node = wall?.nodes[index];
  if (!node || (which !== "i" && which !== "o")) return false;
  const before = polylineLength(wallPoints(wall), wall.closed);
  node[which] = [round3(dx), round3(dy)];
  const other = which === "i" ? "o" : "i";
  if (mirror && node[other]) {
    const len = Math.hypot(...node[other]) || Math.hypot(dx, dy);
    const k = len / (Math.hypot(dx, dy) || 1);
    node[other] = [round3(-dx * k), round3(-dy * k)];
  }
  Object.assign(node, cleanNode(node));
  if (!node.i) delete node.i;
  if (!node.o) delete node.o;
  rescaleDoors(map, wall, before);
  return true;
}

/** Coin ↔ courbe : un coin reçoit des poignées tangentes à ses voisins, une courbe les perd. */
export function toggleNodeSmooth(map, id, index) {
  const wall = curveById(map, id);
  const node = wall?.nodes[index];
  if (!node) return false;
  if (node.i || node.o) {
    delete node.i; delete node.o;
    return true;
  }
  const n = wall.nodes.length;
  const prev = wall.nodes[index - 1] ?? (wall.closed ? wall.nodes[n - 1] : null);
  const next = wall.nodes[index + 1] ?? (wall.closed ? wall.nodes[0] : null);
  const a = prev ?? node, b = next ?? node;
  const tx = (b.x - a.x) / 6 || 0.3, ty = (b.y - a.y) / 6;
  Object.assign(node, cleanNode({ x: node.x, y: node.y, i: [-tx, -ty], o: [tx, ty] }));
  return true;
}

export function removeNode(map, id, index) {
  const wall = curveById(map, id);
  if (!wall) return false;
  if (wall.nodes.length <= 2) return removeWall(map, id);
  wall.nodes.splice(index, 1);
  if (wall.nodes.length < 3) wall.closed = false;
  return true;
}

function rescaleDoors(map, wall, before) {
  const after = polylineLength(wallPoints(wall), wall.closed);
  if (!before || !after) return;
  for (const d of map.doors) if (d.wall === wall.id) d.s = round3((d.s / before) * after);
}

/* -------------------------------------------- */
/*  Pièces                                      */
/* -------------------------------------------- */

/**
 * Pièce : sol dans la forme, mur sur son contour. Les murs déjà là à l'intérieur
 * disparaissent et le contour s'arrête aux pièces existantes : deux pièces qui se
 * chevauchent n'en font qu'une. Les portes existantes restent sur ce qui reste de leur mur.
 */
export function addRoom(map, nodes, terrain) {
  const shape = poly.normalizeRings([poly.pointsRing(flattenNodes(nodes, true, 0.005))]);
  if (!shape.length) return false;

  if (terrain) paintArea(map, shape, terrain);
  const inner = poly.offsetRings(shape, -0.03);
  if (inner.length) clipWalls(map, inner);

  const existing = poly.offsetRings(map.rooms, -0.03);
  const pieces = existing.length ? clipNodes(nodes, true, existing) : null;
  if (pieces === null) addWall(map, nodes, true);
  else for (const piece of pieces) addWall(map, piece, false);
  map.rooms = poly.union(map.rooms, shape);
  return true;
}

/* -------------------------------------------- */
/*  Portes                                      */
/* -------------------------------------------- */

export function addDoor(map, wallId, s, w = 1, kind = "door") {
  const wall = map.walls.find((x) => x.id === wallId);
  if (!wall) return null;
  const door = { id: nextId(map, "d"), wall: wallId, s: round3(s), w: round3(clamp(w, 0.25, 8, 1)), kind: DOOR_KINDS.includes(kind) ? kind : "door" };
  map.doors.push(door);
  return door;
}

export function updateDoor(map, id, changes) {
  const door = map.doors.find((d) => d.id === id);
  if (!door) return false;
  if (changes.w != null) door.w = round3(clamp(changes.w, 0.25, 8, door.w));
  if (changes.kind && DOOR_KINDS.includes(changes.kind)) door.kind = changes.kind;
  if (changes.s != null) door.s = round3(Math.max(0, changes.s));
  return true;
}

export function removeDoor(map, id) {
  const n = map.doors.length;
  map.doors = map.doors.filter((d) => d.id !== id);
  return map.doors.length !== n;
}

/** Extrémités d'une porte (corde entre les deux bords, même sur un mur courbe). */
export function doorEnds(map, door) {
  const wall = map.walls.find((w) => w.id === door.wall);
  if (!wall) return null;
  const a = pointOnWall(wall, door.s - door.w / 2), b = pointOnWall(wall, door.s + door.w / 2);
  return a && b ? { a: [a.x, a.y], b: [b.x, b.y] } : null;
}

/* -------------------------------------------- */
/*  Objets                                      */
/* -------------------------------------------- */

/** Pose un objet ; `s` : graine d'un objet procédural (arbre). */
export function addProp(map, type, x, y, a = 0, k = 1, s = null) {
  if (!propDef(map, type) || x < 0 || y < 0 || x > map.width || y > map.height) return null;
  const prop = { id: nextId(map, "p"), type, x: round3(x), y: round3(y), a: round3(((a % 360) + 360) % 360), k: round3(clamp(k, 0.25, 4, 1)) };
  if (Number.isInteger(s)) prop.s = s >>> 0;
  map.props.push(prop);
  return prop;
}

export function updateProp(map, id, changes) {
  const p = map.props.find((q) => q.id === id);
  if (!p) return false;
  if (changes.x != null) p.x = round3(changes.x);
  if (changes.y != null) p.y = round3(changes.y);
  if (changes.a != null) p.a = round3(((changes.a % 360) + 360) % 360);
  if (changes.k != null) p.k = round3(clamp(changes.k, 0.25, 4, p.k));
  return true;
}

export function removeProp(map, id) {
  const n = map.props.length;
  map.props = map.props.filter((p) => p.id !== id);
  return map.props.length !== n;
}

/** Objet sous un point (le plus haut d'abord), en tenant compte de l'angle et de l'échelle. */
export function propAt(map, x, y) {
  for (let i = map.props.length - 1; i >= 0; i--) {
    const p = map.props[i];
    const def = propDef(map, p.type);
    if (!def) continue;
    const r = (-p.a * Math.PI) / 180;
    const dx = x - p.x, dy = y - p.y;
    const lx = (dx * Math.cos(r) - dy * Math.sin(r)) / p.k, ly = (dx * Math.sin(r) + dy * Math.cos(r)) / p.k;
    if (Math.abs(lx) <= def.w / 2 && Math.abs(ly) <= def.h / 2) return p;
  }
  return null;
}

/* -------------------------------------------- */
/*  Carte entière                               */
/* -------------------------------------------- */

/** Change la taille de la carte : ce qui dépasse est rogné. */
export function resizeMap(map, width, height) {
  const next = createMap({ width, height });
  if (next.width === map.width && next.height === map.height) return false;
  map.width = next.width;
  map.height = next.height;
  const bounds = poly.rectRings(0, 0, map.width, map.height);
  for (const id of Object.keys(map.terrains)) {
    const rest = poly.intersection(map.terrains[id], bounds);
    if (rest.length) map.terrains[id] = rest;
    else delete map.terrains[id];
  }
  map.rooms = poly.intersection(map.rooms, bounds);
  clipWalls(map, poly.offsetRings(bounds, 0.001), { keepInside: true });
  map.props = map.props.filter((p) => p.x <= map.width && p.y <= map.height);
  return true;
}

/* -------------------------------------------- */
/*  Retouches fines                             */
/* -------------------------------------------- */

const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Points de contrôle du segment k d'un mur. */
function segmentControls(wall, k) {
  const a = wall.nodes[k], b = wall.nodes[(k + 1) % wall.nodes.length];
  return [
    [a.x, a.y],
    [a.x + (a.o?.[0] ?? 0), a.y + (a.o?.[1] ?? 0)],
    [b.x + (b.i?.[0] ?? 0), b.y + (b.i?.[1] ?? 0)],
    [b.x, b.y]
  ];
}

function bezierPoint([p0, p1, p2, p3], t) {
  const u = 1 - t;
  const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return [w[0] * p0[0] + w[1] * p1[0] + w[2] * p2[0] + w[3] * p3[0], w[0] * p0[1] + w[1] * p1[1] + w[2] * p2[1] + w[3] * p3[1]];
}

/**
 * Ajoute un nœud sur un mur au plus près d'un point, sans changer la forme
 * (la courbe est coupée en deux par l'algorithme de De Casteljau).
 */
export function insertNode(map, id, x, y) {
  const wall = curveById(map, id);
  if (!wall) return -1;
  const segs = wall.closed ? wall.nodes.length : wall.nodes.length - 1;
  let best = { d: Infinity, k: 0, t: 0.5 };
  for (let k = 0; k < segs; k++) {
    const ctrl = segmentControls(wall, k);
    for (let s = 1; s < 64; s++) {
      const t = s / 64, [px, py] = bezierPoint(ctrl, t);
      const d = Math.hypot(px - x, py - y);
      if (d < best.d) best = { d, k, t };
    }
  }
  const { k, t } = best;
  const before = polylineLength(wallPoints(wall), wall.closed);
  const a = wall.nodes[k], bIndex = (k + 1) % wall.nodes.length, b = wall.nodes[bIndex];
  const [p0, p1, p2, p3] = segmentControls(wall, k);
  let node;
  if (!a.o && !b.i) {
    const [nx, ny] = lerp(p0, p3, t);
    node = cleanNode({ x: nx, y: ny });
  } else {
    const q0 = lerp(p0, p1, t), q1 = lerp(p1, p2, t), q2 = lerp(p2, p3, t);
    const r0 = lerp(q0, q1, t), r1 = lerp(q1, q2, t), s = lerp(r0, r1, t);
    node = cleanNode({ x: s[0], y: s[1], i: [r0[0] - s[0], r0[1] - s[1]], o: [r1[0] - s[0], r1[1] - s[1]] });
    Object.assign(a, cleanNode({ ...a, o: [q0[0] - p0[0], q0[1] - p0[1]] }));
    Object.assign(b, cleanNode({ ...b, i: [q2[0] - p3[0], q2[1] - p3[1]] }));
  }
  wall.nodes.splice(k + 1, 0, node);
  rescaleDoors(map, wall, before);
  return k + 1;
}

/** Ouvre ou ferme un mur. */
export function setWallClosed(map, id, closed) {
  const wall = curveById(map, id);
  if (!wall || wall.closed === !!closed || (closed && wall.nodes.length < 3)) return false;
  wall.closed = !!closed;
  return true;
}

/** Aspect d'un mur : style, toit, dégâts, cheminée. Une valeur vide retire le champ. */
export function updateWall(map, id, changes) {
  const wall = map.walls.find((w) => w.id === id);
  if (!wall) return false;
  let changed = false;
  for (const [k, v] of Object.entries(changes)) {
    if (!["style", "roof", "hurt", "smoke"].includes(k) || (wall[k] || 0) === (v || 0)) continue;
    if (v) wall[k] = v; else delete wall[k];
    changed = true;
  }
  return changed;
}

/** Fait glisser une porte le long de son mur jusqu'au plus près d'un point. */
export function slideDoor(map, id, x, y) {
  const door = map.doors.find((d) => d.id === id);
  const wall = door && map.walls.find((w) => w.id === door.wall);
  if (!wall) return false;
  const pts = wallPoints(wall);
  const hit = project(pts, wall.closed, x, y);
  const len = polylineLength(pts, wall.closed);
  const s = wall.closed ? hit.s : Math.min(Math.max(hit.s, door.w / 2), Math.max(door.w / 2, len - door.w / 2));
  if (Math.abs(s - door.s) < 1e-4) return false;
  door.s = round3(s);
  return true;
}

export function duplicateWall(map, id, dx = 1, dy = 1) {
  const wall = curveById(map, id);
  if (!wall) return null;
  const isPath = map.paths?.includes(wall);
  const copy = { ...structuredClone(wall), id: nextId(map, isPath ? "c" : "w"), nodes: wall.nodes.map((n) => cleanNode({ ...n, x: n.x + dx, y: n.y + dy })) };
  (isPath ? map.paths : map.walls).push(copy);
  for (const d of map.doors.filter((q) => q.wall === id)) map.doors.push({ ...d, id: nextId(map, "d"), wall: copy.id });
  return copy;
}

export function duplicateProp(map, id, dx = 0.5, dy = 0.5) {
  const p = map.props.find((q) => q.id === id);
  // Une copie d'arbre reçoit une autre graine : deux arbres côte à côte ne sont pas jumeaux.
  const seed = Number.isInteger(p?.s) ? (Math.imul(p.s, 2654435761) + map.seq) >>> 0 : null;
  return p ? addProp(map, p.type, p.x + dx, p.y + dy, p.a, p.k, seed) : null;
}

/* -------------------------------------------- */
/*  Remplissage d'une pièce                     */
/* -------------------------------------------- */

/**
 * Demi-épaisseur des murs pour le remplissage, en cases. Un trou plus petit que deux fois
 * cette valeur entre deux murs (une cloison qui n'arrive pas tout à fait) compte comme fermé.
 */
export const FILL_WALL_RADIUS = 0.08;

/** Zone occupée par les murs (portes fermées comprises), épaissie de `radius`. */
export function wallBarrier(map, radius = FILL_WALL_RADIUS) {
  // Tous les traits d'un coup : une union par mur coûterait le carré du nombre de murs.
  const strokes = [];
  for (const wall of map.walls) {
    const pts = wallPoints(wall);
    if (pts.length < 2) continue;
    strokes.push(...poly.strokeRings(wall.closed ? [...pts, pts[0]] : pts, radius));
  }
  return strokes.length ? poly.union([], strokes) : [];
}

/**
 * Zone fermée par les murs (et les bords de la carte) qui contient le point (x, y),
 * élargie jusque sous les murs. Vide si le point est sur un mur ou hors de la carte.
 */
export function enclosedArea(map, x, y, radius = FILL_WALL_RADIUS, barrier = null) {
  if (x < 0 || y < 0 || x > map.width || y > map.height) return [];
  const bounds = poly.rectRings(0, 0, map.width, map.height);
  const free = poly.difference(bounds, barrier ?? wallBarrier(map, radius));
  if (!poly.pointInRings(free, x, y)) return [];

  // Contours extérieurs : même sens que la carte entière. Le plus petit qui contient le point borde la pièce.
  const sign = Math.sign(poly.ringArea(bounds[0]));
  const outers = free.filter((r) => Math.sign(poly.ringArea(r)) === sign);
  const containing = outers
    .filter((r) => poly.pointInRings([r], x, y))
    .sort((a, b) => Math.abs(poly.ringArea(a)) - Math.abs(poly.ringArea(b)));
  const outer = containing[0];
  if (!outer) return [];

  // Ce qui est libre dans ce contour, moins les îlots (pièces fermées à l'intérieur, comme une tour dans une cour).
  const islands = outers.filter((r) => r !== outer && poly.pointInRings([outer], r[0], r[1]));
  let region = poly.intersection(free, [outer]);
  if (islands.length) region = poly.difference(region, islands);
  if (!poly.pointInRings(region, x, y)) return [];

  // Le sol passe sous les murs, pour ne laisser aucun liseré.
  return poly.intersection(poly.offsetRings(region, radius * 1.5), bounds);
}

/** Pose un sol dans la pièce sous le point (seau de peinture). */
export function fillAt(map, x, y, terrain, barrier = null) {
  const area = enclosedArea(map, x, y, FILL_WALL_RADIUS, barrier);
  return area.length ? paintArea(map, area, terrain) : false;
}

/** Point de mur le plus proche (pour accrocher une cloison à un mur), à moins de `maxDist`. */
export function nearestWallPoint(map, x, y, maxDist) {
  const hit = nearestWall(map, x, y, maxDist);
  return hit ? [round3(hit.x), round3(hit.y)] : null;
}
