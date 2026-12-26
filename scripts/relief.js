/**
 * Relief de la carte : pour chaque point, sa hauteur (cases, 0 = le sol courant, négatif = creux) et
 * sa matière. C'est la carte de profondeur sur laquelle tous les liquides coulent (liquid.js).
 *
 * Trois échelles. Les grandes formes sont calculées : lits d'eau, falaises, cratères, tranchées.
 * Le grain du sol vient de ses motifs (joints des pavés et des dalles) et de ses images peintes
 * (pierres, feuilles, mottes). Tout ce qui est posé (planches, sacs, meubles, murs de ruine) vient
 * des dessins eux-mêmes, dont chaque forme dit sa hauteur (depth.js) ; troncs, racines et rochers,
 * de la géométrie des arbres. Pur : ni Foundry ni DOM.
 */
import * as poly from "./poly.js";
import { TERRAINS, BIOME_SOILS, PROP_BY_ID, mulberry32 } from "./catalog.js";
import { flattenNodes } from "./curves.js";
import { waterRings, wallPieces, riverbedPattern, RIVERBED, plankBridge, propArt, propSeed, breaches, drawWall } from "./render.js";
import { propRings } from "./wind.js";
import { propHeight, WALL_HEIGHT, MAX_HEIGHT, MAX_DEPTH } from "./height-export.js";
import { TREE_BY_TYPE, treeRadius } from "./trees.js";
import { skeleton, stoneOutline } from "./tree-gen.js";
import { propDef } from "./model.js";
import { isLaid, roomFrames } from "./floors.js";
import { trenchRings, renderTrenches, renderWires, churnSoil } from "./trench.js";
import { cliffGeometry, cliffCuts, cliffSVG } from "./cliff.js";
import { stampSVG, matrixOf } from "./depth-svg.js";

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

/** Matières nommées dans les dessins (data-m). */
const NAMED = { wood: MAT.WOOD, stone: MAT.STONE, metal: MAT.STONE, cloth: MAT.SAND, earth: MAT.EARTH };

/** Profondeur du grain des sols peints (cases), entre leurs points les plus sombres et les plus clairs. */
export const GRAIN = {
  dirt: 0.014,
  litter: 0.014, needles: 0.01, jungle: 0.022, heath: 0.03, scree: 0.07, desert: 0.014, snow: 0.02, savanna: 0.016, sandstone: 0.024,
  cliff: 0.09, redcliff: 0.09, clifftop: 0.05, redclifftop: 0.05, gravel: 0.035, wheat: 0.04, mud: 0.03, churn: 0.04, churnsand: 0.04, churnsnow: 0.04
};

/** Finesse : échantillons par case, au plus ; une grande carte en a moins. */
export const RELIEF_RES = 12;
const MAX_CELLS = 1500 * 1500;
/** Relief fin de l'export : jusqu'à 4 fois plus d'échantillons par case, dans cette limite. */
const MAX_FINE = 3072 * 3072;
export function fineFactor(width, height) {
  const cells = Math.min(MAX_CELLS, width * height * RELIEF_RES ** 2);
  return Math.max(1, Math.min(4, Math.floor(Math.sqrt(MAX_FINE / cells))));
}

export const TRENCH_DEPTH = 1.2;
/** Hauteurs codées dans l'image, à partir de -4 cases : 512 crans par case (avant la 0.2.33, 65535 pour 8 cases). */
const LOW = -4, STEPS = 512, OLD_STEPS = 65535 / 8;

/** À partir de cette hauteur au-dessus du sol voisin, un liquide ne passe pas (mur, objet). */
export const BARRIER = 0.6;

export function emptyRelief(width, height, mat = MAT.STONE, detail = 1) {
  const coarse = Math.min(RELIEF_RES, Math.sqrt(MAX_CELLS / (width * height))), R = coarse * detail;
  const W = Math.max(1, Math.ceil(width * coarse)) * detail, H = Math.max(1, Math.ceil(height * coarse)) * detail;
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

/** Distance exacte (cases) de chaque échantillon au plus proche échantillon où mask vaut `to` (Felzenszwalb et Huttenlocher). */
function distance(rl, mask, to) {
  const { W, H, R } = rl, d = new Float32Array(W * H), n = Math.max(W, H), f = new Float64Array(n), at = new Int32Array(n), cut = new Float64Array(n + 1);
  for (let i = 0; i < d.length; i++) d[i] = mask[i] === to ? 0 : 1e9;
  const pass = (o, step, len) => {
    for (let q = 0; q < len; q++) f[q] = d[o + q * step];
    let k = 0;
    at[0] = 0; cut[0] = -Infinity; cut[1] = Infinity;
    for (let q = 1; q < len; q++) {
      let s;
      do { const p = at[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * (q - p)); } while (s <= cut[k] && --k >= 0);
      at[++k] = q; cut[k] = s; cut[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (cut[k + 1] < q) k++; d[o + q * step] = (q - at[k]) ** 2 + f[at[k]]; }
  };
  for (let x = 0; x < W; x++) pass(x, W, H);
  for (let y = 0; y < H; y++) pass(y * W, 1, W);
  for (let i = 0; i < d.length; i++) d[i] = Math.sqrt(d[i]) / R;
  return d;
}

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Bruit de pentes, environ -1..1, `cell` cases entre deux nœuds. De biais : ses creux ne suivent pas la grille. */
function noiseField(rl, cell, seed, angle = 0.6) {
  const c = Math.cos(angle), s = Math.sin(angle), off = (rl.height * s) / cell;
  const nw = Math.ceil((rl.width * c + rl.height * s) / cell) + 3, rand = mulberry32(seed), nh = Math.ceil((rl.width * s + rl.height * c) / cell) + 3;
  const gx = new Float32Array(nw * nh), gy = new Float32Array(nw * nh);
  for (let i = 0; i < gx.length; i++) { const a = rand() * Math.PI * 2; gx[i] = Math.cos(a) * 1.5; gy[i] = Math.sin(a) * 1.5; }
  return (i) => {
    const X = (i % rl.W) / rl.R / cell, Y = Math.floor(i / rl.W) / rl.R / cell, x = X * c - Y * s + off, y = X * s + Y * c, a = Math.floor(x), b = Math.floor(y);
    const u = x - a, v = y - b, p = u * u * u * (u * (u * 6 - 15) + 10), q = v * v * v * (v * (v * 6 - 15) + 10), o = b * nw + a, w = o + nw;
    const n0 = gx[o] * u + gy[o] * v, n1 = gx[o + 1] * (u - 1) + gy[o + 1] * v, n2 = gx[w] * u + gy[w] * (v - 1), n3 = gx[w + 1] * (u - 1) + gy[w + 1] * (v - 1);
    return (n0 + (n1 - n0) * p) * (1 - q) + (n2 + (n3 - n2) * p) * q;
  };
}

/** Ajoute les petites bosses du sol à toute la carte (la surface de l'eau reste plane). */
export function roughen(rl, seed = 9) {
  const big = noiseField(rl, 1.3, seed), fine = noiseField(rl, 0.37, seed + 1, 1.1), grit = rl.R > RELIEF_RES ? noiseField(rl, 0.12, seed + 2, 0.3) : () => 0;
  for (let i = 0; i < rl.h.length; i++) {
    const k = ROUGH[rl.m[i]];
    if (k) rl.h[i] += k * (big(i) * 0.8 + fine(i) * 0.5 + grit(i) * 0.2);
  }
  return rl;
}

/* ---------- grain des sols ---------- */

/** Relief d'un motif qui se répète (w × h cases), d'après les hauteurs de son dessin. */
function bake(svg, w, h, pit = 0, R = 48) {
  const t = { W: w * R, H: h * R, R, width: w, height: h, h: new Float32Array(w * R * h * R).fill(-pit), m: new Uint8Array(w * R * h * R) };
  return stampSVG(t, svg);
}

/**
 * Grain d'un sol peint, d'après son image (carrée, n × n pixels, qui se raccorde) : ce qui est plus
 * clair que son voisinage dépasse, les joints et les ombres sont en creux. Valeurs de -1 à 1.
 */
export function grainOf(px, n, size) {
  const l = new Float32Array(n * n), r = Math.max(1, Math.round((n / size) * 0.3)), wrap = (v) => ((v % n) + n) % n;
  for (let i = 0; i < l.length; i++) l[i] = px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11;
  // Moyenne du voisinage : somme glissante, en ligne puis en colonne.
  const row = new Float32Array(n * n), far = new Float32Array(n * n);
  for (const [from, to, a, b] of [[l, row, 1, n], [row, far, n, 1]]) for (let j = 0; j < n; j++) {
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += from[j * b + wrap(k) * a];
    for (let k = 0; k < n; k++) { to[j * b + k * a] = sum / (2 * r + 1); sum += from[j * b + wrap(k + r + 1) * a] - from[j * b + wrap(k - r) * a]; }
  }
  let dev = 0;
  for (let i = 0; i < l.length; i++) { l[i] -= far[i]; dev += l[i] * l[i]; }
  dev = Math.sqrt(dev / l.length) * 2 || 1;
  // Un peu lissé : un pixel seul n'est pas un caillou.
  return { n, size, v: l.map((v, i) => { const x = i % n, y = (i - x) / n; return Math.max(-1, Math.min(1, (v * 2 + l[y * n + wrap(x + 1)] + l[y * n + wrap(x - 1)] + l[wrap(y + 1) * n + x] + l[wrap(y - 1) * n + x]) / 6 / dev)); }) };
}

/** Ajoute à chaque point le grain de son sol. soil : rang du sol de chaque point dans `ids`. */
function addGrain(rl, soil, ids, grain, frames = []) {
  const { W, H, R, h, m } = rl, bed = bake(riverbedPattern("lit"), RIVERBED, RIVERBED);
  const tiles = ids.map((id) => {
    const t = TERRAINS.find((q) => q.id === id), g = grain?.get(id);
    if (g) return { n: g.n, N: g.n, k: g.n / g.size, v: g.v, amp: (GRAIN[id] ?? 0.02) / 2 };
    if (!t?.pattern.includes("data-z")) return null;
    const b = bake(t.pattern, t.w, t.h, t.pit);
    return { n: b.W, N: b.H, k: b.R, v: b.h, amp: 1 };
  });
  const wet = { n: bed.W, N: bed.H, k: bed.R, v: bed.h, amp: 1 };
  // Dans une pièce tournée, le grain des planches et des dalles tourne avec elles (floors.js).
  const turn = frames.length ? new Uint16Array(W * H) : null, laid = ids.map(isLaid);
  frames.forEach((q, k) => fillRings(rl, [q.ring], (i) => { turn[i] = q.a ? k + 1 : 0; }));
  const axes = frames.map((q) => [Math.cos((q.a * Math.PI) / 180), Math.sin((q.a * Math.PI) / 180), q.x, q.y]);
  const at = (v, t, n) => { const q = Math.floor(v * t.k) % n; return q < 0 ? q + n : q; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, t = m[i] === MAT.WATER ? wet : tiles[soil[i]];
    if (!t) continue;
    let u = (x + 0.5) / R, v = (y + 0.5) / R;
    if (turn?.[i] && t !== wet && laid[soil[i]]) { const [c, s, ox, oy] = axes[turn[i] - 1], dx = u - ox, dy = v - oy; u = dx * c + dy * s; v = dy * c - dx * s; }
    h[i] += t.amp * t.v[at(v, t, t.N) * t.n + at(u, t, t.n)];
  }
}

/* ---------- ce qui est posé ---------- */

/** Pose fn(x, y) → hauteur sur un rectangle de la carte (cases) ; garde le plus haut. */
function raise(rl, x0, y0, x1, y1, fn, mat) {
  const { W, H, R, h, m } = rl;
  for (let y = Math.max(0, Math.floor(y0 * R)); y < Math.min(H, y1 * R); y++) for (let x = Math.max(0, Math.floor(x0 * R)); x < Math.min(W, x1 * R); x++) {
    const v = fn((x + 0.5) / R, (y + 0.5) / R), i = y * W + x;
    if (v > h[i]) { h[i] = v; m[i] = mat; }
  }
}

/** Bois rond (tronc, racine, fût couché) entre deux points, avec ses rayons et ses hauteurs. */
function limb(rl, a, b, ra, rb, za, zb, base, tall) {
  const r = Math.max(ra, rb), u = b[0] - a[0], v = b[1] - a[1], q = u * u + v * v || 1;
  raise(rl, Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r, (x, y) => {
    const t = Math.max(0, Math.min(1, ((x - a[0]) * u + (y - a[1]) * v) / q)), w = ra + (rb - ra) * t, d = Math.hypot(x - a[0] - u * t, y - a[1] - v * t) / w;
    return d >= 1 ? -Infinity : base + za + (zb - za) * t + (tall ? 0 : w * Math.sqrt(1 - d * d));
  }, MAT.WOOD);
}

/** Pied d'un arbre, souche, tronc couché ou rochers. Le feuillage est en l'air : il ne compte pas. */
function plant(rl, p, def, ground) {
  const radius = Math.round(treeRadius(def, p.k) * 100) / 100, { sp, tree } = skeleton(def.proc, p.s ?? 0, radius), c0 = cellAt(rl, p.x, p.y), base = c0 < 0 ? 0 : ground[c0];
  const a = ((p.a ?? 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), at = (q) => [p.x + q[0] * c - q[1] * s, p.y + q[0] * s + q[1] * c], w = tree.R * sp.trunkW * 0.5;
  for (const l of tree.leaves ?? []) {
    const [x, y] = at(l.p);
    if (l.stone) {
      // Même contour que le rocher peint ; ses faces montent vers un sommet décentré.
      const o = stoneOutline(l, l.L / 2, l.p[0], l.p[1]), pts = o.pts.map(at), top = at(o.top), high = l.L * 0.42;
      const ring = [pts.flat()], n = pts.length;
      fillRings(rl, ring, (i) => {
        const X = ((i % rl.W) + 0.5) / rl.R - top[0], Y = (Math.floor(i / rl.W) + 0.5) / rl.R - top[1];
        // Part du chemin du sommet au bord, dans la direction du point.
        let q = 0;
        for (let k = 0; k < n; k++) { const A = pts[k], B = pts[(k + 1) % n], ex = B[0] - A[0], ey = B[1] - A[1], ax = A[0] - top[0], ay = A[1] - top[1], area = ax * ey - ay * ex; if (area) q = Math.max(q, (X * ey - Y * ex) / area); }
        const v = base + high * (1 - 0.72 * Math.min(1, q) ** 1.6);
        if (v > rl.h[i]) { rl.h[i] = v; rl.m[i] = l.snow && q < 0.6 ? MAT.SNOW : MAT.STONE; }
      });
    } else if (l.cap) raise(rl, x - l.L, y - l.L, x + l.L, y + l.L, (u, v) => { const d = Math.hypot(u - x, v - y) / (l.L / 2); return d >= 1 ? -Infinity : base + l.p[2] + (l.L / 2) * Math.sqrt(1 - d * d); }, MAT.WOOD);
  }
  if (w < 0.03 || tree.leaves?.some((l) => l.stone || l.cap)) return;
  // Racines nues et lianes : posées au sol ; feuilles et tapis : trop bas pour compter.
  if (sp.form === "roots" || sp.form === "liana") { for (const g of tree.segs) if (g.w > 0.25) limb(rl, at(g.a), at(g.b), w * g.w, w * g.w2, 0, 0, base); return; }
  if (sp.form === "cover" || sp.form === "fall") return;
  if (sp.form === "log") { for (const g of tree.segs) limb(rl, at(g.a), at(g.b), w * g.w, w * g.w2, w * g.w * 0.6, w * g.w2 * 0.6, base); return; }
  if (sp.form === "stump") {
    for (const g of tree.segs) limb(rl, at(g.a), at(g.b), w * g.w, w * g.w2, 0, 0, base);
    limb(rl, [p.x, p.y], [p.x, p.y], tree.stumpR, tree.stumpR, sp.broken ? 0.9 : 0.35, 0, base, true);
    return;
  }
  // Arbre debout : racines qui affleurent, puis le fût, qui barre.
  if (!def.canopy) { raise(rl, p.x - w, p.y - w, p.x + w, p.y + w, (x, y) => (Math.hypot(x - p.x, y - p.y) < w ? base + 0.25 : -Infinity), MAT.WOOD); return; }
  for (const g of tree.segs) if (g.root) limb(rl, at(g.a), at(g.b), w * g.w, w * g.w2, -0.03, -w * g.w2 * 0.6, base);
  limb(rl, [p.x, p.y], [p.x, p.y], w, w, WALL_HEIGHT, 0, base, true);
}

/** Objet de la bibliothèque : sa silhouette, bombée au bord, avec le grain de son image. mask : { n, a, l }. */
function pasted(rl, p, def, base, mask) {
  const up = propHeight(def, p), a = ((p.a ?? 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), w = def.w * p.k, h = def.h * p.k, reach = Math.hypot(w, h) / 2, edge = Math.min(w, h) * 0.18;
  if (!up) return;
  raise(rl, p.x - reach, p.y - reach, p.x + reach, p.y + reach, (x, y) => {
    const u = ((x - p.x) * c + (y - p.y) * s) / w + 0.5, v = (-(x - p.x) * s + (y - p.y) * c) / h + 0.5;
    if (u < 0 || v < 0 || u >= 1 || v >= 1) return -Infinity;
    const i = Math.floor(v * mask.n) * mask.n + Math.floor(u * mask.n);
    if (!(mask.d[i] > 0)) return -Infinity;
    return base + up * (0.55 + 0.45 * smooth(0, edge, mask.d[i] * Math.min(w, h))) * (0.9 + 0.2 * mask.l[i]);
  }, MAT.WOOD);
}

/** Silhouette d'une image d'objet (n × n pixels) : distance au bord (part du côté) et clarté (0..1). */
export function maskOf(px, n) {
  const solid = new Uint8Array(n * n), l = new Float32Array(n * n);
  for (let i = 0; i < solid.length; i++) { const x = i % n, y = (i - x) / n; solid[i] = px[i * 4 + 3] > 110 && x && y && x < n - 1 && y < n - 1 ? 1 : 0; l[i] = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) / 255; }
  return { n, d: distance({ W: n, H: n, R: n }, solid, 0), l };
}

/* ---------- la carte ---------- */

/**
 * Relief d'une carte.
 * @param {object} map
 * @param {{detail?:number, grain?:Map<string, object>, masks?:Map<string, object>, shade?:boolean}} [o]
 *   detail : finesse, en multiple de RELIEF_RES (fineFactor) ; grain : images des sols peints
 *   (grainOf), par sol ; masks : silhouettes des objets de la bibliothèque (maskOf), par type ;
 *   shade : pour les ombres au soleil, sans le grain du sol ni les arbres (ils portent la leur)
 * @returns {{W:number, H:number, R:number, width:number, height:number, h:Float32Array, m:Uint8Array}}
 */
export function buildRelief(map, { detail = 1, grain = null, masks = null, shade = false } = {}) {
  const base = map.biome && BIOME_SOILS[map.biome.id];
  const rl = emptyRelief(map.width, map.height, SOIL_MAT[base] ?? MAT.STONE, detail), { W, H, R, h, m } = rl, N = W * H;

  // Matières, dans l'ordre où les sols sont peints. soil : le sol lui-même, pour son grain.
  const known = new Set(TERRAINS.map((t) => t.id)), ids = [...known, ...Object.keys(map.terrains ?? {}).filter((k) => !known.has(k)), ""];
  const soil = new Uint8Array(N).fill(base ? ids.indexOf(base) : ids.length - 1);
  ids.forEach((id, n) => {
    const v = SOIL_MAT[id] ?? MAT.STONE;
    fillRings(rl, map.terrains?.[id], (i) => { m[i] = v; soil[i] = n; });
  });
  const water = waterRings(map);
  if (water.length) {
    fillRings(rl, water, (i) => { m[i] = MAT.WATER; });
    const wet = Uint8Array.from(m, (v) => (v === MAT.WATER ? 1 : 0)), inside = distance(rl, wet, 0), out = distance(rl, wet, 1);
    // Lit qui se creuse loin du bord ; la berge descend vers l'eau.
    for (let i = 0; i < N; i++) h[i] -= wet[i] ? Math.min(1.4, 0.18 + inside[i] * 0.45) : 0.12 * (1 - smooth(0, 1.2, out[i]));
  }

  // Falaises : la paroi monte par gradins, un par strate, du pied au bord du plateau, qui redescend au loin.
  for (const c of map.cliffs ?? []) {
    const g = cliffGeometry(c), cuts = cliffCuts(c), rise = Math.min(3.2, (c.width ?? 3) * 0.8), steps = 256;
    const stair = Float32Array.from({ length: steps + 1 }, (_, k) => {
      const t = 1 - k / steps; // 0 au bord du plateau
      let v = 0;
      for (let n = 1; n < cuts.length; n++) v += smooth(cuts[n] + 0.012, cuts[n] - 0.035, t);
      return rise * (0.75 * v / (cuts.length - 1) + 0.25 * (1 - t));
    });
    for (let k = 0; k < g.foot.length; k++) {
      const a = g.foot[k], b = g.foot[(k + 1) % g.foot.length];
      if (!c.closed && k === g.foot.length - 1) break;
      const na = g.n[k], nb = g.n[(k + 1) % g.n.length], qa = g.rim[k], qb = g.rim[(k + 1) % g.rim.length], ta = Math.hypot(qa[0] - a[0], qa[1] - a[1]) || 1, tb = Math.hypot(qb[0] - b[0], qb[1] - b[1]) || 1, crest = (c.width ?? 3) * 1.4, reach = Math.max(ta, tb, crest) + 5;
      if (Math.min(a[0], b[0]) > W / R + reach || Math.max(a[0], b[0]) < -reach || Math.min(a[1], b[1]) > H / R + reach || Math.max(a[1], b[1]) < -reach) continue;
      const span = Math.hypot(b[0] - a[0], b[1] - a[1]) + reach * Math.hypot(nb[0] - na[0], nb[1] - na[1]), S = Math.max(1, Math.ceil(span * R * 1.5));
      for (let s = 0; s < S; s++) {
        const t = s / S, x0 = a[0] + (b[0] - a[0]) * t, y0 = a[1] + (b[1] - a[1]) * t, nx = na[0] + (nb[0] - na[0]) * t, ny = na[1] + (nb[1] - na[1]) * t, top = ta + (tb - ta) * t;
        for (let d = 0; d < reach; d += 0.7 / R) {
          const x = Math.floor((x0 + nx * d) * R), y = Math.floor((y0 + ny * d) * R);
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          // La distance du point lui-même, pas celle du pas : les gradins restent nets.
          const e = Math.max(0, ((x + 0.5) / R - x0) * nx + ((y + 0.5) / R - y0) * ny), v = e < top ? stair[Math.round((e / top) * steps)] : rise * (1 - smooth(crest, crest + 5, e));
          if (v > h[y * W + x]) h[y * W + x] = v;
        }
      }
    }
    // Fissures de la paroi, telles que dessinées.
    stampSVG(rl, cliffSVG(c, { x0: 0, y0: 0, x1: map.width, y1: map.height }));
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
    const t = new Uint8Array(N), churn = ids.indexOf(churnSoil(map.biome?.id));
    fillRings(rl, F, (i) => { t[i] = 1; });
    const inside = distance(rl, t, 0), out = distance(rl, t, 1), floor = SOIL_MAT[base] === MAT.SAND ? MAT.SAND : MAT.MUD;
    for (let i = 0; i < N; i++) {
      if (t[i]) { h[i] = Math.min(h[i], 0) * 0.3 - TRENCH_DEPTH * smooth(0, 0.35, inside[i]) - 0.06 * smooth(0.35, 1.2, inside[i]); m[i] = floor; soil[i] = churn; }
      else if (out[i] < 1.3 && m[i] !== MAT.WATER) { h[i] += 0.16 * smooth(0, 0.45, out[i]) * (1 - smooth(0.6, 1.3, out[i])); if (out[i] < 0.9) soil[i] = churn; }
    }
  }

  // Chemins : bordure relevée, bande un peu en creux dans le sol.
  const planks = [];
  for (const q of map.paths ?? []) {
    if (q.terrain === "water" || q.trench || q.wire) continue;
    const pts = flattenNodes(q.nodes, q.closed, 0.03);
    if (pts.length < 2) continue;
    if (q.planks) { planks.push([q, pts]); continue; }
    const line = q.closed ? [...pts, pts[0]] : pts, n = Math.max(0, ids.indexOf(q.terrain));
    if (q.edge) fillRings(rl, poly.strokeRings(line, q.width / 2 + q.edgeWidth), (i) => { m[i] = SOIL_MAT[q.edge] ?? MAT.STONE; soil[i] = Math.max(0, ids.indexOf(q.edge)); h[i] += 0.03; });
    fillRings(rl, poly.strokeRings(line, q.width / 2), (i) => {
      if (m[i] === MAT.WATER) h[i] = 0.06; else h[i] -= q.edge ? 0.06 : 0.03;
      m[i] = SOIL_MAT[q.terrain] ?? MAT.STONE; soil[i] = n;
    });
  }
  if (!shade) { addGrain(rl, soil, ids, grain, roomFrames(map)); roughen(rl); }

  // Ce qui est posé, dans l'ordre où c'est dessiné. Les gravats et les planches épousent le sol ;
  // un objet d'une pièce garde son niveau.
  const ground = h.slice(), stamp = (svg, at, b = ground) => stampSVG(rl, svg, { at, base: b, mats: NAMED });
  const draw = (p, def, b) => stamp(propArt(def, String, propSeed(p), p.hurt ?? 0, p.a), matrixOf(`translate(${p.x} ${p.y}) rotate(${p.a ?? 0}) scale(${p.k ?? 1}) translate(${-def.w / 2} ${-def.h / 2})`), b);
  const props = (map.props ?? []).map((p) => [p, propDef(map, p.type)]).filter(([, def]) => def);
  for (const [p, def] of props) if (def.flat && PROP_BY_ID.has(p.type)) draw(p, def);
  if (F.length) stamp(renderTrenches(map));
  for (const [q, pts] of planks) stamp(plankBridge(q, pts).body, undefined, 0);
  stamp(renderWires(map));
  for (const [p, def] of props) {
    if (def.flat || (shade && def.tree)) continue;
    const i = cellAt(rl, p.x, p.y), level = i < 0 ? 0 : ground[i];
    if (def.proc) plant(rl, p, def, ground);
    else if (def.make && !def.war && !def.harbor) continue;
    else if (PROP_BY_ID.has(p.type)) draw(p, def, p.type === "ladder" ? ground : level);
    else if (masks?.has(p.type)) pasted(rl, p, def, level, masks.get(p.type));
    else { const up = propHeight(def, p); if (up) fillRings(rl, propRings(map, p), (k) => { h[k] = Math.max(h[k], level + up); m[k] = MAT.WOOD; }); }
  }
  for (const w of wallPieces(map, "export", true)) stamp(drawWall(w));
  for (const s of breaches(map)) stamp(s);
  for (const piece of wallPieces(map, "export", false)) raiseWall(rl, piece);
  return rl;
}

/**
 * Relief du calcul des liquides : F × F échantillons fins en un seul. La moyenne, sauf au bord d'un
 * obstacle : un mur reste un mur, un creux étroit ne se bouche pas.
 */
export function coarsen(rl, F) {
  if (F === 1) return rl;
  const W = Math.floor(rl.W / F), H = Math.floor(rl.H / F), h = new Float32Array(W * H), m = new Uint8Array(W * H), votes = new Uint8Array(16);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let lo = Infinity, hi = -Infinity;
    for (let v = 0; v < F; v++) for (let u = 0; u < F; u++) { const q = rl.h[(y * F + v) * rl.W + x * F + u]; if (q < lo) lo = q; if (q > hi) hi = q; }
    const mid = hi - lo > 0.12 ? (hi + lo) / 2 : null;
    let above = 0;
    if (mid !== null) for (let v = 0; v < F; v++) for (let u = 0; u < F; u++) if (rl.h[(y * F + v) * rl.W + x * F + u] > mid) above++;
    const high = above >= F * F * 0.4;
    let sum = 0, n = 0, best = 0;
    votes.fill(0);
    for (let v = 0; v < F; v++) for (let u = 0; u < F; u++) {
      const i = (y * F + v) * rl.W + x * F + u, q = rl.h[i];
      if (mid !== null && q > mid !== high) continue;
      sum += q; n++;
      if (++votes[rl.m[i]] > votes[best]) best = rl.m[i];
    }
    h[y * W + x] = sum / n; m[y * W + x] = best;
  }
  return { W, H, R: rl.R / F, width: rl.width, height: rl.height, h, m };
}

/** Écart fin par rapport au relief du calcul (cases × 1000, 128 = aucun) : ce que le film couvre ou contourne. */
export function detailPixels(fine, coarse) {
  const F = fine.W / coarse.W, out = new Uint8Array(fine.W * fine.H), { W, H, h } = coarse;
  for (let y = 0; y < fine.H; y++) {
    const gy = Math.max(0, Math.min(H - 1.001, (y + 0.5) / F - 0.5)), b = Math.floor(gy), t = gy - b, b1 = Math.min(H - 1, b + 1) * W;
    for (let x = 0; x < fine.W; x++) {
      const gx = Math.max(0, Math.min(W - 1.001, (x + 0.5) / F - 0.5)), a = Math.floor(gx), s = gx - a, a1 = Math.min(W - 1, a + 1), o = b * W;
      const c = (h[o + a] * (1 - s) + h[o + a1] * s) * (1 - t) + (h[b1 + a] * (1 - s) + h[b1 + a1] * s) * t;
      out[y * fine.W + x] = Math.max(0, Math.min(255, 128 + (fine.h[y * fine.W + x] - c) * 1000));
    }
  }
  return out;
}

/** Vue du relief : teinte selon la hauteur, ombrée par une lumière rasante du nord-ouest. */
export function reliefImage(rl) {
  const { W, H, R, h, m } = rl, px = new Uint8Array(W * H * 4);
  const ramp = [[-2, [8, 14, 46]], [-1.2, [24, 44, 92]], [-0.5, [62, 92, 122]], [-0.1, [112, 118, 112]], [0, [138, 132, 118]], [0.15, [168, 152, 118]], [0.5, [206, 172, 112]], [1.2, [236, 206, 150]], [2.4, [255, 250, 238]], [9, [255, 255, 255]]];
  const lut = new Uint8Array(1024 * 3);
  for (let k = 0, s = 0; k < 1024; k++) { const v = (k / 1023) * 5 - 2; while (v > ramp[s + 1][0]) s++; const t = (v - ramp[s][0]) / (ramp[s + 1][0] - ramp[s][0]); for (let c = 0; c < 3; c++) lut[k * 3 + c] = ramp[s][1][c] + (ramp[s + 1][1][c] - ramp[s][1][c]) * t; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, dx = (h[y * W + Math.min(W - 1, x + 1)] - h[y * W + Math.max(0, x - 1)]) * R * 0.5, dy = (h[Math.min(H - 1, y + 1) * W + x] - h[Math.max(0, y - 1) * W + x]) * R * 0.5;
    const light = Math.max(0.12, Math.min(1.7, ((dx + dy) * 0.75 + 0.8) / Math.sqrt(1 + dx * dx + dy * dy) / 0.8)), k = Math.max(0, Math.min(1023, Math.round(((h[i] + 2) / 5) * 1023))) * 3, wet = m[i] === MAT.WATER ? 0.55 : 0;
    px[i * 4] = Math.min(255, (lut[k] * (1 - wet) + 12 * wet) * light); px[i * 4 + 1] = Math.min(255, (lut[k + 1] * (1 - wet) + 90 * wet) * light); px[i * 4 + 2] = Math.min(255, (lut[k + 2] * (1 - wet) + 170 * wet) * light); px[i * 4 + 3] = 255;
  }
  return px;
}

/** Un mur : une crête qu'aucun liquide ne franchit. piece : points [x, y] en cases. */
export function raiseWall(rl, piece) {
  if (piece.length > 1) fillRings(rl, poly.strokeRings(piece, Math.max(0.15, 0.75 / rl.R)), (i) => { rl.h[i] = Math.max(rl.h[i], WALL_HEIGHT); });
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
    const v = Math.round(Math.max(0, Math.min(65535, (rl.h[i] - LOW) * STEPS)));
    px[i * 4] = v >> 8; px[i * 4 + 1] = v & 255; px[i * 4 + 2] = rl.m[i] * 16; px[i * 4 + 3] = 255;
  }
  return px;
}

/**
 * Pixels de la carte des hauteurs lue par les ombres : rouge = au-dessus du sol (MAX_HEIGHT), bleu =
 * creux (MAX_DEPTH), vert = intérieur d'une pièce, à l'abri du soleil. Deux couleurs plutôt qu'un
 * nombre sur 16 bits : la carte graphique peut lisser entre deux points. L'eau compte à sa surface.
 * @returns {{px:Uint8ClampedArray, top:number, span:number}}  top : le plus haut ; span : écart avec le plus bas
 */
export function shadePixels(rl, rooms) {
  const px = new Uint8ClampedArray(rl.W * rl.H * 4);
  let lo = 0, hi = 0;
  for (let i = 0; i < rl.h.length; i++) {
    const v = Math.max(rl.m[i] === MAT.WATER ? -0.12 : -MAX_DEPTH, Math.min(MAX_HEIGHT, rl.h[i]));
    if (v < lo) lo = v;
    if (v > hi) hi = v;
    if (v > 0) px[i * 4] = Math.round((v / MAX_HEIGHT) * 255); else px[i * 4 + 2] = Math.round((-v / MAX_DEPTH) * 255);
    px[i * 4 + 3] = 255;
  }
  fillRings(rl, rooms, (i) => { px[i * 4 + 1] = 255; });
  return { px, top: hi, span: hi - lo };
}

/** v : version du drapeau (1 : hauteurs d'avant la 0.2.33). */
export function reliefFromPixels(px, { W, H, width, height, v = 2, F = 1 }) {
  const steps = v < 2 ? OLD_STEPS : STEPS, h = new Float32Array(W * H), m = new Uint8Array(W * H);
  for (let i = 0; i < h.length; i++) {
    h[i] = (px[i * 4] * 256 + px[i * 4 + 1]) / steps + LOW;
    m[i] = Math.min(MAT.WATER, Math.round(px[i * 4 + 2] / 16));
  }
  // La grille déborde un peu de la carte : sa finesse vient de la même règle qu'à la construction.
  const R = v < 2 ? W / width : Math.min(RELIEF_RES, Math.sqrt(MAX_CELLS / (width * height))) * F;
  return { W, H, R, width, height, h, m };
}
