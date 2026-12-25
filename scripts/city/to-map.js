/**
 * Une ville générée par le modèle porté de TownGeneratorOS (watabou, GPL-3.0) devient une carte
 * Cadastre : rues et routes en chemins, maisons en pièces (sol, mur fermé, porte côté rue),
 * muraille et citadelle avec leurs portes et leurs tours, toits, objets de rue, parcs, champs des fermes, biome autour.
 * Copyright (C) quill-and-seal, GPL-3.0.
 */
import * as M from "../model.js";
import * as poly from "../poly.js";
import { applyBiome, pruneBiome, BIOME_BY_ID } from "../biomes.js";
import { TREE_PREFIX } from "../trees.js";
import { MAX_CELLS } from "../constants.js";
import { Model, MAIN_STREET } from "./model.js";
import * as G from "./geom.js";
import { dressTown } from "../town-dress.js";

/** Cases par unité du modèle : une maison du modèle fait 3 à 9 unités de côté. */
export const CITY_SCALE = 1.5;

/** Sol des bâtiments selon le quartier. */
const STONE_WARDS = new Set(["cathedral", "castle", "administration", "patriciate", "military"]);

/**
 * Remplace le contenu de la carte (déjà vidée) par une ville.
 * @param {object} map
 * @param {number} seed
 * @param {{patches?:number, walls?:boolean, palisade?:boolean, citadel?:boolean, plaza?:boolean, biome?:string|null, material?:string, grow?:boolean, roofs?:boolean, attacked?:boolean, ruin?:boolean}} o
 * @returns {{houses:number, specials:string[], gates:number, width:number, height:number}}
 */
export function cityToMap(map, seed, o = {}) {
  const model = new Model(o.patches ?? 15, seed, { walls: o.walls, citadel: o.citadel, plaza: o.plaza });
  const rng = model.rng, S = CITY_SCALE;
  if (o.grow !== false) {
    const side = Math.min(MAX_CELLS, Math.ceil(2 * (model.cityRadius * S + 24)));
    M.resizeMap(map, Math.max(map.width, side), Math.max(map.height, side));
  }
  const W = map.width, H = map.height, cx = W / 2, cy = H / 2;
  // Le biome avant tout le reste : son herbe ne recouvre pas les sols de la ville.
  const biome = o.biome === null || o.biome === "" ? null : BIOME_BY_ID.has(o.biome) ? o.biome : "plains";
  const biomePlants = biome ? applyBiome(map, biome, () => rng.float(), { density: o.density ?? 1 }) >= 0 : false;
  const to = (p) => [cx + p.x * S, cy + p.y * S];
  const ring = (shape) => poly.pointsRing(shape.map(to));
  const inMap = (shape, m = 0.5) => shape.every((p) => { const [x, y] = to(p); return x > m && y > m && x < W - m && y < H - m; });

  // Sols : la ville en terre battue (pavée dans une muraille), parcs en herbe, champs des fermes.
  const ground = { dirt: [], cobble: [], grass: [], wheat: [] };
  for (const p of model.patches) {
    const k = p.ward?.kind;
    if (k === "park") ground.grass.push(ring(p.shape));
    else if (k === "farm") ground[rng.bool(0.6) && !o.ruin ? "wheat" : "grass"].push(ring(G.shrinkEq(p.shape, 1.5)));
    else if (p.withinCity) ground[model.wall && p.withinWalls ? "cobble" : "dirt"].push(ring(p.shape));
  }
  for (const [soil, rings] of Object.entries(ground)) if (rings.length) M.paintArea(map, poly.union([], rings), soil);

  // Rues (dans la ville) et routes (dehors).
  const cityZone = poly.union([], model.patches.filter((p) => p.withinCity).map((p) => ring(p.shape)));
  const cityGrow = poly.offsetRings(cityZone, 1);
  const lines = [], homes = [], doors = [];
  let place = null;
  for (const a of model.arteries) {
    const pts = a.map(to), mid = pts[Math.floor(pts.length / 2)];
    const inCity = poly.pointInRings(cityGrow, mid[0], mid[1]);
    M.addPath(map, pts.map(([x, y]) => ({ x, y })), { width: MAIN_STREET * S, terrain: inCity && model.wall ? "cobble" : "dirt" });
    lines.push({ pts, width: MAIN_STREET * S });
  }

  // Bâtiments : une pièce chacun, un peu en retrait de ses voisins (pas de murs en double).
  const floors = { wood: [], stone: [] }, specials = new Set();
  let houses = 0;
  for (const p of model.patches) {
    const ward = p.ward;
    if (!ward || ward.kind === "park") continue;
    if (ward.kind === "market") { place = market(map, ward, to, rng) ?? place; specials.add("market"); continue; }
    for (const b of ward.geometry) {
      if (b.length < 3 || Math.abs(G.square(b)) < 1.5 || !inMap(b)) continue;
      const shape = G.shrinkEq(b, 0.12);
      if (!shape || shape.length < 3 || Math.abs(G.square(shape)) < 1) continue;
      const pts = shape.map(to);
      const material = STONE_WARDS.has(ward.kind) ? "stone" : o.material === "stone" ? "stone" : o.material === "wood" ? "wood" : rng.bool(0.65) ? "wood" : "stone";
      floors[material].push(poly.pointsRing(pts));
      const wall = M.addWall(map, pts.map(([x, y]) => ({ x, y })), true);
      if (!wall) continue;
      const front = door(map, wall, pts, p.shape.map(to), ward.kind === "cathedral" || ward.kind === "castle" ? 2 : 1);
      if (o.roofs !== false) Object.assign(wall, cityRoof(ward.kind, material, rng));
      homes.push({ pts, face: front?.face ?? 0, door: front?.at ?? null, role: ward.kind === "cathedral" ? "temple" : ward.kind === "castle" ? "keep" : "house", wall });
      if (STONE_WARDS.has(ward.kind)) specials.add(ward.kind);
      else houses++;
    }
  }
  for (const [floor, rings] of Object.entries(floors)) if (rings.length) {
    const u = poly.union([], rings);
    M.paintArea(map, u, floor);
    map.rooms = poly.union(map.rooms, u);
  }

  // Parcs : des arbres dans chaque bosquet.
  for (const p of model.patches) if (p.ward?.kind === "park") for (const g of p.ward.geometry) {
    const r = [ring(g)], b = poly.ringsBounds(r);
    if (!b) continue;
    for (let t = 0, n = Math.round(Math.abs(G.square(g)) * S * S / 18); t < n * 4 && n > 0; t++) {
      const x = b.x0 + rng.float() * (b.x1 - b.x0), y = b.y0 + rng.float() * (b.y1 - b.y0);
      if (!poly.pointInRings(r, x, y)) continue;
      const k = ["oak", "birch", "beech", "bush"][Math.floor(rng.float() * 4)];
      M.addProp(map, `${TREE_PREFIX}${k}`, x, y, Math.round(rng.float() * 360), k === "bush" ? 0.8 : 0.45 + rng.float() * 0.25, Math.floor(rng.float() * 2 ** 20));
      if (--n <= 0) break;
    }
  }

  // Muraille, citadelle : murs fermés, portes, tours, bande de pierre.
  let gates = 0;
  if (model.wall) gates += curtain(map, model.wall, to, o.palisade ? "palisade" : "wall", 1.6, doors);
  if (model.citadel) { gates += curtain(map, model.citadel.ward.wall, to, "wall", 2.2, doors); specials.add("castle"); }

  // Marché, objets de rue, lanternes, et l'attaque s'il y en a une.
  dressTown(map, () => rng.float(), {
    houses: homes, lines, gates: doors, urban: !!model.wall, attacked: !!o.attacked, ruin: !!o.ruin, biome: o.biome, place, stalls: place ? Math.round(5 + rng.float() * 5) : 0,
    inside: (x, y) => poly.pointInRings(cityZone, x, y)
  });

  // Biome : semé d'abord sur toute la carte, puis retiré de la ville, des champs, des rues et des maisons.
  if (biomePlants) {
    const clear = poly.union(cityZone, [...ground.wheat, ...ground.grass]);
    map.props = map.props.filter((q) => !q.b || !poly.pointInRings(clear, q.x, q.y));
    pruneBiome(map);
  }
  return { houses, specials: [...specials], gates, width: W, height: H, centre: place ? [place.x, place.y] : [cx, cy] };
}

/** Couverture selon le quartier : ardoise pour les grands édifices, tuiles et bardeaux pour les maisons. */
function cityRoof(kind, material, rng) {
  const q = rng.float(), roof = STONE_WARDS.has(kind) ? (q < 0.75 ? "slate" : "tile") : kind === "slum" || kind === "farm" ? (q < 0.55 ? "thatch" : "shingle") : material === "wood" ? (q < 0.62 ? "tile" : "shingle") : q < 0.7 ? "tile" : "slate";
  return { roof, ...(rng.bool(0.08) ? { smoke: 1 } : {}) };
}

/**
 * Porte : sur le côté le plus proche du bord du quartier (donc d'une rue), assez long.
 * @returns {{face:number, at:number[]}|null}  façade (indice du côté) et milieu de la porte
 */
function door(map, wall, pts, patch, w) {
  let best = -1, bestD = Infinity, s = 0, bestS = 0;
  for (let k = 0; k < pts.length; k++) {
    const a = pts[k], b = pts[(k + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L >= w + 0.6) {
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      let d = Infinity;
      for (let j = 0; j < patch.length; j++) {
        const p = patch[j], q = patch[(j + 1) % patch.length], dx = q[0] - p[0], dy = q[1] - p[1], l2 = dx * dx + dy * dy;
        const t = l2 ? Math.max(0, Math.min(1, ((mx - p[0]) * dx + (my - p[1]) * dy) / l2)) : 0;
        d = Math.min(d, Math.hypot(mx - p[0] - dx * t, my - p[1] - dy * t));
      }
      if (d < bestD) { bestD = d; best = k; bestS = s + L / 2; }
    }
    s += L;
  }
  if (best < 0) return null;
  M.addDoor(map, wall.id, bestS, w);
  const a = pts[best], b = pts[(best + 1) % pts.length];
  return { face: best, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
}

/** Muraille : mur fermé, une porte à chaque porte du modèle, tours rondes, bande de pierre dessous. */
function curtain(map, cw, to, kind, towerR = 1.6, doors = []) {
  const W = map.width, H = map.height;
  const pts = cw.shape.map((p) => { const [x, y] = to(p); return [Math.min(W - 0.6, Math.max(0.6, x)), Math.min(H - 0.6, Math.max(0.6, y))]; });
  const wall = M.addWall(map, pts.map(([x, y]) => ({ x, y })), true);
  if (!wall) return 0;
  wall.style = kind === "wall" ? "rampart" : "palisade";
  const cum = [0];
  for (let k = 0; k < pts.length; k++) { const a = pts[k], b = pts[(k + 1) % pts.length]; cum.push(cum[k] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const gw = MAIN_STREET * 1.5 + 0.8;
  for (const g of cw.gates) {
    const i = cw.shape.indexOf(g);
    if (i < 0) continue;
    M.addDoor(map, wall.id, cum[i], gw);
    doors.push(pts[i]);
  }
  if (kind === "wall") {
    for (const t of cw.towers ?? []) {
      const [x, y] = to(t), ring = [];
      for (let k = 0; k < 14; k++) ring.push([x + Math.cos((k / 14) * Math.PI * 2) * towerR, y + Math.sin((k / 14) * Math.PI * 2) * towerR]);
      if (ring.some(([a, b]) => a < 0.3 || b < 0.3 || a > W - 0.3 || b > H - 0.3)) continue;
      M.paintArea(map, [poly.pointsRing(ring)], "stone");
      M.addWall(map, ring.map(([a, b]) => ({ x: a, y: b })), true).style = "tower";
    }
  }
  return cw.gates.length;
}

/** Place du marché : une statue (pilier) ou une fontaine ; rend sa place pour les étals (town-dress.js). */
function market(map, ward, to, rng) {
  const obj = ward.geometry[0];
  if (!obj) return;
  const c = G.center(obj), [x, y] = to(c);
  if (ward.statue) M.addProp(map, "istatue", x, y, 0, 1.2, 7);
  else {
    const ring = [];
    for (let k = 0; k < 14; k++) ring.push([x + Math.cos((k / 14) * Math.PI * 2) * 1.6, y + Math.sin((k / 14) * Math.PI * 2) * 1.6]);
    M.paintArea(map, [poly.pointsRing(ring)], "stone");
    M.addWall(map, ring.map(([a, b]) => ({ x: a, y: b })), true).style = "fountain";
  }
  const shape = ward.patch.shape.map(to), R = Math.min(...shape.map((q) => Math.hypot(q[0] - x, q[1] - y)));
  return { x, y, r: Math.max(4, R * 0.95), hub: ward.statue ? 1 : 2.2 };
}
