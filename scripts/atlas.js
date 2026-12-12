/**
 * Atlas : une grande fenêtre, comme l'éditeur de cartes. On y importe l'image d'une carte monde, on
 * règle la grille par-dessus (hexagones ou carrés, échelle mesurée sur l'image, décalage), on peint
 * un biome par case, à la main ou d'après les couleurs de l'image, puis on génère la carte Cadastre
 * (et sa scène) d'une case. La carte monde ne devient une scène Foundry que si on le demande.
 * Données : drapeau « atlas » d'une entrée de journal (dossier Cadastre).
 *   { v: 2, key, src, img: [w, h], grid: { type: hexr|hexq|square, size (px de l'image), x, y }, caseKm,
 *     rows, cols, i0, j0, ids: [biome par code], cells: base64 (un octet par case),
 *     rules: [[couleur, code]], tol, gen: { "i,j": [{ map, scene, entry }] }, scene }
 * key : nom de l'atlas, le même dans tous les mondes qui le partagent (synchro, graines).
 */
import { MODULE_ID } from "./constants.js";
import { BIOMES, BIOME_BY_ID, applyBiome } from "./biomes.js";
import { mulberry32 } from "./catalog.js";
import { createMap, isEmpty, addPath, paintArea, addProp } from "./model.js";
import { rdp } from "./curves.js";
import { TREE_PREFIX } from "./trees.js";
import * as poly from "./poly.js";
import { createMapEntry, saveMap, readMap, ensureFolder } from "./storage.js";
import { exportMap } from "./export.js";

/**
 * Codes du calque : 0 rien, 1 eau, puis les biomes de Cadastre, puis la rivière (pas un biome : un
 * lieu généré dessus est traversé par une rivière). Enregistrés avec leurs noms (ids) : un code
 * qui change de place est remis au bon biome à la lecture.
 */
export const ATLAS_IDS = [null, "water", ...BIOMES.map((b) => b.id), "river"];
export const RIVER = ATLAS_IDS.indexOf("river");
const COLORS = {
  water: "#2f63a0", broadleaf: "#4f8a38", conifer: "#1f5a3c", marsh: "#6b7a3c", jungle: "#1d8a3a",
  plains: "#a8b860", heath: "#8a5a7a", mountain: "#a09a90", highmountain: "#f2f5f8", taiga: "#5a7a6a",
  desert: "#e0c080", savanna: "#c8a850", canyonsand: "#c0603a", canyonrock: "#6a625a",
  vineyard: "#7a5a8a", lavender: "#9a7ac4", wheatfields: "#e0c060", orchard: "#6a9a3a", bocage: "#3e6e2a", river: "#5fb8e8"
};
const DEFAULT_RULES = [
  ["#2f63a0", "water"], ["#224e84", "water"], ["#4f8a38", "broadleaf"], ["#1f5a3c", "conifer"], ["#6b7a3c", "marsh"],
  ["#1d8a3a", "jungle"], ["#a8b860", "plains"], ["#8a5a7a", "heath"], ["#a09a90", "mountain"], ["#ecebe6", "highmountain"], ["#5a7a6a", "taiga"], ["#e0c080", "desert"], ["#c8a850", "savanna"], ["#c0603a", "canyonsand"], ["#6a625a", "canyonrock"], ["#7a5a8a", "vineyard"], ["#9a7ac4", "lavender"], ["#e0c060", "wheatfields"], ["#6a9a3a", "orchard"], ["#3e6e2a", "bocage"]
].map(([c, id]) => [c, ATLAS_IDS.indexOf(id)]);

/**
 * Teintes des cartes peintes (style parchemin) : mer vert-gris, terres brunes, désert sable,
 * montagnes grises et neige, lave, lac sombre, prairies olive. Servent à deviner le biome d'une
 * couleur tirée de l'image.
 */
export const PAINTED_RULES = [
  ["#79836b", "water"], ["#737f66", "water"], ["#7e8873", "water"], ["#656c58", "water"], ["#24413f", "water"], ["#213c39", "water"], ["#2b4c49", "water"],
  ["#996c49", "savanna"], ["#865f40", "savanna"], ["#704f33", "savanna"], ["#7f6545", "savanna"], ["#6d4f35", "savanna"], ["#aa8a6c", "savanna"],
  ["#c29f7a", "desert"], ["#dabb95", "desert"], ["#e2ccaf", "desert"], ["#bda488", "desert"],
  ["#494a22", "plains"], ["#595741", "plains"], ["#5b5a2c", "plains"], ["#3a7a2a", "jungle"], ["#244528", "jungle"],
  ["#655749", "mountain"], ["#675e54", "mountain"], ["#a6afb4", "highmountain"], ["#dcd4c7", "highmountain"],
  ["#653824", "canyonsand"], ["#873a22", "canyonsand"], ["#c0582a", "canyonsand"],
  // Traits d'encre, ombres : pas un biome.
  ["#26322b", null], ["#54321c", null], ["#2d372e", null]
].map(([c, id]) => [c, id ? ATLAS_IDS.indexOf(id) : 0]);

const hexRGB = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
const rgbHex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

/**
 * Couleurs principales d'une image (RGBA à plat) : k-moyennes sur un échantillon de pixels.
 * Renvoie au plus n couleurs { hex, share } (part des pixels, 0 à 1), les plus présentes d'abord ;
 * celles de moins de minShare sont écartées.
 */
export function dominantColors(data, n = 24, { minShare = 0.002, samples = 60000 } = {}) {
  const total = data.length / 4, step = Math.max(1, Math.floor(total / samples)), pts = [];
  for (let k = 0; k < total; k += step) if (data[k * 4 + 3] > 128) pts.push([data[k * 4], data[k * 4 + 1], data[k * 4 + 2]]);
  if (!pts.length) return [];
  // Départ : k-means++ déterministe (le plus loin des centres déjà pris).
  const centers = [pts[Math.floor(pts.length / 2)].slice()];
  const d2 = (p, c) => (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
  while (centers.length < Math.min(n, pts.length)) {
    let far = null, fd = -1;
    for (let k = 0; k < pts.length; k += 7) { const d = Math.min(...centers.map((c) => d2(pts[k], c))); if (d > fd) { fd = d; far = pts[k]; } }
    if (fd <= 0) break;
    centers.push(far.slice());
  }
  const own = new Int32Array(pts.length);
  for (let it = 0; it < 12; it++) {
    const sum = centers.map(() => [0, 0, 0, 0]);
    for (let k = 0; k < pts.length; k++) {
      let b = 0, bd = Infinity;
      for (let c = 0; c < centers.length; c++) { const d = d2(pts[k], centers[c]); if (d < bd) { bd = d; b = c; } }
      own[k] = b; const s = sum[b]; s[0] += pts[k][0]; s[1] += pts[k][1]; s[2] += pts[k][2]; s[3]++;
    }
    centers.forEach((c, i) => { const s = sum[i]; if (s[3]) { c[0] = s[0] / s[3]; c[1] = s[1] / s[3]; c[2] = s[2] / s[3]; } });
  }
  const count = new Array(centers.length).fill(0);
  for (const o of own) count[o]++;
  return centers.map((c, i) => ({ hex: rgbHex(c), share: count[i] / pts.length }))
    .filter((c) => c.share >= minShare).sort((p, q) => q.share - p.share);
}

/** Biome deviné pour une couleur : le plus proche parmi les couleurs de départ et celles des cartes peintes. */
export function guessBiome(hex) {
  return nearestRule(hexRGB(hex), [...DEFAULT_RULES, ...PAINTED_RULES], Infinity);
}

/* -------------------------------------------- */
/*  Données (pures, testées)                    */
/* -------------------------------------------- */

export function encodeCells(cells) {
  let s = "";
  for (let k = 0; k < cells.length; k += 0x8000) s += String.fromCharCode(...cells.subarray(k, k + 0x8000));
  return btoa(s);
}

export function decodeCells(b64, n) {
  const out = new Uint8Array(n);
  if (!b64) return out;
  const s = atob(b64);
  for (let k = 0; k < Math.min(n, s.length); k++) out[k] = s.charCodeAt(k);
  return out;
}

/** Remplit la zone d'un même code autour de i (voisins donnés par neighbors(i)). */
export function floodFill(cells, i, to, neighbors) {
  const from = cells[i];
  if (from === to) return;
  const stack = [i];
  cells[i] = to;
  while (stack.length) for (const n of neighbors(stack.pop())) if (cells[n] === from) { cells[n] = to; stack.push(n); }
}

/** Code du biome le plus proche d'une couleur [r, g, b], ou 0 au-delà de la tolérance. */
export function nearestRule(rgb, rules, tol) {
  let best = 0, bd = tol;
  for (const [hex, code] of rules) {
    const c = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
    const d = Math.hypot(rgb[0] - c[0], (rgb[1] - c[1]) * 1.2, rgb[2] - c[2]);
    if (d < bd) { bd = d; best = code; }
  }
  return best;
}

/** Nom d'atlas : lettres, chiffres et tirets (nom de fichier dans le dépôt partagé). */
export const atlasKey = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "atlas";

/** Graine stable d'un lieu d'une case : la même dans tous les mondes qui partagent l'atlas. */
export function placeSeed(key, i, j, n) {
  let h = 2166136261;
  for (const ch of `${key}:${i},${j}:${n}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}


/* -------------------------------------------- */
/*  Grille (pure, testée)                       */
/* -------------------------------------------- */
// Une case fait size de centre à centre. hexr : hexagones pointe en haut, rangées impaires décalées
// d'une demi-case à droite ; hexq : côté en haut, colonnes impaires décalées d'une demi-case vers le bas
// (les grilles « impaires » de Foundry). x, y : coin haut gauche de la case 0·0, en px de l'image.

const R3 = Math.sqrt(3);
/** Au-delà, la grille est trop fine pour être dessinée et partagée. */
export const MAX_CELLS = 1_000_000;

/** Période de la grille : la décaler d'autant redonne la même grille (parité des rangées comprise). */
export function gridPeriod(g) {
  if (g.type === "square") return [g.size, g.size];
  return g.type === "hexq" ? [g.size * R3, g.size] : [g.size, g.size * R3];
}

export function cellCenter(g, i, j) {
  const s = g.size;
  if (g.type === "square") return [g.x + (j + 0.5) * s, g.y + (i + 0.5) * s];
  if (g.type === "hexq") return [g.x + s / R3 + j * s * R3 / 2, g.y + s / 2 + i * s + (j & 1) * s / 2];
  return [g.x + s / 2 + j * s + (i & 1) * s / 2, g.y + s / R3 + i * s * R3 / 2];
}

/** Case sous un point : le centre le plus proche parmi les voisines de l'estimation. */
export function cellAt(g, x, y) {
  const s = g.size;
  if (g.type === "square") return { i: Math.floor((y - g.y) / s), j: Math.floor((x - g.x) / s) };
  const [ei, ej] = g.type === "hexq"
    ? [Math.round((y - g.y - s / 2) / s), Math.round((x - g.x - s / R3) / (s * R3 / 2))]
    : [Math.round((y - g.y - s / R3) / (s * R3 / 2)), Math.round((x - g.x - s / 2) / s)];
  let best = null, bd = Infinity;
  for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
    const [cx, cy] = cellCenter(g, ei + di, ej + dj), d = (cx - x) ** 2 + (cy - y) ** 2;
    if (d < bd) { bd = d; best = { i: ei + di, j: ej + dj }; }
  }
  return best;
}

export function cellVertices(g, i, j) {
  const [cx, cy] = cellCenter(g, i, j), s = g.size;
  if (g.type === "square") return [cx - s / 2, cy - s / 2, cx + s / 2, cy - s / 2, cx + s / 2, cy + s / 2, cx - s / 2, cy + s / 2];
  const r = s / R3, a0 = g.type === "hexq" ? 0 : -Math.PI / 2, out = [];
  for (let k = 0; k < 6; k++) out.push(cx + r * Math.cos(a0 + k * Math.PI / 3), cy + r * Math.sin(a0 + k * Math.PI / 3));
  return out;
}

/**
 * Échelle de la scène d'une case entière (mètres par case de scène) : la case de l'atlas tient en
 * environ REGION_CELLS cases, arrondi à une valeur ronde. 5 km → 20 m.
 */
export const REGION_CELLS = 250;
/** Bosquets de la scène d'une case : essences par biome, et un arbre tous les `step` cases environ. */
/** Scène de case : nombre de graines par essence et tailles possibles (modèles d'arbres répétés). */
export const TREE_VARIANTS = 6;
const TREE_SIZES = [0.6, 0.85, 1.1];
const REGION_TREES = {
  broadleaf: { kinds: ["oak", "beech", "birch"], step: 1.8 }, conifer: { kinds: ["pine", "spruce"], step: 1.6 },
  taiga: { kinds: ["spruce"], step: 2.6 }, jungle: { kinds: ["oak", "beech", "palm"], step: 1.5 }, marsh: { kinds: ["willow"], step: 6 },
  orchard: { kinds: ["oak"], step: 4 }, bocage: { kinds: ["oak", "beech"], step: 5 }, savanna: { kinds: ["acacia"], step: 9 },
  plains: { kinds: ["oak", "birch"], step: 14 }, heath: { kinds: ["birch"], step: 16 }
};

/** Contour en escalier (pixels du calque) adouci : marches retirées, puis coins arrondis. */
function smoothRing(ring, tol) {
  let pts = [];
  for (let k = 0; k < ring.length; k += 2) pts.push([ring[k], ring[k + 1]]);
  if (pts.length < 4) return ring;
  pts = rdp([...pts, pts[0]], tol).slice(0, -1);
  for (let it = 0; it < 2 && pts.length >= 3; it++) {
    const out = [];
    for (let k = 0; k < pts.length; k++) {
      const [ax, ay] = pts[k], [bx, by] = pts[(k + 1) % pts.length];
      out.push([0.75 * ax + 0.25 * bx, 0.75 * ay + 0.25 * by], [0.25 * ax + 0.75 * bx, 0.25 * ay + 0.75 * by]);
    }
    pts = out;
  }
  return pts.length >= 3 ? pts.flat() : ring;
}
/** Bruit de valeur lissé (0 à 1), à graine : pour des lisières, bosquets et clairières naturels. */
export function valueNoise(seed) {
  const hash = (x, y) => {
    let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2246822519)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const one = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  return (x, y) => (one(x, y) * 0.65 + one(x * 2.1 + 17.3, y * 2.1 - 9.1) * 0.35);
}

/** Contour rendu irrégulier : points resserrés, puis poussés le long de la normale par le bruit. */
export function wobbleRing(ring, amp, noise, scale = 6) {
  const pts = [];
  const n = ring.length / 2;
  for (let k = 0; k < n; k++) {
    const ax = ring[k * 2], ay = ring[k * 2 + 1], bx = ring[((k + 1) % n) * 2], by = ring[((k + 1) % n) * 2 + 1];
    const len = Math.hypot(bx - ax, by - ay), parts = Math.max(1, Math.ceil(len / 1.2));
    for (let q = 0; q < parts; q++) pts.push([ax + ((bx - ax) * q) / parts, ay + ((by - ay) * q) / parts]);
  }
  if (pts.length < 3) return ring;
  return pts.flatMap(([x, y], k) => {
    const [px, py] = pts[(k + pts.length - 1) % pts.length], [nx, ny] = pts[(k + 1) % pts.length];
    const tx = nx - px, ty = ny - py, l = Math.hypot(tx, ty) || 1, d = (noise(x / scale, y / scale) - 0.5) * 2 * amp;
    return [x - (ty / l) * d, y + (tx / l) * d];
  });
}

/** Densité lissée (0 à 1) d'un code dans la grille des petites cases : flou en boîte de rayon r. */
export function codeDensity(codes, w, h, code, r) {
  const row = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let acc = 0;
    for (let x = -r; x < w + r; x++) {
      const add = x + r, sub = x - r - 1;
      if (add >= 0 && add < w && codes[y * w + add] === code) acc++;
      if (sub >= 0 && sub < w && codes[y * w + sub] === code) acc--;
      if (x >= 0 && x < w) row[y * w + x] = acc / (Math.min(w - 1, x + r) - Math.max(0, x - r) + 1);
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = -r; y < h + r; y++) {
      const add = y + r, sub = y - r - 1;
      if (add >= 0 && add < h) acc += row[add * w + x];
      if (sub >= 0 && sub < h) acc -= row[sub * w + x];
      if (y >= 0 && y < h) out[y * w + x] = acc / (Math.min(h - 1, y + r) - Math.max(0, y - r) + 1);
    }
  }
  return out;
}

/**
 * Traits de rivière d'un masque (1 = rivière) : le plus long chemin de chaque morceau, puis ses
 * bras, un par un (un bras commence sur la rivière qu'il rejoint). Points en px du masque.
 * @returns {[number, number][][]}
 */
export function riverPaths(mask, w, h, minLen = 6) {
  const left = Uint8Array.from(mask), out = [];
  const nb = (k) => { const x = k % w, y = (k - x) / w, r = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) r.push(Y * w + X); } return r; };
  const bfs = (start, ok) => {
    const prev = new Map([[start, -1]]), q = [start];
    let last = start;
    for (let a = 0; a < q.length; a++) { const k = q[a]; last = k; for (const m of nb(k)) if (ok[m] && !prev.has(m)) { prev.set(m, k); q.push(m); } }
    return { last, prev, size: q.length };
  };
  for (let guard = 0; guard < 500; guard++) {
    let s0 = -1;
    for (let k = 0; k < left.length; k++) if (left[k]) { s0 = k; break; }
    if (s0 < 0) break;
    const a = bfs(s0, left), b = bfs(a.last, left);
    const path = [];
    for (let k = b.last; k !== -1; k = b.prev.get(k)) path.push(k);
    // Morceau trop court : effacé.
    if (path.length < minLen) { for (const k of a.prev.keys()) left[k] = 0; continue; }
    // Retirer le chemin et ses abords (les bords du trait épais).
    const r = 3;
    for (const k of path) { const x = k % w, y = (k - x) / w; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) left[Y * w + X] = 0; } }
    let pts = path.map((k) => [k % w + 0.5, Math.floor(k / w) + 0.5]);
    // Bras : relié au point le plus proche d'un trait déjà trouvé, s'il est tout près.
    for (const end of [0, 1]) {
      const [px, py] = end ? pts[pts.length - 1] : pts[0];
      let best = null, bd = (r + 3) ** 2;
      for (const line of out) for (const [x, y] of line) { const d = (x - px) ** 2 + (y - py) ** 2; if (d < bd) { bd = d; best = [x, y]; } }
      if (best) pts = end ? [...pts, best] : [best, ...pts];
    }
    out.push(rdp(pts, 0.8));
  }
  return out;
}

/** Taches d'un sol voisin dans le sol de fond, pour un sol moins uni. */

const NICE = [1.5, 2, 2.5, 3, 4, 5, 7.5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 250, 300, 400, 500, 750, 1000];
export function regionScale(caseKm) {
  const raw = (caseKm * 1000) / REGION_CELLS;
  return NICE.find((m) => m >= raw - 1e-9) ?? Math.ceil(raw / 1000) * 1000;
}

/** Point dans un polygone plat [x0, y0, x1, y1, …] (pair-impair). */
function inPoly(p, x, y) {
  let inside = false;
  for (let a = 0, b = p.length - 2; a < p.length; b = a, a += 2) {
    if ((p[a + 1] > y) !== (p[b + 1] > y) && x < ((p[b] - p[a]) * (y - p[a + 1])) / (p[b + 1] - p[a + 1]) + p[a]) inside = !inside;
  }
  return inside;
}

/** Tracé lissé (coins arrondis, Chaikin) : liste plate [x0, y0, x1, y1, …]. Les bouts d'un tracé ouvert restent. */
export function smoothLine(pts, closed = false, iterations = 3) {
  let p = [];
  for (let k = 0; k + 1 < pts.length; k += 2) p.push([pts[k], pts[k + 1]]);
  if (p.length < 3) return pts.slice();
  for (let it = 0; it < iterations; it++) {
    const out = closed ? [] : [p[0]], n = closed ? p.length : p.length - 1;
    for (let k = 0; k < n; k++) {
      const [ax, ay] = p[k], [bx, by] = p[(k + 1) % p.length];
      out.push([0.75 * ax + 0.25 * bx, 0.75 * ay + 0.25 * by], [0.25 * ax + 0.75 * bx, 0.25 * ay + 0.75 * by]);
    }
    if (!closed) out.push(p[p.length - 1]);
    p = out;
  }
  return p.flat();
}

/** Distance d'un point à un tracé (liste plate) et direction du segment le plus proche (radians). */
export function lineDistance(pts, x, y) {
  let best = Infinity, angle = 0;
  for (let k = 0; k + 3 < pts.length; k += 2) {
    const ax = pts[k], ay = pts[k + 1], dx = pts[k + 2] - ax, dy = pts[k + 3] - ay, L = dx * dx + dy * dy;
    const u = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0;
    const d = Math.hypot(ax + u * dx - x, ay + u * dy - y);
    if (d < best) { best = d; angle = Math.atan2(dy, dx); }
  }
  return { d: best, angle };
}

/** Largeur d'un tracé dans une carte (cases), selon son genre et l'échelle (m par case). */
/** Contour lissé d'une zone (celui qu'on voit), gardé tant que la zone ne change pas. */
const SHAPES = new WeakMap();
export function zoneShape(z) {
  let c = SHAPES.get(z);
  if (!c || c.pts !== z.pts) { c = { pts: z.pts, shape: smoothLine(z.pts, true, 2) }; SHAPES.set(z, c); }
  return c.shape;
}

/** Identifiant d'un tracé ou d'une zone (fusion des synchros). */
export const vecId = () => Math.random().toString(36).slice(2, 10);

export const LINE_KINDS = { river: { meters: 30, min: 1.5, terrain: "water" }, road: { meters: 8, min: 0.8, terrain: "dirt" } };

/** Cases voisines (côté commun) : à une case de distance, centre à centre. */
export function cellNeighbors(g, i, j) {
  const [cx, cy] = cellCenter(g, i, j), out = [];
  for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
    if (!di && !dj) continue;
    const [x, y] = cellCenter(g, i + di, j + dj);
    if (Math.hypot(x - cx, y - cy) < g.size * 1.05) out.push({ i: i + di, j: j + dj });
  }
  return out;
}

/** Cases qui couvrent l'image (avec une case de marge). */
export function gridBounds(g, w, h) {
  const pts = [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => cellAt(g, x, y));
  const i0 = Math.min(...pts.map((p) => p.i)) - 1, j0 = Math.min(...pts.map((p) => p.j)) - 1;
  return { i0, j0, rows: Math.max(...pts.map((p) => p.i)) + 2 - i0, cols: Math.max(...pts.map((p) => p.j)) + 2 - j0 };
}

/** Taille d'une case d'après une distance mesurée : px pixels de l'image font km, une case fait caseKm. */
export const sizeFromMeasure = (px, km, caseKm) => (px / km) * caseKm;


/* -------------------------------------------- */
/*  Calque des biomes (pur, testé)              */
/* -------------------------------------------- */
// Les biomes sont peints librement sur un calque posé sur l'image : un octet (code de biome) par
// pixel du calque, à une résolution réduite (LAYER_MAX px au plus sur le grand côté).

export const LAYER_MAX = 1536;
export const layerSize = (w, h) => { const r = Math.min(1, LAYER_MAX / Math.max(w, h)); return [Math.max(1, Math.round(w * r)), Math.max(1, Math.round(h * r))]; };

/** Compression par plages (les biomes forment de grandes taches) : [code, longueur en varint]… */
export function encodeLayer(px) {
  const out = [];
  for (let k = 0; k < px.length;) {
    const v = px[k];
    let n = 1;
    while (k + n < px.length && px[k + n] === v) n++;
    out.push(v);
    for (let m = n; ; m >>>= 7) { if (m < 128) { out.push(m); break; } out.push((m & 127) | 128); }
    k += n;
  }
  return encodeCells(Uint8Array.from(out));
}

export function decodeLayer(b64, n) {
  const out = new Uint8Array(n);
  if (!b64) return out;
  const src = decodeCells(b64, Math.ceil((b64.length * 3) / 4));
  let k = 0, p = 0;
  while (p < src.length && k < n) {
    const v = src[p++];
    let m = 0, sh = 0, b;
    do { b = src[p++]; m |= (b & 127) << sh; sh += 7; } while (b & 128);
    if (!m) break;
    out.fill(v, k, Math.min(n, k + m));
    k += m;
  }
  return out;
}

/** Disque de rayon r (px du calque) peint en code ; renvoie le rectangle touché [x0, y0, x1, y1]. */
export function paintDisc(px, w, h, cx, cy, r, code) {
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(w - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(h - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) px[y * w + x] = code;
  return [x0, y0, x1, y1];
}

/** Pot : remplit la tache d'un même code (4 voisins). */
export function floodLayer(px, w, h, x, y, code) {
  const from = px[y * w + x];
  if (from === code) return;
  const stack = [y * w + x];
  px[y * w + x] = code;
  while (stack.length) {
    const k = stack.pop(), kx = k % w;
    for (const n of [kx > 0 ? k - 1 : -1, kx < w - 1 ? k + 1 : -1, k - w, k + w]) if (n >= 0 && n < px.length && px[n] === from) { px[n] = code; stack.push(n); }
  }
}

/** Flou (moyenne glissante, deux passes ≈ gaussien) des couleurs RVB ; r en px. Renvoie [r, v, b] par pixel. */
export function blurRGB(data, w, h, r) {
  let a = new Float32Array(w * h * 3);
  for (let k = 0; k < w * h; k++) { a[k * 3] = data[k * 4]; a[k * 3 + 1] = data[k * 4 + 1]; a[k * 3 + 2] = data[k * 4 + 2]; }
  r = Math.round(r);
  if (r < 1) return a;
  let b = new Float32Array(a.length);
  const pass = (src, dst, n, len, step, lineStep) => {
    const norm = 1 / (2 * r + 1);
    for (let l = 0; l < n; l++) {
      const base = l * lineStep;
      for (let c = 0; c < 3; c++) {
        const at = (i) => src[(base + (i < 0 ? 0 : i >= len ? len - 1 : i) * step) * 3 + c];
        let sum = 0;
        for (let i = -r; i <= r; i++) sum += at(i);
        for (let i = 0, o = base * 3 + c, st = step * 3; i < len; i++, o += st) {
          dst[o] = sum * norm;
          const add = i + r + 1, sub = i - r;
          sum += src[(base + (add >= len ? len - 1 : add) * step) * 3 + c] - src[(base + (sub < 0 ? 0 : sub) * step) * 3 + c];
        }
      }
    }
  };
  for (let n = 0; n < 2; n++) {
    pass(a, b, h, w, 1, w); [a, b] = [b, a];
    pass(a, b, w, h, w, 1); [a, b] = [b, a];
  }
  return a;
}

/** Retire les points isolés : chaque pixel prend le code le plus fréquent autour de lui (3 × 3). */
export function majority(px, w, h) {
  const out = px.slice(), count = new Uint16Array(256);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    let best = px[y * w + x], bn = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const c = px[(y + dy) * w + x + dx]; if (++count[c] > bn) { bn = count[c]; best = c; } }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) count[px[(y + dy) * w + x + dx]] = 0;
    if (bn >= 5) out[y * w + x] = best;
  }
  return out;
}

/**
 * Rivière d'un lieu : elle traverse la carte dans le sens de celle de l'atlas (angle, radians, y vers
 * le bas), près du milieu, en méandres doux ; 5 à 10 m de large (les cases font 1,5 m).
 */
export function addRiver(map, angle, rand) {
  const W = map.width, H = map.height, ca = Math.cos(angle), sa = Math.sin(angle);
  const off = (rand() - 0.5) * Math.min(W, H) * 0.3, L = Math.hypot(W, H) / 2 + 3;
  const amp = 1.5 + rand() * 3, freq = 0.08 + rand() * 0.08, ph = rand() * 6.28, nodes = [];
  for (let s = -L; s <= L + 0.01; s += 2.5) {
    const side = off + amp * Math.sin(s * freq + ph) + (rand() - 0.5) * 0.6;
    nodes.push({ x: W / 2 + ca * s - sa * side, y: H / 2 + sa * s + ca * side });
  }
  return addPath(map, nodes, { width: 3.5 + rand() * 3.2, terrain: "water", flow: 1, speed: 0.7 + rand() * 0.6 });
}

/** Route qui traverse la carte d'un lieu : chemin de terre, à peine sinueux. */
export function addRoad(map, angle, rand) {
  const W = map.width, H = map.height, ca = Math.cos(angle), sa = Math.sin(angle);
  const off = (rand() - 0.5) * Math.min(W, H) * 0.2, L = Math.hypot(W, H) / 2 + 3, ph = rand() * 6.28, nodes = [];
  for (let s = -L; s <= L + 0.01; s += 3) {
    const side = off + 1.2 * Math.sin(s * 0.06 + ph);
    nodes.push({ x: W / 2 + ca * s - sa * side, y: H / 2 + sa * s + ca * side });
  }
  return addPath(map, nodes, { width: 2.4, terrain: "dirt" });
}

/* -------------------------------------------- */
/*  Atlas (données d'une entrée de journal)     */
/* -------------------------------------------- */

const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
const esc = (s) => foundry.utils.escapeHTML?.(String(s)) ?? String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const biomeName = (code) => (code === 1 ? t("CADASTRE.Atlas.Water") : code === RIVER ? t("CADASTRE.Atlas.River") : code ? t(`CADASTRE.Biomes.${ATLAS_IDS[code]}`) : t("CADASTRE.Atlas.None"));

export const isAtlasEntry = (e) => !!e?.flags?.[MODULE_ID]?.atlas?.key;

/** Nouvelle entrée d'atlas (dossier Cadastre). data : ce qui est connu (synchro), le reste par défaut. */
export async function createAtlasEntry(name, data = {}) {
  const folder = await ensureFolder();
  return CONFIG.JournalEntry.documentClass.create({
    name, folder: folder?.id ?? null, ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE },
    flags: { [MODULE_ID]: { atlas: { v: 3, key: atlasKey(name), grid: { type: "hexr", size: 50, x: 0, y: 0 }, caseKm: 5, ...data } } }
  });
}

/** Distance (chanfrein 3-4, en pixels) de chaque pixel où src est vrai au pixel faux le plus proche ; 0 ailleurs. */
function chamfer(src, w, h) {
  const d = new Float32Array(w * h);
  for (let k = 0; k < d.length; k++) d[k] = src[k] ? 1e9 : 0;
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : d[y * w + x]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x;
    if (d[k]) d[k] = Math.min(d[k], at(x - 1, y) + 3, at(x, y - 1) + 3, at(x - 1, y - 1) + 4, at(x + 1, y - 1) + 4);
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const k = y * w + x;
    if (d[k]) d[k] = Math.min(d[k], at(x + 1, y) + 3, at(x, y + 1) + 3, at(x + 1, y + 1) + 4, at(x - 1, y + 1) + 4);
  }
  for (let k = 0; k < d.length; k++) d[k] /= 3;
  return d;
}

/**
 * Rivières dessinées sur une image : les traits d'eau minces (wet : 1 couleur d'eau, 2 couleur de
 * rivière) qui ne font pas partie d'une grande étendue d'eau, assez longs, et qui rejoignent la mer,
 * un lac ou une autre rivière (sauf ceux de la couleur de rivière). Chaque trait devient une ligne
 * (le plus long chemin dans le trait, puis ses branches).
 * @returns {Array<Array<[number, number]>>}  lignes en pixels
 */
export function riverLines(wet, w, h, { thin = 2.5, minLen = 12 } = {}) {
  const n = w * h, dt = chamfer(wet, w, h);
  const thick = new Uint8Array(n);
  for (let k = 0; k < n; k++) thick[k] = dt[k] > thin ? 1 : 0;
  // Bord des grandes eaux : à moins de thin + 1 d'un pixel « épais », ce n'est pas une rivière.
  const notThick = new Uint8Array(n);
  for (let k = 0; k < n; k++) notThick[k] = thick[k] ? 0 : 1;
  const fromThick = chamfer(notThick, w, h);
  const keep = new Uint8Array(n);
  for (let k = 0; k < n; k++) keep[k] = wet[k] && (wet[k] === 2 || dt[k] <= thin) && fromThick[k] > thin + 1.5 ? 1 : 0;
  const nb = (k) => { const x = k % w, y = (k - x) / w, out = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) out.push(Y * w + X); } return out; };
  const seen = new Uint8Array(n), lines = [];
  for (let s = 0; s < n; s++) {
    if (!keep[s] || seen[s]) continue;
    // Le trait entier.
    const comp = [s];
    seen[s] = 1;
    let touches = false, coloured = false;
    for (let q = 0; q < comp.length; q++) {
      const k = comp[q];
      if (wet[k] === 2) coloured = true;
      if (fromThick[k] <= thin + 4) touches = true;
      for (const m of nb(k)) if (keep[m] && !seen[m]) { seen[m] = 1; comp.push(m); }
    }
    if (comp.length < minLen || (!touches && !coloured)) continue;
    const left = new Set(comp);
    // Plus long chemin (deux parcours en largeur), puis on recommence sur ce qui reste (les branches).
    for (let round = 0; round < 12 && left.size >= minLen; round++) {
      const bfs = (start) => {
        const prev = new Map([[start, -1]]), queue = [start];
        for (let q = 0; q < queue.length; q++) for (const m of nb(queue[q])) if (left.has(m) && !prev.has(m)) { prev.set(m, queue[q]); queue.push(m); }
        return { far: queue[queue.length - 1], prev };
      };
      const first = left.values().next().value, a = bfs(first).far, { far: b, prev } = bfs(a);
      const path = [];
      for (let k = b; k !== -1; k = prev.get(k)) path.push(k);
      if (path.length < minLen) break;
      // Un vrai trait (long et mince, pas un réseau ni une tache), qui ne longe pas la côte (contours
      // des terres, vagues). Couleur de l'eau seulement : il finit dans l'eau et s'enfonce dans les terres.
      const coast = path.filter((k) => fromThick[k] <= thin + 6).length / path.length;
      if (round === 0) {
        if (comp.length > path.length * (2 * thin + 2) || coast > 0.3 || path.length < minLen * 2) break;
        if (!coloured) {
          const endWet = [path[0], path[path.length - 1]].some((k) => fromThick[k] <= thin + 4);
          if (!endWet || Math.max(...path.map((k) => fromThick[k])) < minLen * 1.2) break;
        }
      } else if (coast > 0.3) break;
      lines.push(rdp(path.map((k) => [k % w + 0.5, Math.floor(k / w) + 0.5]), 0.8));
      // Retire le chemin et ses abords (largeur du trait).
      for (const k of path) { left.delete(k); for (const m of nb(k)) { left.delete(m); for (const o of nb(m)) left.delete(o); } }
    }
  }
  return lines;
}

/* -------------------------------------------- */
/*  Rivières et chemins automatiques (purs)     */
/* -------------------------------------------- */

const MOUNTAINS = new Set(["mountain", "highmountain", "canyonrock"]);
const DRY = new Set(["desert", "canyonsand"]);
/** Peine à traverser une case de chaque biome (1 : plaine). */
const ROAD_COST = {
  plains: 1, wheatfields: 1, savanna: 1.1, heath: 1.2, bocage: 1.3, orchard: 1.2, vineyard: 1.2, lavender: 1.2, desert: 1.8,
  broadleaf: 1.6, conifer: 1.7, taiga: 1.7, marsh: 3, jungle: 3, canyonsand: 2.5, canyonrock: 4, mountain: 4, highmountain: 12
};

/** Plus court chemin (A*) entre deux cases d'un graphe ; null si aucun. */
export function astar(n, nb, cost, h, from, to) {
  const g = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), heap = [[h(from), from]];
  g[from] = 0;
  const push = (e) => { heap.push(e); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  while (heap.length) {
    const [f, k] = pop();
    if (k === to) break;
    if (f - h(k) > g[k] + 1e-9) continue;
    for (const m of nb[k]) {
      const c = cost(m);
      if (!Number.isFinite(c)) continue;
      const v = g[k] + c;
      if (v < g[m]) { g[m] = v; prev[m] = k; push([v + h(m), m]); }
    }
  }
  if (!Number.isFinite(g[to])) return null;
  const path = [to];
  while (path[0] !== from) path.unshift(prev[path[0]]);
  return path;
}

export class Atlas {
  constructor(doc) {
    this.doc = doc;
    const f = doc.getFlag(MODULE_ID, "atlas") ?? {};
    this.key = f.key ?? atlasKey(doc.name);
    this.src = f.src ?? "";
    // Image des biomes (facultative) : même cadrage que la carte, une couleur par biome ; la détection la lit à la place de la carte.
    this.biomeSrc = f.biomeSrc ?? "";
    this.img = f.img ?? [1000, 800];
    this.grid = { type: "hexr", size: 50, x: 0, y: 0, ...f.grid };
    this.caseKm = f.caseKm ?? 5;
    // Règles enregistrées avec une autre liste de biomes : leurs codes remis dans l'ordre actuel.
    const ruleMap = (f.ids ?? ATLAS_IDS).map((id) => Math.max(0, ATLAS_IDS.indexOf(id)));
    this.rules = f.rules ? f.rules.map(([c, code]) => [c, ruleMap[code] ?? 0]) : DEFAULT_RULES.map((r) => [...r]);
    this.tol = f.tol ?? 70;
    this.detectMode = f.detectMode === "cell" ? "cell" : "pixel";
    // Lissage de la détection par pixel, en km (0 : aucun).
    this.smoothKm = f.smoothKm ?? (f.caseKm ?? 5) / 2;
    this.gen = f.gen ?? {};
    // Scènes des cases entières (échelle région) : « i,j » → { scene, entry, m }.
    this.regions = f.regions ?? {};
    // Tracés (rivières, routes) et zones de biome, en px de l'image : { kind, pts } et { code, pts }.
    this.lines = Array.isArray(f.lines) ? f.lines.filter((l) => LINE_KINDS[l?.kind] && l.pts?.length >= 4).map((l) => ({ id: l.id ?? vecId(), ...l })) : [];
    this.zones = Array.isArray(f.zones) ? f.zones.filter((z) => z?.pts?.length >= 6).map((z) => ({ id: z.id ?? vecId(), ...z })) : [];
    this.scene = f.scene ?? null;
    this.undo = [];
    this.layout();
    [this.lw, this.lh] = layerSize(...this.img);
    this.layer = new Uint8Array(this.lw * this.lh);
    // Codes enregistrés avec une autre liste de biomes : remis dans l'ordre actuel.
    if (f.layer?.w === this.lw && f.layer?.h === this.lh) {
      const remap = (f.ids ?? ATLAS_IDS).map((id) => Math.max(0, ATLAS_IDS.indexOf(id)));
      this.layer = decodeLayer(f.layer.rle, this.lw * this.lh).map((c) => remap[c] ?? 0);
    }
  }

  /** Cases couvrant l'image (repères : échelle, graines et lieux générés). */
  layout() {
    Object.assign(this, gridBounds(this.grid, this.img[0], this.img[1]));
  }

  /** Nouvelle grille (échelle, décalage, forme). Les biomes peints ne bougent pas : ils sont sur l'image. */
  regrid(grid) {
    const b = gridBounds(grid, this.img[0], this.img[1]);
    if (b.rows * b.cols > MAX_CELLS) throw new Error(t("CADASTRE.Atlas.Grid.TooMany", { n: (b.rows * b.cols).toLocaleString() }));
    const [px, py] = gridPeriod(grid);
    this.grid = { ...grid, x: ((grid.x % px) + px) % px, y: ((grid.y % py) + py) % py };
    this.layout();
  }

  /** Autre image (ou autre taille) : le calque est remis à la nouvelle taille. */
  resize(w, h) {
    const [ow, oh] = [this.lw, this.lh], old = this.layer;
    this.img = [w, h];
    [this.lw, this.lh] = layerSize(w, h);
    this.layer = new Uint8Array(this.lw * this.lh);
    for (let y = 0; y < this.lh; y++) for (let x = 0; x < this.lw; x++) this.layer[y * this.lw + x] = old[Math.floor((y * oh) / this.lh) * ow + Math.floor((x * ow) / this.lw)];
    this.layout();
  }

  index(i, j) {
    const r = i - this.i0, c = j - this.j0;
    return r < 0 || c < 0 || r >= this.rows || c >= this.cols ? -1 : r * this.cols + c;
  }

  offset(k) {
    return { i: this.i0 + Math.floor(k / this.cols), j: this.j0 + (k % this.cols) };
  }

  /** Contour d'une case (pour le dessin). */
  poly(k) { const { i, j } = this.offset(k); return cellVertices(this.grid, i, j); }

  at(x, y) { const { i, j } = cellAt(this.grid, x, y); return this.index(i, j); }

  /** Point de l'image → pixel du calque (ou -1 hors de l'image). */
  pixel(x, y) {
    const lx = Math.floor((x * this.lw) / this.img[0]), ly = Math.floor((y * this.lh) / this.img[1]);
    return lx < 0 || ly < 0 || lx >= this.lw || ly >= this.lh ? -1 : ly * this.lw + lx;
  }

  /** Biome sous un point : la dernière zone tracée qui le contient, sinon la peinture. */
  biomeAt(x, y) {
    for (let n = this.zones.length - 1; n >= 0; n--) if (inPoly(zoneShape(this.zones[n]), x, y)) return this.zones[n].code;
    const k = this.pixel(x, y);
    return k < 0 ? 0 : this.layer[k];
  }

  /** Tracé d'un genre près d'un point (à moins d'un quart de case) : sa direction, ou null. */
  lineAt(kind, x, y) {
    let best = null, bd = this.grid.size * 0.25;
    for (const l of this.lines) if (l.kind === kind) { const r = lineDistance(l.pts, x, y); if (r.d <= bd) { bd = r.d; best = r.angle; } }
    return best;
  }

  pushUndo() {
    this.undo.push(this.layer.slice());
    if (this.undo.length > 15) this.undo.shift();
  }

  data() {
    return {
      v: 3, key: this.key, src: this.src, biomeSrc: this.biomeSrc, img: this.img, grid: this.grid, caseKm: this.caseKm,
      rows: this.rows, cols: this.cols, i0: this.i0, j0: this.j0, ids: ATLAS_IDS,
      layer: { w: this.lw, h: this.lh, rle: encodeLayer(this.layer) }, rules: this.rules, tol: this.tol, detectMode: this.detectMode, smoothKm: this.smoothKm, gen: this.gen, regions: this.regions, lines: this.lines, zones: this.zones, scene: this.scene
    };
  }

  save() {
    return this.doc.update({ [`flags.${MODULE_ID}.atlas`]: this.data() });
  }

  /** Case du calque sous chaque pixel (index de case, -1 hors grille), calculée une fois par grille. */
  pixelCells() {
    const key = `${JSON.stringify(this.grid)}|${this.lw}|${this.lh}`;
    if (this._pc?.key !== key) {
      const out = new Int32Array(this.lw * this.lh), sx = this.img[0] / this.lw, sy = this.img[1] / this.lh;
      for (let y = 0; y < this.lh; y++) for (let x = 0; x < this.lw; x++) out[y * this.lw + x] = this.at((x + 0.5) * sx, (y + 0.5) * sy);
      this._pc = { key, out };
    }
    return this._pc.out;
  }

  /** Remplit toute la case (i, j) du calque ; renvoie le rectangle touché [x0, y0, x1, y1] (ou null). */
  fillCell(k, code) {
    if (k < 0) return null;
    const p = this.poly(k), sx = this.lw / this.img[0], sy = this.lh / this.img[1];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let n = 0; n < p.length; n += 2) { x0 = Math.min(x0, p[n]); x1 = Math.max(x1, p[n]); y0 = Math.min(y0, p[n + 1]); y1 = Math.max(y1, p[n + 1]); }
    x0 = Math.max(0, Math.floor(x0 * sx)); x1 = Math.min(this.lw - 1, Math.ceil(x1 * sx));
    y0 = Math.max(0, Math.floor(y0 * sy)); y1 = Math.min(this.lh - 1, Math.ceil(y1 * sy));
    if (x0 > x1 || y0 > y1) return null;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (this.at((x + 0.5) / sx, (y + 0.5) / sy) === k) this.layer[y * this.lw + x] = code;
    return [x0, y0, x1, y1];
  }

  /** Détection : pixel par pixel, ou une couleur moyenne par case (toute la case prend son biome). */
  detect(pixels) {
    if (this.detectMode === "cell") return this.detectCells(pixels);
    return this.detectPixels(pixels);
  }

  detectCells(pixels) {
    const { data } = pixels, pc = this.pixelCells(), n = this.rows * this.cols, sum = new Float64Array(n * 4);
    this.pushUndo();
    for (let k = 0; k < pc.length; k++) {
      const c = pc[k];
      if (c < 0) continue;
      sum[c * 4] += data[k * 4]; sum[c * 4 + 1] += data[k * 4 + 1]; sum[c * 4 + 2] += data[k * 4 + 2]; sum[c * 4 + 3]++;
    }
    const code = new Uint8Array(n);
    for (let c = 0; c < n; c++) { const m = sum[c * 4 + 3]; if (m) code[c] = nearestRule([sum[c * 4] / m, sum[c * 4 + 1] / m, sum[c * 4 + 2] / m], this.rules, this.tol); }
    for (let k = 0; k < pc.length; k++) this.layer[k] = pc[k] < 0 ? 0 : code[pc[k]];
  }

  /**
   * Couleurs de l'image, pixel par pixel du calque (pixels : l'image à la taille du calque). Une carte
   * dessinée est texturée : l'image est d'abord floutée sur smoothKm, puis les points isolés retirés.
   */
  detectPixels(pixels) {
    const r = this.smoothKm * (this.grid.size / this.caseKm) * (this.lw / this.img[0]);
    const rgb = blurRGB(pixels.data, this.lw, this.lh, r);
    this.pushUndo();
    const memo = new Map();
    for (let k = 0; k < this.layer.length; k++) {
      const o = k * 3, q = [rgb[o], rgb[o + 1], rgb[o + 2]], key = ((q[0] >> 2) << 12) | ((q[1] >> 2) << 6) | (q[2] >> 2);
      let c = memo.get(key);
      if (c === undefined) { c = nearestRule(q, this.rules, this.tol); memo.set(key, c); }
      this.layer[k] = c;
    }
    if (r >= 1) this.layer = majority(this.layer, this.lw, this.lh);
  }

  /**
   * Rivières dessinées sur l'image (pixels au format du calque) : les traits minces de la couleur
   * de l'eau ou d'une couleur réglée sur « Rivière » deviennent des tracés de rivière. Les anciennes
   * rivières détectées sont remplacées.
   * @returns {number} le nombre de rivières
   */
  detectRivers(pixels) {
    const n = this.lw * this.lh, wet = new Uint8Array(n), d = pixels.data, memo = new Map();
    for (let k = 0; k < n; k++) {
      const o = k * 4, key = ((d[o] >> 2) << 12) | ((d[o + 1] >> 2) << 6) | (d[o + 2] >> 2);
      let c = memo.get(key);
      if (c === undefined) { c = nearestRule([d[o], d[o + 1], d[o + 2]], this.rules, this.tol); memo.set(key, c); }
      wet[k] = c === RIVER ? 2 : c === 1 ? 1 : 0;
    }
    const sx = this.lw / this.img[0], cellPx = this.grid.size * sx;
    const found = riverLines(wet, this.lw, this.lh, { thin: Math.max(1.5, Math.min(4, this.lw / 500)), minLen: Math.max(8, Math.round(cellPx * 1.5)) });
    this.lines = this.lines.filter((l) => !(l.auto === "image" && l.kind === "river"));
    for (const line of found) {
      const pts = line.flatMap(([x, y]) => [Math.round((x / sx) * 10) / 10, Math.round((y / sx) * 10) / 10]);
      if (pts.length >= 4) this.lines.push({ id: vecId(), kind: "river", auto: "image", pts });
    }
    return found.length;
  }

  /**
   * Applique un fichier des biomes tel quel (pixels au format du calque) : chaque pixel prend le
   * biome dont la couleur de départ est la plus proche, sans règles ni tolérance. Pixels
   * transparents : rien.
   */
  applyBiomeFile(pixels) {
    const d = pixels.data, memo = new Map(), palette = ATLAS_IDS.map((id, code) => (code && COLORS[id] ? [COLORS[id], code] : null)).filter(Boolean);
    this.pushUndo();
    for (let k = 0; k < this.layer.length; k++) {
      const o = k * 4;
      if (d[o + 3] < 128) { this.layer[k] = 0; continue; }
      const key = (d[o] << 16) | (d[o + 1] << 8) | d[o + 2];
      let c = memo.get(key);
      if (c === undefined) { c = nearestRule([d[o], d[o + 1], d[o + 2]], palette, Infinity); memo.set(key, c); }
      this.layer[k] = c;
    }
    return this.#riversToLines();
  }

  /**
   * Pixels « Rivière » du calque (fichier des biomes) : changés en tracés de rivière, d'une largeur
   * réaliste dans les scènes, et les pixels rendus au biome des rives. Sans ça, un trait de rivière
   * de quelques pixels deviendrait dans la scène d'une case un lac large de plusieurs centaines de mètres.
   */
  #riversToLines() {
    const w = this.lw, h = this.lh, mask = new Uint8Array(w * h);
    let any = false;
    for (let k = 0; k < mask.length; k++) if (this.layer[k] === RIVER) { mask[k] = 1; any = true; }
    if (!any) return 0;
    const sx = this.lw / this.img[0];
    const found = riverPaths(mask, w, h, Math.max(4, Math.round(this.grid.size * sx * 0.5)));
    this.lines = this.lines.filter((l) => !(l.auto === "image" && l.kind === "river"));
    for (const line of found) {
      const pts = line.flatMap(([x, y]) => [Math.round((x / sx) * 10) / 10, Math.round((y / sx) * 10) / 10]);
      if (pts.length >= 4) this.lines.push({ id: vecId(), kind: "river", auto: "image", pts });
    }
    // Rives : chaque pixel de rivière prend le biome de terre le plus proche.
    let front = [];
    for (let k = 0; k < mask.length; k++) if (!mask[k] && this.layer[k] && this.layer[k] !== 1) front.push(k);
    while (front.length) {
      const next = [];
      for (const k of front) {
        const x = k % w, y = (k - x) / w;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const X = x + dx, Y = y + dy, q = Y * w + X;
          if (X < 0 || Y < 0 || X >= w || Y >= h || !mask[q]) continue;
          mask[q] = 0; this.layer[q] = this.layer[k]; next.push(q);
        }
      }
      front = next;
    }
    for (let k = 0; k < mask.length; k++) if (mask[k]) this.layer[k] = 1;
    return found.length;
  }

  /**
   * Rivière près d'un point (x, y en px de l'image) : son orientation (radians), d'après les pixels
   * de rivière d'un rayon d'une demi-case ; null si aucune n'est à moins d'un quart de case.
   */
  riverAt(x, y) {
    const traced = this.lineAt("river", x, y);
    if (traced !== null) return traced;
    const sx = this.lw / this.img[0], R = this.grid.size * 0.6 * sx, near = Math.max(1.5, this.grid.size * 0.25 * sx);
    const cx = x * sx, cy = y * sx, pts = [];
    let close = false;
    for (let py = Math.max(0, Math.floor(cy - R)); py <= Math.min(this.lh - 1, Math.ceil(cy + R)); py++)
      for (let px = Math.max(0, Math.floor(cx - R)); px <= Math.min(this.lw - 1, Math.ceil(cx + R)); px++) {
        if (this.layer[py * this.lw + px] !== RIVER) continue;
        const d = Math.hypot(px + 0.5 - cx, py + 0.5 - cy);
        if (d > R) continue;
        if (d <= near) close = true;
        pts.push([px + 0.5, py + 0.5]);
      }
    if (!close || pts.length < 2) return close ? 0 : null;
    // Axe principal du nuage de points.
    const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    let xx = 0, yy = 0, xy = 0;
    for (const [px, py] of pts) { xx += (px - mx) ** 2; yy += (py - my) ** 2; xy += (px - mx) * (py - my); }
    return 0.5 * Math.atan2(2 * xy, xx - yy);
  }

  /** Biome le plus présent autour d'un point (sans l'eau ni la rivière), dans une demi-case. */
  landAround(x, y) {
    const sx = this.lw / this.img[0], R = this.grid.size * 0.5 * sx, cx = x * sx, cy = y * sx, count = new Map();
    for (let py = Math.max(0, Math.floor(cy - R)); py <= Math.min(this.lh - 1, Math.ceil(cy + R)); py++)
      for (let px = Math.max(0, Math.floor(cx - R)); px <= Math.min(this.lw - 1, Math.ceil(cx + R)); px++) {
        const c = this.layer[py * this.lw + px];
        if (c > 1 && c !== RIVER && Math.hypot(px + 0.5 - cx, py + 0.5 - cy) <= R) count.set(c, (count.get(c) ?? 0) + 1);
      }
    return [...count].sort((p, q) => q[1] - p[1])[0]?.[0] ?? 0;
  }

  /* ---------- Rivières et chemins automatiques ---------- */

  /**
   * Graphe des cases de la carte : code du biome au centre de chaque case (-1 hors de l'image) et
   * voisins de chacune (indices). Sert aux rivières et chemins automatiques.
   */
  cellGraph() {
    const n = this.rows * this.cols, code = new Int16Array(n).fill(-1), centers = new Float64Array(n * 2), nb = new Array(n);
    for (let k = 0; k < n; k++) {
      const { i, j } = this.offset(k), [x, y] = cellCenter(this.grid, i, j);
      centers[k * 2] = x; centers[k * 2 + 1] = y;
      if (x >= 0 && y >= 0 && x < this.img[0] && y < this.img[1]) code[k] = this.biomeAt(x, y);
      nb[k] = cellNeighbors(this.grid, i, j).map((c) => this.index(c.i, c.j)).filter((m) => m >= 0);
    }
    return { n, code, centers, nb };
  }

  /**
   * Rivières inventées : elles partent des montagnes (à défaut, des terres les plus loin de l'eau)
   * et descendent case par case vers la mer ou un lac le plus proche ; une rivière qui en rejoint une
   * autre s'y jette. Les anciennes rivières automatiques sont remplacées, celles tracées à la main restent.
   * @returns {number} le nombre de rivières
   */
  autoRivers({ density = 1 } = {}) {
    const G = this.cellGraph(), { n, code, nb } = G, rand = mulberry32(placeSeed(this.key, 0, 0, "rivers"));
    const water = (k) => code[k] === 1, land = (k) => code[k] > 1 && code[k] !== RIVER;
    // Distance à l'eau, en cases.
    const dist = new Int32Array(n).fill(-1), queue = [];
    for (let k = 0; k < n; k++) if (water(k)) { dist[k] = 0; queue.push(k); }
    for (let q = 0; q < queue.length; q++) for (const m of nb[queue[q]]) if (dist[m] < 0 && land(m)) { dist[m] = dist[queue[q]] + 1; queue.push(m); }
    const height = (k) => dist[k] + (MOUNTAINS.has(ATLAS_IDS[code[k]]) ? 8 : 0) + (ATLAS_IDS[code[k]] === "highmountain" ? 6 : 0);
    // Sources : de haut en bas, assez loin de l'eau, espacées ; pas dans le désert.
    const cand = [];
    for (let k = 0; k < n; k++) if (land(k) && dist[k] >= 4 && !DRY.has(ATLAS_IDS[code[k]])) cand.push(k);
    cand.sort((p, q) => height(q) - height(p) || p - q);
    const landCount = Array.prototype.filter.call(code, (c) => c > 1).length;
    const want = Math.max(1, Math.round((landCount / 220) * density)), gap = 7;
    const taken = new Uint8Array(n), river = new Uint8Array(n), lines = [];
    const near = (k, r) => { const seen = new Set([k]); let ring = [k]; for (let s = 0; s < r; s++) { const next = []; for (const a of ring) for (const b of nb[a]) if (!seen.has(b)) { seen.add(b); next.push(b); } ring = next; } return seen; };
    for (const src of cand) {
      if (lines.length >= want) break;
      if (taken[src]) continue;
      const path = [src];
      let k = src;
      while (dist[k] > 0 && path.length < 400) {
        const down = nb[k].filter((m) => dist[m] >= 0 && dist[m] < dist[k]);
        if (!down.length) break;
        // Un peu de hasard pour les méandres ; une rivière voisine attire (confluence).
        k = down.sort((p, q) => (river[q] - river[p]) || (rand() - 0.5))[0];
        path.push(k);
        if (river[k]) break;
      }
      // Trop courte (côte toute proche), sauf si elle rejoint une autre rivière.
      if (path.length < 7 && !river[path[path.length - 1]]) continue;
      if (path.length < 3) continue;
      for (const c of near(src, gap)) taken[c] = 1;
      for (const c of path) { river[c] = 1; taken[c] = 1; }
      lines.push(this.#cellLine(G, path, rand, 0.22));
    }
    this.lines = this.lines.filter((l) => !(l.auto === true && l.kind === "river"));
    for (const pts of lines) this.lines.push({ id: vecId(), kind: "river", auto: true, pts });
    return lines.length;
  }

  /**
   * Chemins inventés entre des points (lieux générés, ou cases choisies) : arbre le plus court qui
   * les relie, chaque lien suivant le chemin le moins pénible case par case (eau infranchissable,
   * montagnes, marais et jungle coûteux ; les chemins déjà faits attirent les suivants).
   * @param {Array<[number, number]>} points  en px de l'image
   * @returns {number} le nombre de chemins
   */
  autoRoads(points) {
    const G = this.cellGraph(), { n, code, nb, centers } = G, rand = mulberry32(placeSeed(this.key, 0, 0, "roads"));
    const nodes = [...new Set(points.map(([x, y]) => this.at(x, y)).filter((k) => k >= 0 && code[k] > 1))];
    this.lines = this.lines.filter((l) => !(l.auto === true && l.kind === "road"));
    if (nodes.length < 2) return 0;
    const onRiver = new Uint8Array(n);
    for (const l of this.lines) if (l.kind === "river") for (let q = 0; q + 1 < l.pts.length; q += 2) { const k = this.at(l.pts[q], l.pts[q + 1]); if (k >= 0) onRiver[k] = 1; }
    const used = new Uint8Array(n);
    const cost = (k) => {
      if (code[k] <= 1) return Infinity;
      const id = ATLAS_IDS[code[k]];
      return (used[k] ? 0.35 : ROAD_COST[id] ?? 1.2) + (onRiver[k] ? 2 : 0);
    };
    // Arbre couvrant (Prim) sur la distance à vol d'oiseau.
    const d = (a, b) => Math.hypot(centers[a * 2] - centers[b * 2], centers[a * 2 + 1] - centers[b * 2 + 1]);
    const inTree = [nodes[0]], rest = nodes.slice(1), edges = [];
    while (rest.length) {
      let best = null;
      for (const a of inTree) for (let r = 0; r < rest.length; r++) { const v = d(a, rest[r]); if (!best || v < best[2]) best = [a, r, v]; }
      const b = rest.splice(best[1], 1)[0];
      edges.push([best[0], b]); inTree.push(b);
    }
    let count = 0;
    for (const [a, b] of edges.sort((p, q) => d(...p) - d(...q))) {
      const path = astar(n, nb, cost, (k) => d(k, b) / this.grid.size * 0.35, a, b);
      if (!path) continue;
      // Ne garder que le morceau neuf : là où il rejoint un chemin déjà fait, il s'arrête.
      let s = 0, e = path.length - 1;
      while (s < e && used[path[s + 1]]) s++;
      while (e > s && used[path[e - 1]]) e--;
      const part = path.slice(s, e + 1);
      for (const k of path) used[k] = 1;
      if (part.length < 2) continue;
      this.lines.push({ id: vecId(), kind: "road", auto: true, pts: this.#cellLine(G, part, rand, 0.15) });
      count++;
    }
    return count;
  }

  /** Suite de cases → points (centres décalés un peu au hasard, pour que la ligne ondule). */
  #cellLine(G, path, rand, jitter) {
    const pts = [], s = this.grid.size * jitter;
    path.forEach((k, q) => {
      const end = q === 0 || q === path.length - 1, x = G.centers[k * 2], y = G.centers[k * 2 + 1];
      pts.push(Math.round((x + (end ? 0 : (rand() - 0.5) * 2 * s)) * 10) / 10, Math.round((y + (end ? 0 : (rand() - 0.5) * 2 * s)) * 10) / 10);
    });
    return pts;
  }

  /**
   * Une case entière, échantillonnée sur une grille de n cases dans sa largeur : le biome sous le
   * centre de chaque petite case (0 hors de l'hexagone). x0, y0 : coin en px de l'image ; k : px de
   * l'image par petite case ; hex : contour de la case en petites cases.
   */
  regionSamples(i, j, n, geometryOnly = false) {
    const v = cellVertices(this.grid, i, j);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let a = 0; a < v.length; a += 2) { x0 = Math.min(x0, v[a]); x1 = Math.max(x1, v[a]); y0 = Math.min(y0, v[a + 1]); y1 = Math.max(y1, v[a + 1]); }
    const k = this.grid.size / n, w = Math.max(1, Math.ceil((x1 - x0) / k - 1e-6)), h = Math.max(1, Math.ceil((y1 - y0) / k - 1e-6));
    if (geometryOnly) return { w, h, x0, y0, k };
    const codes = new Uint8Array(w * h);
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
      const x = x0 + (c + 0.5) * k, y = y0 + (r + 0.5) * k;
      if (inPoly(v, x, y)) codes[r * w + c] = this.biomeAt(x, y) || 255;
    }
    const hex = [];
    for (let a = 0; a < v.length; a += 2) hex.push((v[a] - x0) / k, (v[a + 1] - y0) / k);
    return { w, h, codes, x0, y0, k, hex };
  }

  /**
   * Rivières peintes au pinceau (pixels « Rivière » du calque) autour d'une case, en tracés (px de
   * l'image), sans toucher au calque : dans la scène, elles coulent comme les rivières tracées.
   */
  paintedRivers(i, j) {
    const v = cellVertices(this.grid, i, j), sx = this.lw / this.img[0], pad = 4;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let a = 0; a < v.length; a += 2) { x0 = Math.min(x0, v[a]); x1 = Math.max(x1, v[a]); y0 = Math.min(y0, v[a + 1]); y1 = Math.max(y1, v[a + 1]); }
    const c0 = Math.max(0, Math.floor(x0 * sx) - pad), r0 = Math.max(0, Math.floor(y0 * sx) - pad);
    const c1 = Math.min(this.lw, Math.ceil(x1 * sx) + pad), r1 = Math.min(this.lh, Math.ceil(y1 * sx) + pad);
    const w = c1 - c0, h = r1 - r0;
    if (w <= 0 || h <= 0) return [];
    const mask = new Uint8Array(w * h);
    let any = false;
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) if (this.layer[(r + r0) * this.lw + c + c0] === RIVER) { mask[r * w + c] = 1; any = true; }
    if (!any) return [];
    return riverPaths(mask, w, h, 2).map((line) => ({ kind: "river", pts: line.flatMap(([x, y]) => [(x + c0) / sx, (y + r0) / sx]) }));
  }

  /**
   * Carte Cadastre d'une case entière, en hexagone, à l'échelle région : les sols des biomes
   * peints, l'eau et les rivières. L'échelle (m par case) suit la taille des cases de l'atlas.
   */
  regionMap(i, j) {
    const m = regionScale(this.caseKm), n = Math.round((this.caseKm * 1000) / m);
    const { w, h, codes, hex } = this.regionSamples(i, j, n);
    const map = createMap({ name: `${this.doc.name} — ${i}·${j} (${this.caseKm} km)`, width: w, height: h, gridSize: 50 });
    map.scale = m;
    // Bandes d'un même sol par ligne, réunies en zones, coupées au contour de la case.
    const rects = new Map();
    for (let r = 0; r < h; r++) for (let c = 0; c < w;) {
      const code = codes[r * w + c];
      let e = c + 1;
      while (e < w && codes[r * w + e] === code) e++;
      // Pixels « Rivière » peints : pas de zone d'eau (un lac fermé et immobile) mais une rivière
      // qui coule, tracée plus bas ; le sol de fond les recouvre.
      const terrain = code === 1 ? "water" : code === RIVER ? null : code && code !== 255 ? BIOME_BY_ID.get(ATLAS_IDS[code])?.soil : null;
      if (terrain) { if (!rects.has(terrain)) rects.set(terrain, []); rects.get(terrain).push([c, r, e, r, e, r + 1, c, r + 1]); }
      c = e;
    }
    // Marches du calque (un pixel du calque, en cases de la scène) : adoucies.
    const step = Math.max(1, this.img[0] / this.lw / (this.grid.size / n));
    // Fond : le sol le plus présent remplit toute la case ; les autres, adoucis, par-dessus.
    const area = (rings) => rings.reduce((sum, r) => sum + Math.abs(poly.ringArea(r)), 0);
    const base = [...rects.keys()].filter((tr) => tr !== "water").sort((p, q) => area(rects.get(q)) - area(rects.get(p)))[0];
    const rand = mulberry32(placeSeed(this.key, i, j, -1)), noise = valueNoise(placeSeed(this.key, i, j, -2));
    if (base) paintArea(map, [hex], base);
    // L'eau en dernier : rivières et lacs par-dessus les sols voisins. Lisières irrégulières.
    const order = [...rects.keys()].filter((tr) => tr !== base).sort((p, q) => (p === "water") - (q === "water"));
    for (const terrain of order) {
      const amp = Math.max(1, step * (terrain === "water" ? 0.35 : 0.7));
      const zone = poly.union([], poly.union([], rects.get(terrain)).map((r) => wobbleRing(smoothRing(r, step * 0.8), amp, noise, Math.max(4, step * 2))));
      paintArea(map, poly.intersection(zone, [hex]), terrain);
    }
    // Rivières et routes tracées : chemins de la scène, coupés au contour de la case.
    const { x0, y0, k: kp } = this.regionSamples(i, j, n, true), clear = [];
    for (const l of [...this.lines, ...this.paintedRivers(i, j)]) {
      const spec = LINE_KINDS[l.kind], sm = smoothLine(l.pts);
      const pts = [];
      for (let q = 0; q + 1 < sm.length; q += 2) pts.push([(sm[q] - x0) / kp, (sm[q + 1] - y0) / kp]);
      for (const piece of poly.clipPolyline(pts, false, [hex], { inside: true })) {
        if (piece.length >= 2) clear.push({ pts: piece.flat(), r: Math.max(spec.min, spec.meters / m) / 2 + 1.2 });
        if (piece.length >= 2) addPath(map, piece.map(([x, y]) => ({ x, y })), { width: Math.max(spec.min, spec.meters / m), terrain: spec.terrain, ...(l.kind === "river" ? { flow: 1, speed: 0.8 } : {}) });
      }
    }
    // Bosquets : des arbres en grappes, à l'échelle de la scène (un arbre y couvre plusieurs dizaines de mètres).
    // Une couronne d'environ 3 cases de la scène, quelle que soit l'essence.
    // Arbres : densité lissée du biome (lisières qui s'éclaircissent), bruit pour les clairières
    // et, dans les biomes clairsemés, des bosquets. Une couronne d'environ 3 cases de la scène.
    const crown = { oak: 10, beech: 10, birch: 5.5, pine: 5.5, spruce: 4, palm: 5, willow: 4.5, acacia: 9 };
    const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const blur = Math.max(2, Math.round(step * 1.2));
    for (const [id, spec] of Object.entries(REGION_TREES)) {
      const code = ATLAS_IDS.indexOf(id);
      if (!codes.includes(code)) continue;
      const dens = codeDensity(codes, w, h, code, blur), sparse = spec.step >= 5;
      // Biomes clairsemés : grille plus serrée, mais seulement dans les bosquets.
      const g = sparse ? spec.step / 2.6 : spec.step;
      for (let y = g / 2; y < h; y += g) for (let x = g / 2; x < w; x += g) {
        const px = x + (rand() - 0.5) * g, py = y + (rand() - 0.5) * g;
        const c = Math.floor(px), r = Math.floor(py);
        if (c < 0 || r < 0 || c >= w || r >= h || !inPoly(hex, px, py)) continue;
        const under = codes[r * w + c];
        if (under === 1 || under === RIVER) continue;
        const n = noise(px / (sparse ? 7 : 16), py / (sparse ? 7 : 16));
        const shape = sparse ? smooth(0.6, 0.78, n) * 0.9 : smooth(0.22, 0.5, n);
        if (rand() > smooth(0.15, 0.75, dens[r * w + c]) * shape) continue;
        if (clear.some((q) => lineDistance(q.pts, px, py).d < q.r)) continue;
        const kind = spec.kinds[Math.floor(rand() * spec.kinds.length)];
        // Quelques modèles par essence (graine, taille, quart de tour) au lieu d'un arbre unique
        // chacun : la scène complète ne dessine plus 5000 arbres mais une centaine, puis les répète.
        const size = TREE_SIZES[Math.min(TREE_SIZES.length - 1, Math.floor(rand() * TREE_SIZES.length * (0.8 + 0.4 * n)))];
        addProp(map, `${TREE_PREFIX}${kind}`, px, py, 90 * Math.floor(rand() * 4), (3 / crown[kind]) * size, 1 + Math.floor(rand() * TREE_VARIANTS));
      }
    }
    return map;
  }

  /** Crée (ou refait) la scène d'une case entière ; la renvoie. */
  async generateRegion(i, j, { full = false } = {}) {
    const key = `${i},${j}`, map = this.regionMap(i, j);
    if (isEmpty(map)) throw new Error(t("CADASTRE.Atlas.NoBiome"));
    const old = this.regions[key], entry = (old && game.journal.get(old.entry)) || await createMapEntry(map);
    const { scene } = await exportMap(map, { sourceId: entry.id, scene: (old && game.scenes.get(old.scene)) || null, full });
    map.sceneId = scene.id;
    await saveMap(entry, map);
    this.regions[key] = { scene: scene.id, entry: entry.id, m: map.scale, ...(full ? { full: true } : {}) };
    await this.save();
    return scene;
  }

  /** Génère la carte d'un lieu (x, y en px de l'image), avec le biome peint à cet endroit. */
  async generate(x, y) {
    const { i, j } = cellAt(this.grid, x, y), key = `${i},${j}`, river = this.riverAt(x, y);
    let code = this.biomeAt(x, y);
    // Sur la rivière (ou juste à côté) : le biome de ses rives.
    if (code === RIVER || (river !== null && !code)) code = this.landAround(x, y);
    if (code === 1) throw new Error(t("CADASTRE.Atlas.WaterCell"));
    if (!code) throw new Error(t("CADASTRE.Atlas.NoBiome"));
    const places = this.gen[key] ?? [];
    const n = places.length;
    const map = createMap({
      name: `${this.doc.name} — ${i}·${j}${n ? ` (${n + 1})` : ""}`,
      width: game.settings.get(MODULE_ID, "atlasMapWidth"),
      height: game.settings.get(MODULE_ID, "atlasMapHeight")
    });
    const rand = mulberry32(placeSeed(this.key, i, j, n));
    if (river !== null) addRiver(map, river, rand);
    const road = this.lineAt("road", x, y);
    if (road !== null) addRoad(map, road, rand);
    applyBiome(map, ATLAS_IDS[code], rand);
    if (isEmpty(map)) throw new Error(t("CADASTRE.Atlas.NoBiome"));
    const entry = await createMapEntry(map);
    const { scene } = await exportMap(map, { sourceId: entry.id });
    const stored = readMap(entry);
    stored.sceneId = scene.id;
    await saveMap(entry, stored);
    this.gen[key] = [...places, { scene: scene.id, entry: entry.id, x: Math.round(x), y: Math.round(y) }];
    await this.save();
    return scene;
  }

  /**
   * La carte monde en scène Foundry : même image, même grille. Foundry veut des cases entières (et pas
   * trop petites) : la scène est mise à l'échelle d'autant ; l'image est décalée d'une période au plus
   * pour que la grille de la scène tombe sur celle de l'atlas.
   */
  async createScene() {
    const g = this.grid, S = Math.max(CONST.GRID_MIN_SIZE ?? 20, Math.round(g.size)), f = S / g.size;
    const [px, py] = gridPeriod(g), u0 = g.x % px ? (g.x % px) - px : 0, v0 = g.y % py ? (g.y % py) - py : 0;
    const type = { hexr: CONST.GRID_TYPES.HEXODDR, hexq: CONST.GRID_TYPES.HEXODDQ, square: CONST.GRID_TYPES.SQUARE }[g.type];
    const scene = await Scene.implementation.create({
      name: this.doc.name, width: Math.round(this.img[0] * f), height: Math.round(this.img[1] * f), padding: 0,
      background: { src: this.src, offsetX: Math.round(-u0 * f), offsetY: Math.round(-v0 * f) },
      grid: { type, size: S, distance: this.caseKm, units: "km" }, tokenVision: false
    });
    this.scene = scene.id;
    await this.save();
    return scene;
  }
}

/* -------------------------------------------- */
/*  Fenêtre                                     */
/* -------------------------------------------- */

// Hors de Foundry (tests), une classe vide suffit.
const ApplicationV2 = globalThis.foundry?.applications?.api?.ApplicationV2 ?? class {};
const PAINT_TOOLS = ["brush", "cell", "fill", "erase", "pick", "select"];
/** Tracés : rivière, route, zone de biome (polygone), et effacer un tracé ou une zone. */
const VECTOR_TOOLS = ["river", "road", "zone", "unline"];
const LINE_COLORS = { river: "#5fb8e8", road: "#c0392b" };
const GRID_TYPES = ["hexr", "hexq", "square"];
const loadImage = (src) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
const filePicker = (current, callback) => {
  const FP = foundry.applications.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
  new FP({ type: "image", current, callback }).render(true);
};

export class AtlasApp extends ApplicationV2 {
  static instance = null;

  static DEFAULT_OPTIONS = {
    id: "cadastre-atlas",
    classes: ["cadastre-atlas"],
    window: { title: "CADASTRE.Atlas.Title", icon: "fa-solid fa-earth-europe", resizable: true },
    position: { width: 1400, height: 860 },
    actions: {
      tool: AtlasApp.#onTool,
      biome: AtlasApp.#onBiome,
      delRule: AtlasApp.#onDelRule,
      addRule: AtlasApp.#onAddRule,
      defaultRules: AtlasApp.#onDefaultRules,
      imageRules: AtlasApp.#onImageRules,
      guessRules: AtlasApp.#onGuessRules,
      autoRivers: AtlasApp.#onAutoRivers,
      autoRoads: AtlasApp.#onAutoRoads,
      imageRivers: AtlasApp.#onImageRivers,
      detect: AtlasApp.#onDetect,
      undo: AtlasApp.#onUndo,
      clear: AtlasApp.#onClear,
      generate: AtlasApp.#onGenerate,
      generateCells: AtlasApp.#onGenerateCells,
      clearCells: AtlasApp.#onClearCells,
      generateRegion: AtlasApp.#onGenerateRegion,
      openRegion: AtlasApp.#onOpenRegion,
      openPlace: AtlasApp.#onOpenPlace,
      deletePlace: AtlasApp.#onDeletePlace,
      applyScale: AtlasApp.#onApplyScale,
      changeImage: AtlasApp.#onChangeImage,
      biomeFile: AtlasApp.#onBiomeFile,
      clearBiomeFile: AtlasApp.#onClearBiomeFile,
      applyBiomeFile: AtlasApp.#onApplyBiomeFile,
      scene: AtlasApp.#onScene,
      fit: function () { this.#fit(); this.#draw(); },
      newAtlas: async function () { await this.close(); return AtlasApp.create(); }
    }
  };

  /** Le seul atlas du monde, ou au choix ; sans atlas, en crée un. */
  static async open() {
    if (!game.user.isGM) return ui.notifications.warn(t("CADASTRE.GMOnly"));
    if (this.instance?.rendered) return this.instance.bringToFront();
    const docs = game.journal.filter(isAtlasEntry);
    if (!docs.length) return this.create();
    if (docs.length === 1) return this.openDoc(docs[0]);
    const res = await foundry.applications.api.DialogV2.wait({
      window: { title: t("CADASTRE.Atlas.Title"), icon: "fa-solid fa-earth-europe" },
      content: `<select name="atlas" style="width:100%">${docs.map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join("")}</select>`,
      buttons: [
        { action: "open", label: t("CADASTRE.Atlas.Open"), icon: "fa-solid fa-folder-open", default: true, callback: (e, b) => b.form.elements.atlas.value },
        { action: "new", label: t("CADASTRE.Atlas.New.Button"), icon: "fa-solid fa-plus" }
      ],
      rejectClose: false
    });
    if (res === "new") return this.create();
    const doc = game.journal.get(res);
    if (doc) this.openDoc(doc);
  }

  static openDoc(doc, options = {}) {
    if (this.instance?.rendered) {
      if (this.instance.atlas.doc === doc) return this.instance.bringToFront();
      this.instance.close();
    }
    this.instance = new this({ doc, ...options });
    return this.instance.render({ force: true });
  }

  /** Nouvel atlas : un nom, une image, une forme de grille. L'échelle se règle ensuite dans la fenêtre. */
  static async create() {
    const res = await foundry.applications.api.DialogV2.wait({
      window: { title: t("CADASTRE.Atlas.New.Title"), icon: "fa-solid fa-earth-europe" },
      position: { width: 460 },
      content: `<div class="cad-atlas-new">
        <label>${esc(t("CADASTRE.Atlas.New.Name"))} <input type="text" name="name" value="${esc(t("CADASTRE.Atlas.New.DefaultName"))}"></label>
        <label>${esc(t("CADASTRE.Atlas.New.Image"))} <span class="cad-atlas-pick"><input type="text" name="src" placeholder="worlds/…/carte.webp"><button type="button" data-pick><i class="fa-solid fa-file-image"></i></button></span></label>
        <label>${esc(t("CADASTRE.Atlas.Grid.Type"))} <select name="type">${GRID_TYPES.map((g) => `<option value="${g}">${esc(t(`CADASTRE.Atlas.Grid.${g}`))}</option>`).join("")}</select></label>
      </div>`,
      buttons: [{ action: "create", label: t("CADASTRE.Atlas.New.Create"), icon: "fa-solid fa-earth-europe", default: true, callback: (e, b) => Object.fromEntries(new FormData(b.form)) }],
      rejectClose: false,
      render: (event, dialog) => {
        const root = dialog.element ?? dialog;
        root.querySelector("[data-pick]")?.addEventListener("click", () => {
          const input = root.querySelector("[name=src]");
          filePicker(input.value, (path) => { input.value = path; });
        });
      }
    });
    if (!res || typeof res !== "object") return;
    const src = String(res.src ?? "").trim();
    if (!src) return ui.notifications.warn(t("CADASTRE.Atlas.New.NoImage"));
    const img = await loadImage(src);
    if (!img?.naturalWidth) return ui.notifications.error(t("CADASTRE.Atlas.New.BadImage"));
    const name = String(res.name ?? "").trim() || t("CADASTRE.Atlas.New.DefaultName");
    // Grille provisoire d'une quarantaine de cases en largeur.
    const doc = await createAtlasEntry(name, { src, img: [img.naturalWidth, img.naturalHeight], grid: { type: GRID_TYPES.includes(res.type) ? res.type : "hexr", size: img.naturalWidth / 40, x: 0, y: 0 } });
    return this.openDoc(doc, { fresh: true });
  }

  constructor(options = {}) {
    super(options);
    this.atlas = new Atlas(options.doc);
    this.tool = options.fresh ? "measure" : "brush";
    this.paint = 2;
    this.alpha = 0.5;
    this.selected = null;
    /** Cases choisies avec Maj (clé « i,j » → leur centre) : générées d'un coup. */
    this.cells = new Map();
    this.progress = null;
    this.measure = null;
  }

  get title() {
    return `${t("CADASTRE.Atlas.Title")} — ${this.atlas.doc.name}`;
  }

  /* ---------- Vue : l'image et la grille ---------- */

  #view = { s: 1, x: 0, y: 0 };
  #image = null;
  #pixels = null;
  #drag = null;
  #frame = 0;
  #lines = null;
  #layerImg = null;
  #hover = null;
  #ro = null;
  #dirty = false;
  #sized = false;
  #msg = null;
  #up = (e) => this.#pointerUp(e);
  #key = (e) => this.#keyDown(e);
  /** Tracé en cours : { kind, pts } (kind : river, road ou zone). */
  #pen = null;

  #setupView(content) {
    const view = content.querySelector(".cad-atlas-view");
    this.cv = view.querySelector("canvas");
    this.ctx = this.cv.getContext("2d");
    this.#msg = view.querySelector(".cad-atlas-msg");
    this.#ro = new ResizeObserver(() => { this.#resize(); if (!this.#sized) { this.#sized = true; this.#fit(); } this.#draw(); });
    this.#ro.observe(view);
    this.cv.addEventListener("pointerdown", (e) => this.#pointerDown(e));
    this.cv.addEventListener("pointermove", (e) => this.#pointerMove(e));
    this.cv.addEventListener("dblclick", () => { if (this.#pen) this.#finishPen(); });
    this.cv.addEventListener("wheel", (e) => this.#wheel(e), { passive: false });
    this.cv.addEventListener("contextmenu", (e) => e.preventDefault());
    this.cv.addEventListener("pointerleave", () => { this.#hover = null; this.#draw(); });
    window.addEventListener("pointerup", this.#up);
    window.addEventListener("keydown", this.#key);
    content.addEventListener("change", (e) => this.#onChange(e.target));
    this.#loadImage();
  }

  async #loadImage() {
    const a = this.atlas, msg = this.#msg;
    this.#image = null; this.#pixels = null;
    const img = a.src ? await loadImage(a.src) : null;
    msg.textContent = img ? "" : t("CADASTRE.Atlas.NoImage", { src: a.src || "—" });
    if (!img) return this.#draw();
    this.#image = img;
    // Image remplacée (ou d'une autre taille chez un autre MJ) : la grille garde son échelle.
    if (img.naturalWidth !== a.img[0] || img.naturalHeight !== a.img[1]) {
      a.resize(img.naturalWidth, img.naturalHeight);
      this.#changed(true);
    }
    this.#fit();
    this.#invalidate();
  }

  /** Pixels de l'image à la taille du calque (détection, pipette), lus une fois. */
  /**
   * Pixels lus par la détection (couleurs, pipette, rivières de l'image) : ceux de l'image des
   * biomes si l'atlas en a une, sinon ceux de la carte.
   */
  async #detectData() {
    const a = this.atlas;
    if (!a.biomeSrc) return this.#imageData();
    if (this.#biomePixels?.src !== a.biomeSrc || this.#biomePixels.data.width !== a.lw || this.#biomePixels.data.height !== a.lh) {
      const img = await loadImage(a.biomeSrc);
      if (!img) throw new Error(t("CADASTRE.Atlas.NoBiomeImage", { src: a.biomeSrc }));
      const c = Object.assign(document.createElement("canvas"), { width: a.lw, height: a.lh });
      const g = c.getContext("2d", { willReadFrequently: true });
      // Pas de lissage : les couleurs franches d'un fichier de biomes ne doivent pas se mélanger.
      g.imageSmoothingEnabled = false;
      g.drawImage(img, 0, 0, a.lw, a.lh);
      this.#biomePixels = { src: a.biomeSrc, data: g.getImageData(0, 0, a.lw, a.lh) };
    }
    return this.#biomePixels.data;
  }
  #biomePixels = null;

  #imageData() {
    if (!this.#image) throw new Error(t("CADASTRE.Atlas.NoImage", { src: this.atlas.src || "—" }));
    const a = this.atlas;
    if (this.#pixels?.width !== a.lw || this.#pixels?.height !== a.lh) {
      const c = Object.assign(document.createElement("canvas"), { width: a.lw, height: a.lh });
      const g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(this.#image, 0, 0, a.lw, a.lh);
      this.#pixels = g.getImageData(0, 0, a.lw, a.lh);
    }
    return this.#pixels;
  }

  #resize() {
    const r = this.cv.parentElement.getBoundingClientRect(), d = devicePixelRatio || 1;
    this.cv.width = Math.max(1, Math.round(r.width * d)); this.cv.height = Math.max(1, Math.round(r.height * d));
  }

  #fit() {
    const r = this.cv.parentElement.getBoundingClientRect(), [w, h] = this.atlas.img;
    const s = Math.min(r.width / w, r.height / h) * 0.96;
    this.#view = { s, x: (r.width - w * s) / 2, y: (r.height - h * s) / 2 };
  }

  #toImage(e) {
    const r = this.cv.getBoundingClientRect(), v = this.#view;
    return { x: (e.clientX - r.left - v.x) / v.s, y: (e.clientY - r.top - v.y) / v.s };
  }

  #draw() {
    if (this.#frame || !this.ctx) return;
    this.#frame = requestAnimationFrame(() => { this.#frame = 0; this.#paint(); });
  }

  /**
   * Dessin : l'image, le calque des biomes (une image tenue à jour, seuls les coins peints sont
   * recopiés), la grille (dessinée une fois dans une image ; de près, seules les cases visibles,
   * pour rester nettes), les lieux, la mesure et le pinceau.
   */
  #paint() {
    const { ctx, cv } = this, a = this.atlas, v = this.#view, d = devicePixelRatio || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#1b1a17"; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(d * v.s, 0, 0, d * v.s, d * v.x, d * v.y);
    if (this.#image) ctx.drawImage(this.#image, 0, 0, a.img[0], a.img[1]);
    else { ctx.strokeStyle = "#777"; ctx.lineWidth = 2 / v.s; ctx.strokeRect(0, 0, a.img[0], a.img[1]); }
    ctx.globalAlpha = this.alpha;
    ctx.imageSmoothingEnabled = v.s * a.img[0] / a.lw < 3;
    ctx.drawImage(this.#layerCanvas(), 0, 0, a.img[0], a.img[1]);
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = 1;
    // Pendant qu'on déplace la grille : elle suit la souris, l'image reste.
    const g = this.#drag?.grid;
    if (g) ctx.translate(g.dx, g.dy);
    const light = !!g || this.tool === "measure" || this.tool === "move", color = light ? "rgba(255,240,200,0.7)" : "rgba(0,0,0,0.3)";
    if (a.grid.size * v.s >= 5) { ctx.fillStyle = this.#gridPattern(ctx, color, v.s * d); ctx.fillRect(0, 0, a.img[0], a.img[1]); }
    // Zones de biome et tracés (rivières, routes), puis le tracé en cours.
    for (const z of a.zones) {
      ctx.beginPath(); this.#path(ctx, zoneShape(z), true);
      ctx.globalAlpha = 0.55; ctx.fillStyle = COLORS[ATLAS_IDS[z.code]] ?? "#888"; ctx.fill(); ctx.globalAlpha = 1;
      ctx.lineWidth = 1.5 / v.s; ctx.strokeStyle = "rgba(20,15,5,0.8)"; ctx.stroke();
    }
    ctx.lineCap = ctx.lineJoin = "round";
    for (const l of a.lines) {
      ctx.beginPath(); this.#path(ctx, smoothLine(l.pts), false);
      ctx.setLineDash(l.kind === "road" ? [8 / v.s, 5 / v.s] : []);
      ctx.lineWidth = (l.kind === "river" ? 4 : 3) / v.s; ctx.strokeStyle = LINE_COLORS[l.kind]; ctx.stroke();
    }
    ctx.setLineDash([]);
    const pen = this.#pen;
    if (pen?.pts.length) {
      const pts = this.#hover ? [...pen.pts, this.#hover.x, this.#hover.y] : pen.pts;
      ctx.beginPath(); this.#path(ctx, pts, pen.kind === "zone");
      if (pen.kind === "zone") { ctx.globalAlpha = 0.35; ctx.fillStyle = COLORS[ATLAS_IDS[this.paint]] ?? "#888"; ctx.fill(); ctx.globalAlpha = 1; }
      ctx.lineWidth = 2 / v.s; ctx.strokeStyle = pen.kind === "zone" ? "#fff" : LINE_COLORS[pen.kind]; ctx.stroke();
      ctx.fillStyle = "#fff";
      for (let q = 0; q + 1 < pen.pts.length; q += 2) { ctx.beginPath(); ctx.arc(pen.pts[q], pen.pts[q + 1], 3 / v.s, 0, Math.PI * 2); ctx.fill(); }
    }
    // Lieux générés : un point doré.
    ctx.fillStyle = "#d6a84a"; ctx.strokeStyle = "#1b1608"; ctx.lineWidth = 1.5 / v.s;
    for (const [key, places] of Object.entries(a.gen)) {
      const [i, j] = key.split(",").map(Number), c = cellCenter(a.grid, i, j);
      for (const pl of places) { ctx.beginPath(); ctx.arc(pl.x ?? c[0], pl.y ?? c[1], Math.max(4 / v.s, a.grid.size * 0.12), 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    }
    if (g) ctx.translate(-g.dx, -g.dy);
    // Cases choisies avec Maj.
    if (this.cells.size) {
      ctx.beginPath();
      for (const c of this.cells.values()) this.#poly(ctx, a.at(c.x, c.y));
      ctx.fillStyle = "rgba(214,168,74,0.25)"; ctx.fill();
      ctx.lineWidth = 2 / v.s; ctx.strokeStyle = "#d6a84a"; ctx.stroke();
    }
    // Lieu choisi : sa case et le point.
    const sel = this.selected;
    if (sel) {
      ctx.beginPath(); this.#poly(ctx, a.at(sel.x, sel.y)); ctx.lineWidth = 2 / v.s; ctx.strokeStyle = "#d6a84a"; ctx.stroke();
      ctx.beginPath(); ctx.arc(sel.x, sel.y, 6 / v.s, 0, Math.PI * 2); ctx.lineWidth = 3 / v.s; ctx.stroke();
    }
    // Distance mesurée pour l'échelle.
    const [p, q] = this.measure ?? [];
    ctx.fillStyle = ctx.strokeStyle = "#e04040"; ctx.lineWidth = 3 / v.s;
    if (p) { ctx.beginPath(); ctx.arc(p.x, p.y, 5 / v.s, 0, Math.PI * 2); ctx.fill(); }
    if (q) { ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); ctx.beginPath(); ctx.arc(q.x, q.y, 5 / v.s, 0, Math.PI * 2); ctx.fill(); }
    // Pinceau : son cercle sous la souris.
    if (this.#hover && (this.tool === "brush" || this.tool === "erase")) {
      ctx.beginPath(); ctx.arc(this.#hover.x, this.#hover.y, this.#brushPx(), 0, Math.PI * 2);
      ctx.lineWidth = 1.5 / v.s; ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.stroke();
    }
  }

  /** Aperçu de la scène d'une case entière (hexagone aux couleurs des biomes), échelle et boutons. */
  #regionBlock(i, j) {
    const a = this.atlas, key = `${i},${j}`, m = regionScale(a.caseKm), n = Math.round((a.caseKm * 1000) / m);
    const { w, h, codes } = a.regionSamples(i, j, 64);
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    const ctx = cv.getContext("2d"), img = ctx.createImageData(w, h);
    for (let p = 0; p < codes.length; p++) {
      const code = codes[p];
      if (!code) continue;
      const hex = code === 255 ? "#555555" : COLORS[ATLAS_IDS[code]] ?? "#888888";
      img.data.set([parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16), 255], p * 4);
    }
    ctx.putImageData(img, 0, 0);
    const size = a.regionSamples(i, j, n);
    const region = a.regions[key], scene = region && game.scenes.get(region.scene);
    return `<div class="cad-atlas-region">
        <img src="${cv.toDataURL()}" alt="" style="width:100%;image-rendering:pixelated">
        <p class="cad-note">${esc(t("CADASTRE.Atlas.Region.Scale", { m, w: size.w, h: size.h, km: a.caseKm }))}</p>
        ${scene ? `<button type="button" data-action="openRegion" data-key="${key}"><i class="fa-solid fa-map"></i> ${esc(t("CADASTRE.Atlas.Region.Open"))}</button>` : ""}
        <button type="button" data-action="generateRegion" data-key="${key}" class="cad-atlas-go" ${this.busy ? "disabled" : ""}><i class="fa-solid fa-draw-polygon"></i> ${esc(t(scene ? "CADASTRE.Atlas.Region.Redo" : "CADASTRE.Atlas.Region.Generate"))}</button>
        <button type="button" data-action="generateRegion" data-key="${key}" data-full="1" class="cad-atlas-go" ${this.busy ? "disabled" : ""} title="${esc(t("CADASTRE.Atlas.Region.FullHint"))}"><i class="fa-solid fa-tree"></i> ${esc(t("CADASTRE.Atlas.Region.Full"))}</button>
      </div>`;
  }

  #path(ctx, pts, closed) {
    if (pts.length < 2) return;
    ctx.moveTo(pts[0], pts[1]);
    for (let n = 2; n + 1 < pts.length; n += 2) ctx.lineTo(pts[n], pts[n + 1]);
    if (closed) ctx.closePath();
  }

  #poly(ctx, k) {
    if (k < 0) return;
    const p = this.atlas.poly(k);
    ctx.moveTo(p[0], p[1]);
    for (let n = 2; n < p.length; n += 2) ctx.lineTo(p[n], p[n + 1]);
    ctx.closePath();
  }

  /** Rayon du pinceau en px de l'image (réglé en km). */
  #brushPx() { const a = this.atlas; return Math.max(0.5, (this.brushKm ?? a.caseKm) * (a.grid.size / a.caseKm)); }

  /**
   * Lignes de la grille : une grille se répète. Une période (quelques cases) est dessinée à la
   * résolution de l'écran dans une petite image, répétée en motif sur toute la carte : le coût ne
   * dépend pas du nombre de cases.
   */
  #gridPattern(ctx, color, k) {
    const g = this.atlas.grid, key = `${g.type}|${g.size}|${g.x}|${g.y}|${color}|${k.toFixed(3)}`;
    if (this.#lines?.key !== key) {
      const [px, py] = gridPeriod(g), W = Math.max(2, Math.min(4096, Math.round(px * k))), H = Math.max(2, Math.min(4096, Math.round(py * k)));
      const tile = Object.assign(document.createElement("canvas"), { width: W, height: H }), c = tile.getContext("2d"), o = { ...g, x: 0, y: 0 };
      c.setTransform(W / px, 0, 0, H / py, 0, 0);
      c.beginPath();
      for (let i = -1; i <= 3; i++) for (let j = -1; j <= 3; j++) {
        const p = cellVertices(o, i, j);
        c.moveTo(p[0], p[1]); for (let n = 2; n < p.length; n += 2) c.lineTo(p[n], p[n + 1]); c.closePath();
      }
      c.lineWidth = px / W; c.strokeStyle = color; c.stroke();
      const pattern = ctx.createPattern(tile, "repeat");
      pattern.setTransform(new DOMMatrix([px / W, 0, 0, py / H, g.x, g.y]));
      this.#lines = { key, pattern };
    }
    return this.#lines.pattern;
  }

  /** Le calque des biomes en image : refait en entier, ou seulement le rectangle touché. */
  #layerCanvas(rect = null) {
    const a = this.atlas;
    let L = this.#layerImg;
    if (!L || L.cv.width !== a.lw || L.cv.height !== a.lh) {
      const cv = Object.assign(document.createElement("canvas"), { width: a.lw, height: a.lh });
      L = this.#layerImg = { cv, ctx: cv.getContext("2d"), data: new ImageData(a.lw, a.lh) };
      rect = [0, 0, a.lw - 1, a.lh - 1];
    }
    if (rect) {
      const rgb = ATLAS_IDS.map((id) => { const n = Number.parseInt((COLORS[id] ?? "#888888").slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; });
      const [x0, y0, x1, y1] = rect, d = L.data.data;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const k = y * a.lw + x, c = a.layer[k], o = k * 4;
        if (!c) { d[o + 3] = 0; continue; }
        [d[o], d[o + 1], d[o + 2]] = rgb[c]; d[o + 3] = 255;
      }
      L.ctx.putImageData(L.data, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    }
    return L.cv;
  }

  /** Tout le calque est à refaire (détection, pot, annuler…). */
  #invalidate() { const a = this.atlas; this.#layerCanvas([0, 0, a.lw - 1, a.lh - 1]); this.#draw(); }

  /* ---------- Souris ---------- */

  #pointerDown(e) {
    const a = this.atlas;
    if (e.button === 1 || e.button === 2) {
      this.#drag = { pan: true, sx: e.clientX, sy: e.clientY, vx: this.#view.x, vy: this.#view.y };
      return e.preventDefault();
    }
    if (e.button !== 0) return;
    const p = this.#toImage(e), k = a.at(p.x, p.y);
    if (this.tool === "measure") {
      this.measure = !this.measure || this.measure.length === 2 ? [p] : [this.measure[0], p];
      this.#draw();
      return this.render();
    }
    if (this.tool === "move") { this.#drag = { grid: { sx: e.clientX, sy: e.clientY, dx: 0, dy: 0 } }; return; }
    if (VECTOR_TOOLS.includes(this.tool)) return this.#vectorDown(e, p);
    if (this.tool === "select") {
      if (e.shiftKey) {
        // Maj : ajoute la case (ou la retire si elle y est déjà) ; glisser en ajoute d'autres.
        if (this.selected && !this.cells.size) this.#addCell(this.selected);
        this.selected = null;
        const key = this.#addCell(p, true);
        this.#drag = { pick: key ? "add" : "remove" };
      } else {
        this.cells.clear();
        this.selected = a.pixel(p.x, p.y) < 0 ? null : p;
      }
      this.#draw();
      return this.render();
    }
    if (this.tool === "pick") return this.#pick(p);
    const px = a.pixel(p.x, p.y);
    if (px < 0 && this.tool === "fill") return;
    a.pushUndo();
    if (this.tool === "fill") { floodLayer(a.layer, a.lw, a.lh, px % a.lw, Math.floor(px / a.lw), this.paint); this.#changed(); return this.#invalidate(); }
    if (this.tool === "cell") { this.#drag = { cells: new Set() }; return this.#cellAt(p); }
    this.#drag = { paint: p };
    this.#paintAt(p, p);
  }

  #pointerMove(e) {
    const dr = this.#drag;
    if (this.#pen) { this.#hover = this.#toImage(e); if (!dr) this.#draw(); }
    if (this.tool === "brush" || this.tool === "erase") { this.#hover = this.#toImage(e); if (!dr) this.#draw(); }
    if (!dr) return;
    if (dr.pan) { this.#view.x = dr.vx + e.clientX - dr.sx; this.#view.y = dr.vy + e.clientY - dr.sy; return this.#draw(); }
    if (dr.grid) { dr.grid.dx = (e.clientX - dr.grid.sx) / this.#view.s; dr.grid.dy = (e.clientY - dr.grid.sy) / this.#view.s; return this.#draw(); }
    if (dr.paint) { const p = this.#toImage(e); this.#paintAt(dr.paint, p); dr.paint = p; }
    if (dr.cells) this.#cellAt(this.#toImage(e));
    if (dr.pick === "add" && this.#addCell(this.#toImage(e))) { this.#draw(); this.render(); }
  }

  /**
   * Ajoute aux cases choisies celle sous le point (son centre) ; toggle : la retire si elle y est.
   * @returns {string|null}  la clé ajoutée, ou null (hors de la carte, déjà là ou retirée)
   */
  #addCell(p, toggle = false) {
    const a = this.atlas;
    if (a.at(p.x, p.y) < 0) return null;
    const { i, j } = cellAt(a.grid, p.x, p.y), key = `${i},${j}`;
    if (this.cells.has(key)) { if (toggle) this.cells.delete(key); return null; }
    const [x, y] = cellCenter(a.grid, i, j);
    this.cells.set(key, { x, y });
    return key;
  }

  #pointerUp() {
    const dr = this.#drag;
    this.#drag = null;
    if (!dr) return;
    if (dr.grid) {
      const a = this.atlas;
      if (dr.grid.dx || dr.grid.dy) { a.regrid({ ...a.grid, x: a.grid.x + dr.grid.dx, y: a.grid.y + dr.grid.dy }); this.#changed(true); }
      this.#draw();
      return this.render();
    }
    if (dr.paint || dr.cells) this.#changed();
  }

  /**
   * Outils de tracé : un clic ajoute un point, un double-clic (ou Entrée) termine, Échap annule.
   * Effacer : le tracé le plus proche du clic, sinon la zone du dessus qui le contient.
   */
  #vectorDown(e, p) {
    const a = this.atlas;
    if (this.tool === "unline") {
      const tol = 10 / this.#view.s;
      let best = -1, bd = tol;
      a.lines.forEach((l, n) => { const d = lineDistance(smoothLine(l.pts), p.x, p.y).d; if (d < bd) { bd = d; best = n; } });
      if (best >= 0) a.lines.splice(best, 1);
      else {
        const z = a.zones.findLastIndex((zn) => inPoly(zoneShape(zn), p.x, p.y));
        if (z < 0) return;
        a.zones.splice(z, 1);
      }
      this.#changed(); this.#draw(); return this.render();
    }
    if (!this.#pen || this.#pen.kind !== this.tool) this.#pen = { kind: this.tool, pts: [] };
    // Le double-clic final envoie deux pointerdown au même endroit : un seul point.
    const pts = this.#pen.pts, n = pts.length, tol = 4 / this.#view.s;
    if (n && Math.hypot(pts[n - 2] - p.x, pts[n - 1] - p.y) < tol) return;
    pts.push(Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10);
    this.#draw();
  }

  #finishPen() {
    const pen = this.#pen, a = this.atlas;
    this.#pen = null;
    if (!pen) return;
    if (pen.kind === "zone") { if (pen.pts.length >= 6 && this.paint) a.zones.push({ id: vecId(), code: this.paint, pts: pen.pts }); }
    else if (pen.pts.length >= 4) a.lines.push({ id: vecId(), kind: pen.kind, pts: pen.pts });
    this.#changed(); this.#draw(); this.render();
  }

  #keyDown(e) {
    if (!this.#pen || e.target?.closest?.("input, select, textarea")) return;
    if (e.key === "Escape") { this.#pen = null; this.#draw(); e.preventDefault(); e.stopPropagation(); }
    else if (e.key === "Enter") { this.#finishPen(); e.preventDefault(); }
  }

  /** Case entière : la case sous le point prend le biome choisi (une fois par glissé). */
  #cellAt(p) {
    const a = this.atlas, k = a.at(p.x, p.y);
    if (k < 0 || this.#drag.cells.has(k)) return;
    this.#drag.cells.add(k);
    const box = a.fillCell(k, this.paint);
    if (box) { this.#layerCanvas(box); this.#draw(); }
  }

  /** Un trait de pinceau de p à q : des disques assez serrés pour ne pas laisser de trous. */
  #paintAt(p, q) {
    const a = this.atlas, sx = a.lw / a.img[0], r = this.#brushPx() * sx, code = this.tool === "erase" ? 0 : this.paint;
    const n = Math.max(1, Math.ceil((Math.hypot(q.x - p.x, q.y - p.y) * sx) / Math.max(0.5, r / 2)));
    let box = null;
    for (let m = 0; m <= n; m++) {
      const x = (p.x + ((q.x - p.x) * m) / n) * sx, y = (p.y + ((q.y - p.y) * m) / n) * sx;
      const b = paintDisc(a.layer, a.lw, a.lh, x, y, r, code);
      box = box ? [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])] : b;
    }
    if (box[0] <= box[2] && box[1] <= box[3]) this.#layerCanvas(box);
    this.#draw();
  }

  #wheel(e) {
    e.preventDefault();
    const r = this.cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, v = this.#view;
    const s = Math.min(40, Math.max(0.02, v.s * Math.exp(-e.deltaY * 0.0015)));
    this.#view = { s, x: mx - ((mx - v.x) * s) / v.s, y: my - ((my - v.y) * s) / v.s };
    this.#draw();
  }

  /** Pipette : la couleur de l'image sous le curseur devient une règle (pour le biome choisi). */
  async #pick(p) {
    try {
      const { data } = await this.#detectData(), k = this.atlas.pixel(p.x, p.y);
      if (k < 0) return;
      const o = k * 4;
      // Biome deviné d'après la couleur (à corriger dans la liste), comme « Couleurs de l'image ».
      const hex = `#${[0, 1, 2].map((n) => data[o + n].toString(16).padStart(2, "0")).join("")}`;
      this.atlas.rules.push([hex, guessBiome(hex)]);
      this.#changed(); this.render();
    } catch (error) { ui.notifications.error(error.message); }
  }

  /** Enregistre (tout de suite si la grille a changé, sinon un peu après). */
  #changed(now = false) {
    this.#dirty = true;
    if (now) return this.#flush();
    this.#later();
  }
  #later = globalThis.foundry?.utils?.debounce?.(() => this.#flush(), 800) ?? (() => {});
  async #flush() {
    if (!this.#dirty) return;
    this.#dirty = false;
    await this.atlas.save();
  }

  /* ---------- Panneau ---------- */

  async _renderHTML() {
    const root = document.createElement("div");
    root.className = "cad-atlas-root";
    root.innerHTML = `<div class="cad-atlas-view"><canvas></canvas><div class="cad-atlas-msg"></div>
        <div class="cad-atlas-help">${esc(t("CADASTRE.Atlas.Help"))}</div></div>
      <div class="cad-atlas-side cad-atlas">${this.#panel()}</div>`;
    return root;
  }

  _replaceHTML(result, content) {
    const side = content.querySelector(".cad-atlas-side");
    if (side) {
      const next = result.querySelector(".cad-atlas-side"), top = side.scrollTop;
      side.replaceWith(next);
      next.scrollTop = top;
      return;
    }
    content.replaceChildren(result);
    this.#setupView(content);
  }

  #panel() {
    const a = this.atlas, sel = this.selected, g = a.grid;
    const btn = (action, label, { icon, cls = "", data = "" } = {}) => `<button type="button" data-action="${action}" ${data} class="${cls}">${icon ? `<i class="fa-solid ${icon}"></i> ` : ""}${esc(label)}</button>`;
    const tools = PAINT_TOOLS.map((id) => btn("tool", t(`CADASTRE.Atlas.Tools.${id}`), { cls: id === this.tool ? "active" : "", data: `data-tool="${id}"` })).join("");
    const biomes = ATLAS_IDS.map((id, code) => code ? `<button type="button" data-action="biome" data-code="${code}" class="cad-atlas-bio ${code === this.paint ? "active" : ""}"><span style="background:${COLORS[id] ?? "#888"}"></span>${esc(biomeName(code))}</button>` : "").join("");
    const opts = (sel) => ATLAS_IDS.map((id, code) => `<option value="${code}" ${code === sel ? "selected" : ""}>${esc(biomeName(code))}</option>`).join("");
    const rules = a.rules.map(([c, code], n) => `<div class="cad-atlas-rule"><input type="color" name="ruleColor" data-n="${n}" value="${esc(c)}"><select name="ruleBiome" data-n="${n}">${opts(code)}</select><button type="button" data-action="delRule" data-n="${n}">×</button></div>`).join("");
    const m = this.measure, px = m?.length === 2 ? Math.hypot(m[1].x - m[0].x, m[1].y - m[0].y) : 0;
    const num = (name, value, step = "any") => `<input type="number" name="${name}" step="${step}" value="${esc(+Number(value).toFixed(2))}">`;
    let cell = `<p class="cad-note">${esc(t("CADASTRE.Atlas.PickCell"))}</p>`;
    if (this.cells.size) {
      const multi = game.settings.get(MODULE_ID, "atlasMultiPlaces");
      const todo = [...this.cells.keys()].filter((k) => multi || !a.gen[k]?.length).length;
      cell = `<p><b>${esc(t("CADASTRE.Atlas.Cells", { n: this.cells.size }))}</b></p>
        ${todo < this.cells.size ? `<p class="cad-note">${esc(t("CADASTRE.Atlas.CellsDone", { n: this.cells.size - todo }))}</p>` : ""}
        ${this.progress ? `<p class="cad-note">${esc(t("CADASTRE.Atlas.Progress", this.progress))}</p>` : ""}
        <button type="button" data-action="generateCells" class="cad-atlas-go" ${this.busy || !todo ? "disabled" : ""}><i class="fa-solid fa-wand-magic-sparkles"></i> ${esc(t("CADASTRE.Atlas.GenerateCells", { n: todo }))}</button>
        <button type="button" data-action="clearCells" ${this.busy ? "disabled" : ""}><i class="fa-solid fa-xmark"></i> ${esc(t("CADASTRE.Atlas.ClearCells"))}</button>`;
    } else if (sel) {
      const { i, j } = cellAt(g, sel.x, sel.y), places = a.gen[`${i},${j}`] ?? [], multi = game.settings.get(MODULE_ID, "atlasMultiPlaces");
      // Ce qui est peint dans la case : des points tirés sur toute la case.
      const [cx, cy] = cellCenter(g, i, j), mix = {};
      let total = 0;
      for (let u = -1; u <= 1; u += 0.1) for (let w = -1; w <= 1; w += 0.1) {
        const x = cx + u * g.size * 0.6, y = cy + w * g.size * 0.6, o = cellAt(g, x, y);
        if (o.i !== i || o.j !== j) continue;
        const nm = biomeName(a.biomeAt(x, y)); mix[nm] = (mix[nm] ?? 0) + 1; total++;
      }
      cell = `<p><b>${i}·${j}</b> — ${esc(t("CADASTRE.Atlas.Here", { biome: biomeName(a.biomeAt(sel.x, sel.y)) }))}</p>
        <p class="cad-note">${esc(t("CADASTRE.Atlas.InCell"))} ${esc(Object.entries(mix).sort((p, q) => q[1] - p[1]).map(([nm, c]) => `${nm} ${Math.round((100 * c) / total)} %`).join(", "))}</p>
        ${places.map((pl, n) => `<div class="cad-place-row" style="display:flex;gap:4px"><button type="button" data-action="openPlace" data-key="${i},${j}" data-n="${n}" style="flex:1"><i class="fa-solid fa-map"></i> ${esc(game.scenes.get(pl.scene)?.name ?? game.journal.get(pl.entry)?.name ?? t("CADASTRE.Atlas.Deleted"))}</button><button type="button" data-action="deletePlace" data-key="${i},${j}" data-n="${n}" title="${esc(t("CADASTRE.Atlas.DeletePlace"))}" style="flex:0 0 2.2em"${this.busy ? " disabled" : ""}><i class="fa-solid fa-trash"></i></button></div>`).join("")}
        ${this.#regionBlock(i, j)}
        ${!places.length || multi ? `<button type="button" data-action="generate" class="cad-atlas-go" ${this.busy ? "disabled" : ""}><i class="fa-solid fa-wand-magic-sparkles"></i> ${esc(t(places.length ? "CADASTRE.Atlas.GenerateMore" : "CADASTRE.Atlas.Generate"))}</button>` : ""}`;
    }
    const scene = a.scene && game.scenes.get(a.scene);
    return `
      <label class="cad-atlas-row" title="${esc(t("CADASTRE.Atlas.KeyHint"))}">${esc(t("CADASTRE.Atlas.Key"))} <input type="text" name="key" value="${esc(a.key)}"></label>
      <div class="cad-atlas-tools cad-atlas-2">
        ${btn("changeImage", t("CADASTRE.Atlas.ChangeImage"), { icon: "fa-file-image" })}
        ${btn("scene", t(scene ? "CADASTRE.Atlas.OpenScene" : "CADASTRE.Atlas.CreateScene"), { icon: "fa-map", data: `title="${esc(t("CADASTRE.Atlas.SceneHint"))}"` })}
        ${btn("fit", t("CADASTRE.Atlas.Fit"), { icon: "fa-expand" })}
        ${btn("newAtlas", t("CADASTRE.Atlas.New.Button"), { icon: "fa-plus" })}
      </div>

      <h3>${esc(t("CADASTRE.Atlas.Grid.Title"))}</h3>
      <label class="cad-atlas-row">${esc(t("CADASTRE.Atlas.Grid.Type"))} <select name="gridType">${GRID_TYPES.map((id) => `<option value="${id}" ${id === g.type ? "selected" : ""}>${esc(t(`CADASTRE.Atlas.Grid.${id}`))}</option>`).join("")}</select></label>
      <p class="cad-note">${esc(t("CADASTRE.Atlas.Grid.Now", { km: +a.caseKm.toFixed(2), px: +g.size.toFixed(1), cols: a.cols - 2, rows: a.rows - 2 }))}</p>
      ${btn("tool", t("CADASTRE.Atlas.Scale.Measure"), { icon: "fa-ruler", cls: this.tool === "measure" ? "active" : "", data: `data-tool="measure"` })}
      ${this.tool === "measure" ? `<p class="cad-note">${esc(t(px ? "CADASTRE.Atlas.Scale.Measured" : "CADASTRE.Atlas.Scale.Hint", { px: Math.round(px) }))}</p>` : ""}
      ${px ? `<label class="cad-atlas-row">${esc(t("CADASTRE.Atlas.Scale.Km"))} <input type="number" name="scaleKm" min="0.01" step="any" value="${esc(this.scaleKm ?? "")}"></label>
        ${btn("applyScale", t("CADASTRE.Atlas.Scale.Apply"), { cls: "cad-atlas-go" })}` : ""}
      <label class="cad-atlas-row">${esc(t("CADASTRE.Atlas.Scale.Case"))} ${num("caseKm", a.caseKm)}</label>
      <label class="cad-atlas-row">${esc(t("CADASTRE.Atlas.Grid.Size"))} ${num("gridSize", g.size)}</label>
      <label class="cad-atlas-row">${esc(t("CADASTRE.Atlas.Grid.Offset"))} ${num("gridX", g.x)} ${num("gridY", g.y)}</label>
      ${btn("tool", t("CADASTRE.Atlas.Grid.Move"), { icon: "fa-up-down-left-right", cls: this.tool === "move" ? "active" : "", data: `data-tool="move"` })}

      <h3>${esc(t("CADASTRE.Atlas.ToolsTitle"))}</h3>
      <div class="cad-atlas-tools">${tools}${btn("undo", t("CADASTRE.Atlas.Undo"))}${btn("clear", t("CADASTRE.Atlas.Clear"), { icon: "fa-trash" })}</div>
      <h3>${esc(t("CADASTRE.Atlas.TraceTitle"))}</h3>
      <div class="cad-atlas-tools">${VECTOR_TOOLS.map((id) => btn("tool", t(`CADASTRE.Atlas.Tools.${id}`), { cls: id === this.tool ? "active" : "", data: `data-tool="${id}"` })).join("")}</div>
      <div class="cad-atlas-tools">
        ${btn("autoRivers", t("CADASTRE.Atlas.AutoRivers"), { icon: "fa-water", data: `title="${esc(t("CADASTRE.Atlas.AutoRiversHint"))}"` })}
        ${btn("imageRivers", t("CADASTRE.Atlas.ImageRivers"), { icon: "fa-eye-dropper", data: `title="${esc(t("CADASTRE.Atlas.ImageRiversHint"))}"` })}
        ${btn("autoRoads", t("CADASTRE.Atlas.AutoRoads"), { icon: "fa-route", data: `title="${esc(t("CADASTRE.Atlas.AutoRoadsHint"))}"` })}
      </div>
      ${VECTOR_TOOLS.includes(this.tool) ? `<p class="cad-note">${esc(t(this.tool === "unline" ? "CADASTRE.Atlas.UnlineHint" : this.tool === "zone" ? "CADASTRE.Atlas.ZoneHint" : "CADASTRE.Atlas.TraceHint"))}</p>` : ""}
      <label class="cad-atlas-row">${esc(t("CADASTRE.Atlas.Brush"))} <input type="range" name="brushKm" min="0" max="100" value="${Math.round(Math.log(this.brushKm ?? a.caseKm) / Math.log(500) * 100)}"> <span>${esc(+(this.brushKm ?? a.caseKm).toPrecision(2))} km</span></label>
      <div class="cad-atlas-biomes">${biomes}</div>
      <p class="cad-note">${esc(t("CADASTRE.Atlas.RiverHint"))}</p>
      <label class="cad-atlas-row">${esc(t("CADASTRE.Atlas.Opacity"))} <input type="range" name="alpha" min="0" max="100" value="${Math.round(this.alpha * 100)}"></label>

      <h3>${esc(t("CADASTRE.Atlas.DetectTitle"))}</h3>
      <p class="cad-note">${esc(t("CADASTRE.Atlas.DetectHint"))}</p>
      <div class="cad-atlas-row" title="${esc(t("CADASTRE.Atlas.BiomeFileHint"))}">${esc(t("CADASTRE.Atlas.BiomeFile"))}
        ${a.biomeSrc ? `<span class="cad-note" style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(a.biomeSrc.split("/").pop())}</span>${btn("clearBiomeFile", "×")}` : ""}
        ${btn("biomeFile", t(a.biomeSrc ? "CADASTRE.Atlas.BiomeFileChange" : "CADASTRE.Atlas.BiomeFileChoose"), { icon: "fa-file-image" })}</div>
      ${a.biomeSrc ? btn("applyBiomeFile", t("CADASTRE.Atlas.BiomeFileApply"), { icon: "fa-fill-drip", cls: "cad-atlas-go", data: `title="${esc(t("CADASTRE.Atlas.BiomeFileApplyHint"))}"` }) : ""}
      <label class="cad-atlas-row">${esc(t("CADASTRE.Atlas.DetectMode"))} <select name="detectMode">${["pixel", "cell"].map((m) => `<option value="${m}" ${m === a.detectMode ? "selected" : ""}>${esc(t(`CADASTRE.Atlas.DetectModes.${m}`))}</option>`).join("")}</select></label>
      ${a.detectMode === "pixel" ? `<label class="cad-atlas-row" title="${esc(t("CADASTRE.Atlas.SmoothHint"))}">${esc(t("CADASTRE.Atlas.Smooth"))} ${num("smoothKm", a.smoothKm)} km</label>` : ""}
      ${rules}
      <div class="cad-atlas-tools cad-atlas-2">
        ${btn("addRule", t("CADASTRE.Atlas.AddRule"), { icon: "fa-plus", data: `title="${esc(t("CADASTRE.Atlas.AddRuleHint"))}"` })}
        ${btn("defaultRules", t("CADASTRE.Atlas.DefaultRules"), { icon: "fa-palette", data: `title="${esc(t("CADASTRE.Atlas.DefaultRulesHint"))}"` })}
        ${btn("imageRules", t("CADASTRE.Atlas.ImageRules"), { icon: "fa-eye-dropper", data: `title="${esc(t("CADASTRE.Atlas.ImageRulesHint"))}"` })}
        ${btn("guessRules", t("CADASTRE.Atlas.GuessRules"), { icon: "fa-wand-magic-sparkles", data: `title="${esc(t("CADASTRE.Atlas.GuessRulesHint"))}"` })}
      </div>
      <label class="cad-atlas-row">${esc(t("CADASTRE.Atlas.Tolerance"))} <input type="range" name="tol" min="10" max="160" value="${a.tol}"></label>
      ${btn("detect", t("CADASTRE.Atlas.Detect"), { cls: "cad-atlas-go" })}

      <h3>${esc(t("CADASTRE.Atlas.GenTitle"))}</h3>
      <label class="cad-atlas-row">${esc(t("CADASTRE.Atlas.MapSize"))} <input type="number" name="mapW" min="10" max="200" value="${game.settings.get(MODULE_ID, "atlasMapWidth")}"> × <input type="number" name="mapH" min="10" max="200" value="${game.settings.get(MODULE_ID, "atlasMapHeight")}"></label>
      <label class="cad-atlas-row"><input type="checkbox" name="multi" ${game.settings.get(MODULE_ID, "atlasMultiPlaces") ? "checked" : ""}> ${esc(t("CADASTRE.Atlas.Multi"))}</label>

      <h3>${esc(t("CADASTRE.Atlas.CellTitle"))}</h3>
      <div class="cad-atlas-cell">${cell}</div>`;
  }

  async #onChange(el) {
    const a = this.atlas, n = Number(el.dataset.n), v = Number(el.value);
    const regrid = (g) => {
      try { a.regrid({ ...a.grid, ...g }); } catch (error) { ui.notifications.warn(error.message); return this.render(); }
      this.#changed(true); this.#draw(); this.render();
    };
    switch (el.name) {
      // Rayon du pinceau : de 1 à 500 km, sur une échelle logarithmique.
      case "brushKm": this.brushKm = 500 ** (v / 100); this.render(); break;
      case "alpha": this.alpha = v / 100; this.#draw(); break;
      case "scaleKm": this.scaleKm = el.value; break;
      case "gridType": if (GRID_TYPES.includes(el.value)) regrid({ type: el.value }); break;
      case "gridSize": if (v > 1) regrid({ size: v }); break;
      case "gridX": if (Number.isFinite(v)) regrid({ x: v }); break;
      case "gridY": if (Number.isFinite(v)) regrid({ y: v }); break;
      // Même carte, autre taille de case : l'échelle de l'image ne bouge pas.
      case "caseKm": if (v > 0) { const size = (a.grid.size * v) / a.caseKm, old = a.caseKm; a.caseKm = v; regrid({ size }); if (a.grid.size !== size) a.caseKm = old; } break;
      case "tol": a.tol = v; this.#changed(); break;
      case "detectMode": a.detectMode = el.value === "cell" ? "cell" : "pixel"; this.#changed(); this.render(); break;
      case "smoothKm": if (v >= 0) { a.smoothKm = v; this.#changed(); } break;
      case "key": a.key = atlasKey(el.value); el.value = a.key; this.#changed(); break;
      case "ruleColor": a.rules[n][0] = el.value; this.#changed(); break;
      case "ruleBiome": a.rules[n][1] = v; this.#changed(); break;
      case "mapW": await game.settings.set(MODULE_ID, "atlasMapWidth", v); break;
      case "mapH": await game.settings.set(MODULE_ID, "atlasMapHeight", v); break;
      case "multi": await game.settings.set(MODULE_ID, "atlasMultiPlaces", el.checked); this.render(); break;
    }
  }

  async close(options) {
    window.removeEventListener("pointerup", this.#up);
    window.removeEventListener("keydown", this.#key);
    this.#ro?.disconnect();
    if (this.#frame) cancelAnimationFrame(this.#frame);
    await this.#flush();
    if (AtlasApp.instance === this) AtlasApp.instance = null;
    return super.close(options);
  }

  /* ---------- Actions ---------- */

  static #onTool(event, target) {
    this.tool = target.dataset.tool;
    if (this.#pen && this.#pen.kind !== this.tool) this.#pen = null;
    if (this.tool !== "measure") this.measure = null;
    this.#draw();
    this.render();
  }
  /** Choisir un biome, c'est vouloir peindre : on reprend le pinceau (sauf avec le pot). */
  static #onBiome(event, target) {
    this.paint = Number(target.dataset.code);
    if (this.tool !== "fill" && this.tool !== "cell" && this.tool !== "zone") { this.tool = "brush"; this.measure = null; this.#draw(); }
    this.render();
  }
  static #onDelRule(event, target) { this.atlas.rules.splice(Number(target.dataset.n), 1); this.#changed(); this.render(); }

  /** Une règle de plus pour le biome choisi, à sa couleur de l'Atlas (à changer ensuite). */
  static #onAddRule() {
    this.atlas.rules.push([COLORS[ATLAS_IDS[this.paint]] ?? "#888888", this.paint]);
    this.#changed(); this.render();
  }

  /**
   * Couleurs de l'image : ses couleurs principales deviennent des règles, chacune avec le biome
   * deviné (à corriger dans la liste). Une couleur déjà couverte par une règle n'est pas ajoutée.
   */
  static async #onImageRules() {
    const a = this.atlas;
    let colors;
    try { colors = dominantColors((await this.#detectData()).data); } catch (error) { return ui.notifications.warn(error.message); }
    const near = (h) => a.rules.some(([r]) => { const p = hexRGB(r), q = hexRGB(h); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 18; });
    const add = colors.filter((c) => !near(c.hex)).map((c) => [c.hex, guessBiome(c.hex)]);
    a.rules.push(...add);
    ui.notifications.info(t("CADASTRE.Atlas.ImageRulesAdded", { n: add.length }));
    this.#changed(); this.render();
  }

  /** Rivières inventées (les automatiques d'avant sont remplacées). */
  static #onAutoRivers() {
    const a = this.atlas;
    const n = a.autoRivers();
    ui.notifications.info(t("CADASTRE.Atlas.AutoRiversDone", { n }));
    this.#changed(); this.#draw(); this.render();
  }

  /** Rivières dessinées sur l'image, d'après les couleurs d'eau et de rivière de la détection. */
  static async #onImageRivers() {
    let n;
    try { n = this.atlas.detectRivers(await this.#detectData()); } catch (error) { return ui.notifications.warn(error.message); }
    ui.notifications.info(t("CADASTRE.Atlas.ImageRiversDone", { n }));
    this.#changed(); this.#draw(); this.render();
  }

  /** Chemins inventés entre les cases choisies (Maj+clic), sinon entre tous les lieux générés. */
  static #onAutoRoads() {
    const a = this.atlas;
    let pts = [...this.cells.values()].map((c) => [c.x, c.y]);
    if (pts.length < 2) {
      pts = [];
      for (const [key, places] of Object.entries(a.gen)) {
        const [i, j] = key.split(",").map(Number), c = cellCenter(a.grid, i, j);
        for (const pl of places) pts.push([pl.x ?? c[0], pl.y ?? c[1]]);
      }
    }
    if (pts.length < 2) return ui.notifications.warn(t("CADASTRE.Atlas.AutoRoadsNone"));
    const n = a.autoRoads(pts);
    ui.notifications.info(t("CADASTRE.Atlas.AutoRoadsDone", { n }));
    this.#changed(); this.#draw(); this.render();
  }

  /** Deviner les biomes : chaque règle reprend le biome deviné d'après sa couleur. */
  static #onGuessRules() {
    const a = this.atlas;
    let n = 0;
    for (const r of a.rules) { const code = guessBiome(r[0]); if (code !== r[1]) { r[1] = code; n++; } }
    ui.notifications.info(t("CADASTRE.Atlas.GuessRulesDone", { n }));
    this.#changed(); this.render();
  }

  /** Couleurs de départ des biomes qui n'ont encore aucune règle (les règles existantes restent). */
  static #onDefaultRules() {
    const a = this.atlas, have = new Set(a.rules.map(([, code]) => code));
    const add = DEFAULT_RULES.filter(([, code]) => !have.has(code));
    a.rules.push(...add.map((r) => [...r]));
    ui.notifications.info(t("CADASTRE.Atlas.DefaultRulesAdded", { n: add.length }));
    this.#changed(); this.render();
  }

  /** Échelle : la distance mesurée fait scaleKm ; une case fait caseKm. */
  static #onApplyScale() {
    const m = this.measure, px = Math.hypot(m[1].x - m[0].x, m[1].y - m[0].y), km = Number(this.scaleKm);
    if (!(km > 0) || !(px > 0)) return ui.notifications.warn(t("CADASTRE.Atlas.Scale.Bad"));
    try { this.atlas.regrid({ ...this.atlas.grid, size: sizeFromMeasure(px, km, this.atlas.caseKm) }); } catch (error) { return ui.notifications.warn(error.message); }
    this.measure = null; this.tool = "brush";
    this.#changed(true); this.#draw(); this.render();
  }

  static #onChangeImage() {
    filePicker(this.atlas.src, async (path) => { this.atlas.src = path; this.#changed(true); await this.#loadImage(); });
  }

  /** Image des biomes : choisie ou envoyée depuis l'ordinateur ; la détection la lit à la place de la carte. */
  static #onBiomeFile() {
    filePicker(this.atlas.biomeSrc || this.atlas.src, (path) => { this.atlas.biomeSrc = path; this.#biomePixels = null; this.#changed(true); this.render(); });
  }

  /** Appliquer le fichier des biomes : ses couleurs donnent les biomes directement (sans la détection). */
  static async #onApplyBiomeFile() {
    try { this.atlas.applyBiomeFile(await this.#detectData()); } catch (error) { return ui.notifications.error(error.message); }
    ui.notifications.info(t("CADASTRE.Atlas.BiomeFileApplied"));
    this.#changed(true); this.#invalidate();
  }

  static #onClearBiomeFile() {
    this.atlas.biomeSrc = ""; this.#biomePixels = null;
    this.#changed(true); this.render();
  }

  static async #onScene() {
    const a = this.atlas;
    let scene = a.scene && game.scenes.get(a.scene);
    try {
      if (!scene) { scene = await a.createScene(); ui.notifications.info(t("CADASTRE.Atlas.SceneCreated", { name: scene.name })); this.render(); }
      else scene.view();
    } catch (error) { ui.notifications.error(error.message); }
  }

  static async #onDetect() {
    try {
      this.atlas.detect(await this.#detectData());
      this.#changed(true);
      this.#invalidate();
    } catch (error) {
      ui.notifications.error(error.message);
    }
  }

  /** Efface tous les biomes peints (Annuler les remet). */
  static #onClear() {
    const a = this.atlas;
    if (!a.layer.some((c) => c)) return;
    a.pushUndo();
    a.layer.fill(0);
    this.#changed(); this.#invalidate();
  }

  static #onUndo() {
    const prev = this.atlas.undo.pop();
    if (!prev) return;
    this.atlas.layer = prev;
    this.#changed(); this.#invalidate();
  }

  static async #onGenerate() {
    const sel = this.selected;
    if (!sel || this.busy) return;
    this.busy = true; this.render();
    try {
      const scene = await this.atlas.generate(sel.x, sel.y);
      ui.notifications.info(t("CADASTRE.Atlas.Generated", { name: scene.name }));
    } catch (error) {
      ui.notifications.error(error.message);
    } finally {
      this.busy = false;
      this.#draw();
      this.render();
    }
  }

  /**
   * Génère un lieu au centre de chaque case choisie, l'une après l'autre. Les cases qui ont déjà
   * un lieu sont passées (sauf avec « Plusieurs lieux par case »), comme celles d'eau ou sans biome.
   */
  static async #onGenerateCells() {
    if (this.busy || !this.cells.size) return;
    const multi = game.settings.get(MODULE_ID, "atlasMultiPlaces");
    const todo = [...this.cells].filter(([k]) => multi || !this.atlas.gen[k]?.length);
    this.busy = true;
    let done = 0, skipped = 0;
    try {
      for (const [key, c] of todo) {
        this.progress = { done: done + skipped + 1, total: todo.length };
        this.render();
        try { await this.atlas.generate(c.x, c.y); done++; this.cells.delete(key); }
        catch (error) { skipped++; console.warn(`Cadastre | Atlas ${key} :`, error.message); }
        this.#draw();
      }
      ui.notifications.info(t("CADASTRE.Atlas.CellsGenerated", { done, skipped }));
    } finally {
      this.busy = false;
      this.progress = null;
      this.#draw();
      this.render();
    }
  }

  /** Scène d'une case entière : créée (ou refaite à l'échelle actuelle de l'atlas), puis ouverte. */
  static async #onGenerateRegion(event, target) {
    if (this.busy) return;
    const [i, j] = target.dataset.key.split(",").map(Number);
    this.busy = true; this.render();
    try {
      const scene = await this.atlas.generateRegion(i, j, { full: target.dataset.full === "1" });
      ui.notifications.info(t("CADASTRE.Atlas.Generated", { name: scene.name }));
      // Préchargée chez tous les joueurs connectés : quand le MJ l'active, l'image est déjà là.
      try { await game.scenes.preload(scene.id, true); } catch (error) { console.warn("Cadastre | préchargement", error); }
      scene.view();
    } catch (error) {
      ui.notifications.error(error.message);
    } finally {
      this.busy = false;
      this.render();
    }
  }

  static #onClearCells() {
    this.cells.clear();
    this.#draw();
    this.render();
  }

  static #onOpenRegion(event, target) {
    game.scenes.get(this.atlas.regions[target.dataset.key]?.scene)?.view();
  }

  /** Supprime un lieu de l'atlas ; au choix, sa scène et sa carte avec. */
  static async #onDeletePlace(event, target) {
    const key = target.dataset.key, n = Number(target.dataset.n), places = this.atlas.gen[key];
    const place = places?.[n];
    if (!place) return;
    const scene = game.scenes.get(place.scene), entry = game.journal.get(place.entry);
    const name = scene?.name ?? entry?.name ?? t("CADASTRE.Atlas.Deleted");
    const res = await foundry.applications.api.DialogV2.wait({
      window: { title: t("CADASTRE.Atlas.DeletePlace"), icon: "fa-solid fa-trash" },
      content: `<p>${esc(t("CADASTRE.Atlas.DeletePlaceAsk", { name }))}</p>`,
      buttons: [
        { action: "all", label: t("CADASTRE.Atlas.DeletePlaceAll"), icon: "fa-solid fa-trash", default: true },
        { action: "atlas", label: t("CADASTRE.Atlas.DeletePlaceAtlas"), icon: "fa-solid fa-map-pin" },
        { action: "cancel", label: t("Cancel"), icon: "fa-solid fa-xmark" }
      ],
      rejectClose: false
    });
    if (res !== "all" && res !== "atlas") return;
    places.splice(n, 1);
    if (!places.length) delete this.atlas.gen[key];
    await this.atlas.save();
    if (res === "all") {
      // La scène peut être partagée avec une scène de case : seulement si aucune autre entrée ne la garde.
      const used = (id) => Object.values(this.atlas.gen).some((l) => l.some((p) => p.scene === id || p.entry === id))
        || Object.values(this.atlas.regions ?? {}).some((r) => r.scene === id || r.entry === id);
      try {
        if (scene && !used(scene.id)) await scene.delete();
        if (entry && !used(entry.id)) await entry.delete();
      } catch (error) {
        ui.notifications.error(error.message);
      }
    }
    ui.notifications.info(t("CADASTRE.Atlas.PlaceDeleted", { name }));
    this.render();
  }

  /** Ouvre la scène d'un lieu ; un lieu reçu d'un autre monde n'a que sa carte : on l'exporte d'abord. */
  static async #onOpenPlace(event, target) {
    const place = this.atlas.gen[target.dataset.key]?.[Number(target.dataset.n)];
    let scene = game.scenes.get(place?.scene);
    const entry = game.journal.get(place?.entry);
    if (!scene && entry) {
      const map = readMap(entry);
      ({ scene } = await exportMap(map, { sourceId: entry.id }));
      map.sceneId = scene.id;
      await saveMap(entry, map);
      place.scene = scene.id;
      await this.atlas.save();
    }
    scene?.view();
  }
}

export function registerAtlas() {
  game.settings.register(MODULE_ID, "atlasMapWidth", { scope: "world", config: false, type: Number, default: 40 });
  game.settings.register(MODULE_ID, "atlasMapHeight", { scope: "world", config: false, type: Number, default: 30 });
  game.settings.register(MODULE_ID, "atlasMultiPlaces", { scope: "world", config: false, type: Boolean, default: false });
}
