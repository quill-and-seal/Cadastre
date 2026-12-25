/**
 * Relief de la carte : pour chaque point, sa hauteur (cases, 0 = le sol courant, négatif = creux) et
 * sa matière. C'est la carte de profondeur sur laquelle tous les liquides coulent (liquid.js) :
 * tranchées, cratères, lits des rivières et des lacs, talus, falaises, murs et objets qui barrent.
 *
 * Tout est tiré des éléments de la carte, sans rien à dessiner en plus. Pur : ni Foundry ni DOM.
 */
import * as poly from "./poly.js";
import { TERRAINS, BIOME_SOILS, PROP_BY_ID, mulberry32 } from "./catalog.js";
import { flattenNodes } from "./curves.js";
import { waterRings, wallPieces } from "./render.js";
import { propRings } from "./wind.js";
import { propHeight, WALL_HEIGHT } from "./height-export.js";
import { TREE_BY_TYPE } from "./trees.js";
import { propDef } from "./model.js";
import { trenchRings } from "./trench.js";
import { cliffGeometry } from "./cliff.js";

/** Matières du sol. */
export const MAT = { STONE: 0, WOOD: 1, EARTH: 2, SAND: 3, MUD: 4, SNOW: 5, GRASS: 6, GRAVEL: 7, WATER: 8 };

/** Matière de chaque sol du catalogue (les textures de la bibliothèque comptent comme de la pierre). */
export const SOIL_MAT = {
  stone: MAT.STONE, cobble: MAT.STONE, rock: MAT.STONE, cliff: MAT.STONE, redcliff: MAT.STONE, clifftop: MAT.STONE, redclifftop: MAT.STONE,
  wood: MAT.WOOD, dirt: MAT.EARTH, litter: MAT.EARTH, needles: MAT.EARTH, jungle: MAT.EARTH, heath: MAT.EARTH,
  sand: MAT.SAND, desert: MAT.SAND, churnsand: MAT.SAND, sandstone: MAT.STONE, mud: MAT.MUD, churn: MAT.MUD, snow: MAT.SNOW, churnsnow: MAT.SNOW,
  grass: MAT.GRASS, savanna: MAT.GRASS, wheat: MAT.GRASS, scree: MAT.GRAVEL, gravel: MAT.GRAVEL, water: MAT.WATER
};

/** Bosses et creux naturels de chaque matière (cases) : ce qui rend une flaque irrégulière. */
const ROUGH = [0.008, 0.006, 0.03, 0.035, 0.05, 0.035, 0.035, 0.05, 0];

/** Finesse : échantillons par case, au plus ; une grande carte en a moins. */
export const RELIEF_RES = 12;
const MAX_CELLS = 1500 * 1500;

export const TRENCH_DEPTH = 1.2;
/** Hauteurs codées dans l'image : de -4 à 4 cases, sur 16 bits. */
const SPAN = 8, LOW = -4;

/** À partir de cette hauteur au-dessus du sol voisin, un liquide ne passe pas (mur, objet). */
export const BARRIER = 0.6;

export function emptyRelief(width, height, mat = MAT.STONE) {
  const R = Math.min(RELIEF_RES, Math.sqrt(MAX_CELLS / (width * height)));
  const W = Math.max(1, Math.ceil(width * R)), H = Math.max(1, Math.ceil(height * R));
  return { W, H, R, width, height, h: new Float32Array(W * H), m: new Uint8Array(W * H).fill(mat) };
}

/** Appelle fn(indice) pour chaque échantillon dont le centre est dans les anneaux (règle non nulle). */
export function fillRings(rl, rings, fn) {
  const { W, H, R } = rl, rows = new Map();
  for (const r of rings ?? []) {
    const n = r.length;
    for (let k = 0; k < n; k += 2) {
      let ax = r[k] * R, ay = r[k + 1] * R, bx = r[(k + 2) % n] * R, by = r[(k + 3) % n] * R, dir = 1;
      if (ay === by) continue;
      if (ay > by) { [ax, ay, bx, by] = [bx, by, ax, ay]; dir = -1; }
      const slope = (bx - ax) / (by - ay);
      for (let y = Math.max(0, Math.ceil(ay - 0.5)); y < H && y + 0.5 < by; y++) {
        let row = rows.get(y);
        if (!row) rows.set(y, (row = []));
        row.push([ax + (y + 0.5 - ay) * slope, dir]);
      }
    }
  }
  for (const [y, row] of rows) {
    row.sort((a, b) => a[0] - b[0]);
    let w = 0;
    for (let k = 0; k + 1 < row.length; k++) {
      w += row[k][1];
      if (!w) continue;
      const x1 = Math.min(W, Math.ceil(row[k + 1][0] - 0.5));
      for (let x = Math.max(0, Math.ceil(row[k][0] - 0.5)); x < x1; x++) fn(y * W + x);
    }
  }
}

/** Distance (cases) de chaque échantillon au plus proche échantillon où mask vaut `to`. */
function distance(rl, mask, to) {
  const { W, H, R } = rl, d = new Float32Array(W * H), D = Math.SQRT2;
  for (let i = 0; i < d.length; i++) d[i] = mask[i] === to ? 0 : 1e6;
  const pull = (i, j, c) => { const v = d[j] + c; if (v < d[i]) d[i] = v; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (x) pull(i, i - 1, 1);
    if (y) { pull(i, i - W, 1); if (x) pull(i, i - W - 1, D); if (x < W - 1) pull(i, i - W + 1, D); }
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x;
    if (x < W - 1) pull(i, i + 1, 1);
    if (y < H - 1) { pull(i, i + W, 1); if (x) pull(i, i + W - 1, D); if (x < W - 1) pull(i, i + W + 1, D); }
  }
  for (let i = 0; i < d.length; i++) d[i] /= R;
  return d;
}

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Bruit de valeurs, -1..1, `cell` cases entre deux nœuds. De biais : ses creux ne suivent pas la grille. */
function noiseField(rl, cell, seed) {
  const c = Math.cos(0.6), s = Math.sin(0.6), off = (rl.height * s) / cell;
  const nw = Math.ceil((rl.width * c + rl.height * s) / cell) + 3, rand = mulberry32(seed), nh = Math.ceil((rl.width * s + rl.height * c) / cell) + 3;
  const g = Float32Array.from({ length: nw * nh }, () => rand() * 2 - 1);
  return (i) => {
    const X = (i % rl.W) / rl.R / cell, Y = Math.floor(i / rl.W) / rl.R / cell, x = X * c - Y * s + off, y = X * s + Y * c, a = Math.floor(x), b = Math.floor(y);
    let u = x - a, v = y - b;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const o = b * nw + a;
    return (g[o] * (1 - u) + g[o + 1] * u) * (1 - v) + (g[o + nw] * (1 - u) + g[o + nw + 1] * u) * v;
  };
}

/** Ajoute les petites bosses du sol à toute la carte (la surface de l'eau reste plane). */
export function roughen(rl, seed = 9) {
  const big = noiseField(rl, 1.3, seed), fine = noiseField(rl, 0.32, seed + 1);
  for (let i = 0; i < rl.h.length; i++) {
    const k = ROUGH[rl.m[i]];
    if (k) rl.h[i] += k * (big(i) * 0.7 + fine(i) * 0.45);
  }
  return rl;
}

/**
 * Relief d'une carte.
 * @param {object} map
 * @returns {{W:number, H:number, R:number, width:number, height:number, h:Float32Array, m:Uint8Array}}
 */
export function buildRelief(map) {
  const base = map.biome && BIOME_SOILS[map.biome.id];
  const rl = emptyRelief(map.width, map.height, SOIL_MAT[base] ?? MAT.STONE), { W, H, R, h, m } = rl, N = W * H;

  // Matières, dans l'ordre où les sols sont peints.
  const known = new Set(TERRAINS.map((t) => t.id));
  for (const id of [...TERRAINS.map((t) => t.id), ...Object.keys(map.terrains ?? {}).filter((k) => !known.has(k))]) {
    const v = SOIL_MAT[id] ?? MAT.STONE;
    fillRings(rl, map.terrains?.[id], (i) => { m[i] = v; });
  }
  const water = waterRings(map);
  if (water.length) {
    fillRings(rl, water, (i) => { m[i] = MAT.WATER; });
    const wet = Uint8Array.from(m, (v) => (v === MAT.WATER ? 1 : 0)), inside = distance(rl, wet, 0), out = distance(rl, wet, 1);
    // Lit qui se creuse loin du bord ; la berge descend vers l'eau.
    for (let i = 0; i < N; i++) h[i] -= wet[i] ? Math.min(1.4, 0.18 + inside[i] * 0.45) : 0.12 * (1 - smooth(0, 1.2, out[i]));
  }

  // Falaises : la paroi monte du pied au bord du plateau, le plateau redescend au loin.
  for (const c of map.cliffs ?? []) {
    const g = cliffGeometry(c), rise = Math.min(3.2, (c.width ?? 3) * 0.8), top = (c.width ?? 3), reach = top + 5;
    for (let k = 0; k < g.foot.length; k++) {
      const a = g.foot[k], b = g.foot[(k + 1) % g.foot.length];
      if (!c.closed && k === g.foot.length - 1) break;
      const na = g.n[k], nb = g.n[(k + 1) % g.n.length], span = Math.hypot(b[0] - a[0], b[1] - a[1]) + reach * Math.hypot(nb[0] - na[0], nb[1] - na[1]), S = Math.max(1, Math.ceil(span * R * 1.5));
      for (let s = 0; s < S; s++) {
        const t = s / S, x0 = a[0] + (b[0] - a[0]) * t, y0 = a[1] + (b[1] - a[1]) * t, nx = na[0] + (nb[0] - na[0]) * t, ny = na[1] + (nb[1] - na[1]) * t;
        for (let d = 0; d < reach; d += 0.7 / R) {
          const x = Math.floor((x0 + nx * d) * R), y = Math.floor((y0 + ny * d) * R);
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          const v = rise * (d < top ? smooth(0, top, d) : 1 - smooth(top, reach, d));
          if (v > h[y * W + x]) h[y * W + x] = v;
        }
      }
    }
  }

  // Cratères : une cuvette et son bourrelet.
  for (const p of map.props ?? []) {
    if (p.type !== "crater") continue;
    const r = 1.05 * p.k, far = r * 1.45;
    for (let y = Math.max(0, Math.floor((p.y - far) * R)); y < Math.min(H, (p.y + far) * R); y++) for (let x = Math.max(0, Math.floor((p.x - far) * R)); x < Math.min(W, (p.x + far) * R); x++) {
      const q = Math.hypot((x + 0.5) / R - p.x, (y + 0.5) / R - p.y) / r;
      if (m[y * W + x] !== MAT.WATER) h[y * W + x] += q < 1 ? -0.45 * p.k * (1 - q * q) + 0.07 * p.k * q * q : 0.07 * p.k * (1 - smooth(1, 1.45, q));
    }
  }

  // Tranchées : parois raides, fond en boue un peu en cuvette, déblai en talus de chaque côté.
  const F = trenchRings(map);
  if (F.length) {
    const t = new Uint8Array(N);
    fillRings(rl, F, (i) => { t[i] = 1; });
    const inside = distance(rl, t, 0), out = distance(rl, t, 1), floor = SOIL_MAT[base] === MAT.SAND ? MAT.SAND : MAT.MUD;
    for (let i = 0; i < N; i++) {
      if (t[i]) { h[i] = Math.min(h[i], 0) * 0.3 - TRENCH_DEPTH * smooth(0, 0.35, inside[i]) - 0.06 * smooth(0.35, 1.2, inside[i]); m[i] = floor; }
      else if (out[i] < 1.3 && m[i] !== MAT.WATER) h[i] += 0.16 * smooth(0, 0.45, out[i]) * (1 - smooth(0.6, 1.3, out[i]));
    }
  }

  // Chemins : ornière des routes, planches des passerelles à hauteur du sol, par-dessus le creux.
  for (const q of map.paths ?? []) {
    if (q.terrain === "water" || q.trench || q.wire) continue;
    const pts = flattenNodes(q.nodes, q.closed, 0.03);
    if (pts.length < 2) continue;
    const v = q.planks ? MAT.WOOD : SOIL_MAT[q.terrain] ?? MAT.STONE;
    fillRings(rl, poly.strokeRings(q.closed ? [...pts, pts[0]] : pts, q.width / 2), (i) => {
      if (q.planks || m[i] === MAT.WATER) h[i] = 0.06; else h[i] -= 0.03;
      m[i] = v;
    });
  }
  roughen(rl);

  // Ce qui barre : objets posés (pas les arbres, ni ce qui est à plat) et murs, portes ouvertes.
  for (const p of map.props ?? []) {
    const def = propDef(map, p.type);
    if (!def || def.tree || TREE_BY_TYPE.has(p.type) || def.flat || p.type === "ladder") continue;
    const up = propHeight(def, p);
    if (!up) continue;
    fillRings(rl, propRings(map, p), (i) => { h[i] += up; });
  }
  for (const piece of wallPieces(map, "export")) raiseWall(rl, piece);
  return rl;
}

/** Un mur : une crête qu'aucun liquide ne franchit. piece : points [x, y] en cases. */
export function raiseWall(rl, piece) {
  if (piece.length > 1) fillRings(rl, poly.strokeRings(piece, Math.max(0.13, 0.75 / rl.R)), (i) => { rl.h[i] = Math.max(rl.h[i], WALL_HEIGHT); });
}

/** Indice de l'échantillon d'un point (cases), ou -1 hors de la carte. */
export function cellAt(rl, x, y) {
  const i = Math.floor(x * rl.R), j = Math.floor(y * rl.R);
  return i < 0 || j < 0 || i >= rl.W || j >= rl.H ? -1 : j * rl.W + i;
}
export const matAt = (rl, x, y) => { const i = cellAt(rl, x, y); return i < 0 ? MAT.STONE : rl.m[i]; };
export const heightAt = (rl, x, y) => { const i = cellAt(rl, x, y); return i < 0 ? 0 : rl.h[i]; };

/** Pixels de l'image du relief : rouge et vert = hauteur sur 16 bits, bleu = matière. Opaque. */
export function reliefPixels(rl) {
  const px = new Uint8ClampedArray(rl.W * rl.H * 4);
  for (let i = 0; i < rl.h.length; i++) {
    const v = Math.round(Math.max(0, Math.min(1, (rl.h[i] - LOW) / SPAN)) * 65535);
    px[i * 4] = v >> 8; px[i * 4 + 1] = v & 255; px[i * 4 + 2] = rl.m[i] * 16; px[i * 4 + 3] = 255;
  }
  return px;
}

export function reliefFromPixels(px, { W, H, width, height }) {
  const h = new Float32Array(W * H), m = new Uint8Array(W * H);
  for (let i = 0; i < h.length; i++) {
    h[i] = ((px[i * 4] * 256 + px[i * 4 + 1]) / 65535) * SPAN + LOW;
    m[i] = Math.min(MAT.WATER, Math.round(px[i * 4 + 2] / 16));
  }
  return { W, H, R: W / width, width, height, h, m };
}
