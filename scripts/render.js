/**
 * Rendu SVG d'une carte. Le même rendu sert à l'éditeur et à l'image exportée.
 * Coordonnées SVG en cases : une case = 1 unité.
 */
import { withoutCast } from "./depth.js";
import { renderCliffs } from "./cliff.js";
import { TERRAINS, PROP_BY_ID, mulberry32, BIOME_SOILS } from "./catalog.js";
import { groundTile } from "./ground-tiles.js";
import { wallPoints, doorEnds } from "./model.js";
import { flattenNodes } from "./curves.js";
import * as poly from "./poly.js";
import { isAssetKey } from "./library.js";
import { TREE_BY_TYPE, plantOrder } from "./trees.js";
import { cutIntervals, polylineLength } from "./curves.js";
import { laidFloors } from "./floors.js";
import { abandoned, breach, ivy } from "./finish/overgrowth.js";
import { firePlaces, glows } from "./hearth.js";
import { fire } from "./finish/effects.js";
import { pick, rng, shade as tint, path as polyD, hand, line as inkLine } from "./finish/ink.js";
import { finishGround, finishMarks, finishTop, renderSea, renderRoofs, effectDefs } from "./finish/index.js";
import { WORKS, outerSide } from "./finish/works.js";
import { paving } from "./finish/floor.js";
import { wearPattern, COBBLE } from "./finish/tiles.js";
import { renderTrenches, renderWires, styledWall } from "./trench.js";

const COLORS = {
  wallOutline: "#141210",
  wallBody: "#3d3833",
  wallTop: "#6b645b",
  doorWood: "#7a5230",
  doorEdge: "#2d1b0d",
  secretMark: "#b06cff",
  grid: "#ffffff"
};

/** Largeur du fondu entre deux sols, en cases. */
export const FEATHER = 0.22;

const f3 = (n) => Math.round(n * 1000) / 1000;

/** Anneaux → attribut d de chemin. */
export function ringsPath(rings) {
  let d = "";
  for (const r of rings ?? []) {
    if (r.length < 6) continue;
    d += `M${r[0]} ${r[1]}`;
    for (let k = 2; k + 1 < r.length; k += 2) d += `L${r[k]} ${r[k + 1]}`;
    d += "Z";
  }
  return d;
}

/** Polyligne → attribut d. */
export const polylinePath = (pts) => pts.length
  ? `M${f3(pts[0][0])} ${f3(pts[0][1])}` + pts.slice(1).map(([x, y]) => `L${f3(x)} ${f3(y)}`).join("")
  : "";

const attr = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/**
 * URL d'une image d'asset, par défaut : le chemin tel quel, encodé une seule fois
 * (les packs ont souvent des espaces dans leurs noms de fichiers).
 */
export function defaultResolve(src) {
  if (/^(data:|blob:)/i.test(src)) return src;
  try { return encodeURI(decodeURI(src)); } catch { return encodeURI(src); }
}

/** Identifiant SVG sûr d'un motif de sol (les clés d'assets contiennent « : »). */
const safeKey = (key) => String(key).replace(/[^\w-]/g, "_");
export const terrainPatternId = (prefix, key) => `${prefix}-t-${safeKey(key)}`;
export const terrainFill = (prefix, key) => `url(#${terrainPatternId(prefix, key)})`;

/** Sols de la carte dans l'ordre de dessin : catalogue intégré, puis textures de bibliothèque. */
export function terrainList(map) {
  const out = TERRAINS.map((t) => ({ key: t.id, def: t }));
  for (const [id, a] of Object.entries(map.assets ?? {})) {
    if (a.kind === "texture") out.push({ key: `asset:${id}`, def: a });
  }
  return out;
}

const region = (map) => `x="-2" y="-2" width="${map.width + 4}" height="${map.height + 4}"`;

/**
 * <defs> : motifs de sol et filtres.
 * @param {(src:string)=>string} [resolve]  URL d'une image d'asset
 */
export function renderDefs(map, prefix = "cad", resolve = defaultResolve, groundPpc = undefined) {
  const r = `filterUnits="userSpaceOnUse" ${region(map)}`;
  let out = "<defs>";
  for (const { key, def: t } of terrainList(map)) {
    const id = terrainPatternId(prefix, key);
    out += isAssetKey(key)
      ? `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${t.w}" height="${t.h}">`
        + `<image href="${attr(resolve(t.src))}" width="${t.w}" height="${t.h}" preserveAspectRatio="none"/></pattern>`
      : t.ground && groundTile(t.ground, groundPpc)
        ? `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${t.w}" height="${t.h}">`
          + `<image href="${groundTile(t.ground, groundPpc)}" width="${t.w}" height="${t.h}" preserveAspectRatio="none"/></pattern>`
        : `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${t.w}" height="${t.h}">`
          + `<rect width="${t.w}" height="${t.h}" fill="${t.base}"/>${t.pattern}</pattern>`;
    // Seconde couche d'un sol (les brins de l'herbe), avec son propre motif, posée sur la première.
    if (t.overlay) {
      out += `<pattern id="${id}-o" patternUnits="userSpaceOnUse" width="${t.overlay.w}" height="${t.overlay.h}">${t.overlay.pattern}</pattern>`;
    }
  }
  out += `<filter id="${prefix}-blur" ${r}><feGaussianBlur stdDeviation="0.13"/></filter>`;
  out += `<filter id="${prefix}-feather" ${r}><feGaussianBlur stdDeviation="${f3(FEATHER / 2.5)}"/></filter>`;
  out += `<clipPath id="${prefix}-clip"><rect width="${map.width}" height="${map.height}"/></clipPath>`;
  out += `<filter id="${prefix}-drop" ${r}><feDropShadow dx="0.04" dy="0.06" stdDeviation="0.04" flood-color="#000" flood-opacity="0.55"/></filter>`;
  // Bord d'un chemin de terre : rongé par un bruit, puis fondu.
  out += `<filter id="${prefix}-worn" ${r} primitiveUnits="userSpaceOnUse"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" seed="12" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="0.75" xChannelSelector="R" yChannelSelector="G"/><feGaussianBlur stdDeviation="0.075"/></filter>`;
  out += wearPattern(`${prefix}-wear`);
  return out + "</defs>" + effectDefs(prefix);
}

/**
 * Sols. Premier passage : chaque sol net, sans trou entre voisins. Second passage :
 * les sols naturels (herbe, terre, eau) sont redessinés un peu plus larges avec un bord
 * fondu qui déborde sur leurs voisins (l'herbe qui mange la terre). Les sols construits
 * (dalles, plancher, pavés) gardent un bord net.
 */
/** Sols usés par grandes taches, qui cassent la répétition de leur motif. */
const WORN = new Set(["cobble", "dirt", "wheat"]);
/** `cliffs` : false pour dessiner les falaises à part (l'éditeur ne les refait que si elles changent). */
export function renderTerrains(map, prefix = "cad", { feather = true, cliffs: withCliffs = true } = {}) {
  // Biome de la carte : son sol couvre toute la carte, sous les sols peints.
  const soil = map.biome && BIOME_SOILS[map.biome.id];
  let base = soil ? `<rect width="${map.width}" height="${map.height}" fill="${terrainFill(prefix, soil)}"/>` : "", soft = "", worn = "";
  for (const { key, def: t } of terrainList(map)) {
    const d = ringsPath(map.terrains[key]);
    if (!d) continue;
    const fill = terrainFill(prefix, key);
    const over = t.overlay ? `url(#${terrainPatternId(prefix, key)}-o)` : null;
    base += `<path d="${d}" fill="${fill}"/>`;
    if (over) base += `<path d="${d}" fill="${over}"/>`;
    if (WORN.has(key)) worn += `<path d="${d}" fill="url(#${prefix}-wear)"${key === "wheat" ? ' opacity="0.45"' : ""}/>`;
    if (!feather || !t.soft) continue;
    const mask = `${prefix}-m-${safeKey(key)}`;
    soft += `<mask id="${mask}" maskUnits="userSpaceOnUse" ${region(map)}>`
      + `<path d="${d}" fill="#fff" stroke="#fff" stroke-width="${FEATHER}" stroke-linejoin="round" filter="url(#${prefix}-feather)"/></mask>`
      + `<g mask="url(#${mask})"><path d="${d}" fill="${fill}" stroke="${fill}" stroke-width="${FEATHER * 2}" stroke-linejoin="round"/>`
      + (over ? `<path d="${d}" fill="${over}" stroke="${over}" stroke-width="${FEATHER * 2}" stroke-linejoin="round"/>` : "")
      + `</g>`;
  }
  // Pièces tournées : planches et dalles suivent leurs murs. Un motif par pièce, qui reprend l'image du motif de la carte.
  let turns = "";
  for (const { key, rings, frame: q } of laidFloors(map)) {
    const id = `${terrainPatternId(prefix, key)}-${safeKey(q.id)}`;
    if (q.a) turns += `<pattern id="${id}" href="#${terrainPatternId(prefix, key)}" patternTransform="translate(${q.x} ${q.y}) rotate(${q.a})"/>`;
    base += `<path d="${ringsPath(rings)}" fill="${q.a ? `url(#${id})` : terrainFill(prefix, key)}"/>`;
  }
  if (turns) base = `<defs>${turns}</defs>${base}`;
  // Falaises par-dessus les sols. Les bords fondus ne débordent pas hors de la carte.
  const cliffs = withCliffs ? renderCliffs(map) : "";
  return base || soft || cliffs ? `<g clip-path="url(#${prefix}-clip)">${base}${soft}${worn}${cliffs}</g>` : "";
}

/* -------------------------------------------- */
/*  Eau                                         */
/* -------------------------------------------- */

const WATER = {
  deep: "#1d6f7c",
  shallow: "#36b8b0",
  rim: "#8fe6d8",
  bank: "#7a4a35",
  bankDark: "#5a3426",
  ink: "#1a1411"
};

/** Zone d'eau de la carte : sol « eau » et chemins d'eau (rivières tracées). */
export function waterRings(map) {
  let rings = map.terrains?.water ?? [];
  for (const q of map.paths ?? []) {
    if (q.terrain !== "water") continue;
    const pts = flattenNodes(q.nodes, q.closed, 0.02);
    rings = poly.union(rings, poly.strokeRings(q.closed ? [...pts, pts[0]] : pts, q.width / 2));
  }
  return rings;
}

/** Taille du motif du fond de rivière (cases). */
export const RIVERBED = 4;

/** Fond de rivière : galets aux contours arrondis, motif qui se raccorde (4 × 4 cases). */
export function riverbedPattern(id) {
  const n = 5, size = RIVERBED, cell = size / n;
  const rand = mulberry32(1234);
  const jit = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) jit.push([(rand() - 0.5) * cell * 0.55, (rand() - 0.5) * cell * 0.55]);
  const pt = (i, j) => {
    const [dx, dy] = jit[((j % n + n) % n) * n + ((i % n + n) % n)];
    return [f3(i * cell + dx), f3(j * cell + dy)];
  };
  let d = "";
  // Une rangée de plus de chaque côté : les galets coupés par le bord du motif se raccordent.
  for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) {
    const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), e = pt(i, j + 1);
    // Galet : quadrilatère irrégulier un peu rétréci, coins arrondis par le trait.
    const cx = (a[0] + b[0] + c[0] + e[0]) / 4, cy = (a[1] + b[1] + c[1] + e[1]) / 4;
    const k = 0.84;
    const q = [a, b, c, e].map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
    // Galet arrondi : courbes qui passent par le milieu des côtés, coins comme points de contrôle.
    const mid = (u, v) => [f3((u[0] + v[0]) / 2), f3((u[1] + v[1]) / 2)];
    const m = [mid(q[0], q[1]), mid(q[1], q[2]), mid(q[2], q[3]), mid(q[3], q[0])];
    d += `M${m[3][0]} ${m[3][1]}`;
    for (let t = 0; t < 4; t++) d += `Q${f3(q[t][0])} ${f3(q[t][1])} ${m[t][0]} ${m[t][1]}`;
    d += "Z";
  }
  let sparkles = "";
  for (let i = 0; i < 10; i++) sparkles += `<circle cx="${f3(rand() * size)}" cy="${f3(rand() * size)}" r="${f3(0.015 + rand() * 0.02)}" fill="#e8fffb"/>`;
  return `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${size}" height="${size}">`
    + `<path data-z="+0.07~0" d="${d}" fill="#000" fill-opacity="0.06" stroke="#9be8df" stroke-opacity="0.1" stroke-width="0.03"/>`
    + `<g opacity="0.55">${sparkles}</g></pattern>`;
}

/**
 * Eau peinte : fond profond, eau claire le long des rives (dégradé flou), galets du fond,
 * reflet sur le bord, berge de terre et trait d'encre autour.
 */
/** Bord de l'eau d'un marais : vase sombre fondue dans une eau sombre. */
const MARSH_BANK = { bankDark: "#2e2816", mud: "#3a3420", deep: "#0f2620", shallow: "#2c4234" };

export function renderWater(map, prefix = "cad") {
  const rings = waterRings(map);
  const marsh = map.biome?.id === "marsh";
  const bank = WATER.bank, bankDark = WATER.bankDark, bw = 0.56;
  const d = ringsPath(rings);
  if (!d) return "";
  // Traits de berge : sans les bords posés sur le bord de la carte, où l'eau continue.
  const e = bankPath(rings, map.width, map.height) || "M0 0";
  const r = `filterUnits="userSpaceOnUse" ${region(map)}`;
  const id = (k) => `${prefix}-w${k}`;
  const round = `stroke-linejoin="round" stroke-linecap="round" fill="none"`;
  // Plages et falaises : pas de berge de terre ni de trait d'encre, la vague fait le bord.
  const coast = ringsPath([...(map.terrains?.sand ?? []), ...(map.terrains?.rock ?? [])]);
  const mask = coast ? ` mask="url(#${id("coast")})"` : "";
  return `<defs>`
      + (coast ? `<mask id="${id("coast")}" maskUnits="userSpaceOnUse" ${region(map)}><rect ${region(map)} fill="#fff"/><path d="${coast}" fill="#000" stroke="#000" stroke-width="0.5"/></mask>` : "")
      + `<clipPath id="${id("clip")}"><path d="${d}"/></clipPath>`
      + `<filter id="${id("soft")}" ${r}><feGaussianBlur stdDeviation="0.3"/></filter>`
      + `<filter id="${id("rimblur")}" ${r}><feGaussianBlur stdDeviation="0.05"/></filter>`
      // Berge irrégulière : le bord est déplacé par un bruit fin, comme tracé à la main.
      + `<filter id="${id("rough")}" ${r} primitiveUnits="userSpaceOnUse">`
        + `<feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="2" seed="7"/>`
        + `<feDisplacementMap in="SourceGraphic" scale="0.22" xChannelSelector="R" yChannelSelector="G"/></filter>`
      + riverbedPattern(id("bed"))
    + `</defs>`
    + (marsh ? marshEdge() : `<g clip-path="url(#${prefix}-clip)">`
    // Berge : bande de terre cerclée d'encre côté rive, plus sombre près de l'eau.
    + `<g${mask}><g filter="url(#${id("rough")})">`
      + `<path d="${e}" stroke="${WATER.ink}" stroke-width="${bw + 0.1}" ${round}/>`
      + `<path d="${e}" stroke="${bank}" stroke-width="${bw}" ${round}/>`
      + `<path d="${e}" stroke="${bankDark}" stroke-width="0.22" ${round}/>`
    + `</g></g>`
    + `<g clip-path="url(#${id("clip")})">`
      + `<path d="${d}" fill="${WATER.deep}"/>`
      + `<path d="${d}" fill="url(#${id("bed")})"/>`
      + `<path d="${e}" stroke="${WATER.shallow}" stroke-width="1.5" stroke-opacity="0.9" ${round} filter="url(#${id("soft")})"/>`
      + `<path d="${e}" stroke="${WATER.rim}" stroke-width="0.32" stroke-opacity="0.75" ${round} filter="url(#${id("rimblur")})"/>`
    + `</g>`
    + `<path d="${e}" stroke="${WATER.ink}" stroke-width="0.04" stroke-opacity="0.7" ${round}${mask}/>`
    + `</g>`);

  /**
   * Marais : pas de berge ni de trait d'encre. La vase s'assombrit vers l'eau (ombre floue des deux
   * côtés du bord), puis l'eau commence par une vase noyée qui fond dans l'eau profonde ; l'eau
   * animée devient transparente contre le bord (uMarsh) et laisse voir ce fondu.
   */
  function marshEdge() {
    return `<defs><filter id="${id("fade")}" ${r}><feGaussianBlur stdDeviation="0.35"/></filter></defs>`
      + `<g clip-path="url(#${prefix}-clip)">`
      + `<path d="${e}" stroke="${MARSH_BANK.bankDark}" stroke-width="1.1" stroke-opacity="0.45" ${round} filter="url(#${id("fade")})"/>`
      + `<g clip-path="url(#${id("clip")})">`
        + `<path d="${d}" fill="${MARSH_BANK.deep}"/><path d="${d}" fill="url(#${id("bed")})"/>`
        + `<path d="${e}" stroke="${MARSH_BANK.shallow}" stroke-width="2.4" stroke-opacity="0.9" ${round} filter="url(#${id("soft")})"/>`
        + `<path d="${e}" stroke="${MARSH_BANK.mud}" stroke-width="1.2" stroke-opacity="0.95" ${round} filter="url(#${id("fade")})"/>`
      + `</g></g>`;
  }
}

/** Contours de l'eau en traits ouverts, sans les bords qui longent le bord de la carte. */
function bankPath(rings, w, h) {
  const edge = (x, y) => [x <= 1e-3 ? 1 : x >= w - 1e-3 ? 2 : 0, y <= 1e-3 ? 1 : y >= h - 1e-3 ? 2 : 0];
  let out = "";
  for (const r of rings) {
    const n = r.length / 2;
    if (n < 2) continue;
    // Départ juste après un bord de carte, s'il y en a un, pour ne pas couper un trait en deux.
    const border = (k) => {
      const q = (k + 1) % n, [a1, a2] = edge(r[k * 2], r[k * 2 + 1]), [b1, b2] = edge(r[q * 2], r[q * 2 + 1]);
      return (a1 && a1 === b1) || (a2 && a2 === b2);
    };
    let s0 = 0;
    for (let k = 0; k < n; k++) if (border(k)) { s0 = (k + 1) % n; break; }
    let pen = false;
    for (let t = 0; t < n; t++) {
      const k = (s0 + t) % n, q = (k + 1) % n;
      if (border(k)) { pen = false; continue; }
      if (!pen) { out += `M${f3(r[k * 2])} ${f3(r[k * 2 + 1])}`; pen = true; }
      out += `L${f3(r[q * 2])} ${f3(r[q * 2 + 1])}`;
    }
  }
  return out;
}

/**
 * Chemins : bande texturée le long de la courbe, bordure de chaque côté (un trait plus
 * large dessous), ombre douce. Les textures restent fixes sur la carte : elles ne suivent
 * pas la courbe, comme des pavés posés sur le sol.
 */
export function renderPaths(map, prefix = "cad") {
  let shadow = "", body = "";
  const worn = new Map();
  for (const q of map.paths ?? []) {
    if (q.terrain === "water" || q.trench || q.wire) continue; // dessinés avec l'eau, par trench.js
    const pts = flattenNodes(q.nodes, q.closed, 0.01);
    if (pts.length < 2) continue;
    const d = polylinePath(q.closed ? [...pts, pts[0]] : pts) + (q.closed ? "Z" : "");
    if (q.planks) {
      const art = plankBridge(q, pts);
      shadow += art.shadow; body += art.body;
      continue;
    }
    const outer = q.width + (q.edge ? 2 * q.edgeWidth : 0);
    const cap = `stroke-linecap="${q.terrain === "cobble" ? "butt" : "round"}" stroke-linejoin="round" fill="none"`;
    // Chemin de terre : fondu dans le sol, bord rongé par l'herbe, ornières au milieu.
    if (q.terrain === "dirt" && !q.edge) {
      const g = worn.get(q.terrain) ?? { mask: "", ruts: "" };
      g.mask += `<path data-path="${q.id}" d="${d}" stroke="#fff" stroke-width="${f3(q.width)}" ${cap}/>`;
      if (q.width > 1.2) for (const s of [-1, 1]) g.ruts += side(pts, s * Math.min(0.62, q.width * 0.24), idSeed(q.id));
      worn.set(q.terrain, g);
      continue;
    }
    shadow += `<path d="${d}" stroke="#000" stroke-opacity="0.35" stroke-width="${f3(outer + 0.12)}" ${cap}/>`;
    if (q.edge) {
      body += `<path d="${d}" stroke="${terrainFill(prefix, q.edge)}" stroke-width="${f3(outer)}" ${cap}/>`;
      body += `<path d="${d}" stroke="#000" stroke-opacity="0.45" stroke-width="${f3(q.width + 0.06)}" ${cap}/>`;
    }
    body += `<path data-path="${q.id}" d="${d}" stroke="${terrainFill(prefix, q.terrain)}" stroke-width="${f3(q.width)}" ${cap}/>`;
    if (q.terrain === "cobble") body += pavedPath(q, pts);
  }
  let earth = "";
  for (const [key, g] of worn) {
    const id = `${prefix}-pm-${key}`;
    earth += `<mask id="${id}" maskUnits="userSpaceOnUse" ${region(map)}><g filter="url(#${prefix}-worn)">${g.mask}</g></mask>`
      + `<g mask="url(#${id})"><rect width="${map.width}" height="${map.height}" fill="${terrainFill(prefix, key)}"/><rect width="${map.width}" height="${map.height}" fill="url(#${prefix}-wear)"/>`
      + `<path d="${g.ruts}" fill="none" stroke="#3a2616" stroke-opacity="0.17" stroke-width="0.26" stroke-linejoin="round" stroke-linecap="round"/><path d="${g.ruts}" transform="translate(0.09 0.11)" fill="none" stroke="#e2c394" stroke-opacity="0.09" stroke-width="0.07"/></g>`;
  }
  // Du plus bas au plus haut : cratères et gravats, tranchées, chemins et passerelles, barbelés.
  const flats = renderFlats(map), trenches = renderTrenches(map, prefix), wires = renderWires(map);
  if (shadow) body = `<g filter="url(#${prefix}-blur)">${shadow}</g>${body}`;
  body = earth + body;
  return flats || trenches || body || wires ? `<g clip-path="url(#${prefix}-clip)">${flats}${trenches}${body}${wires}</g>` : "";
}

/** Ornière : ligne à la distance `o` du milieu du chemin, un peu tremblée, interrompue par endroits. */
function side(pts, o, seed) {
  const r = mulberry32(seed + (o > 0 ? 1 : 2)), len = polylineLength(pts, false);
  let d = "", on = false;
  for (let s = 0; s <= len; s += 0.8) {
    const p = along(pts, s);
    if (r() < 0.07) { on = false; continue; }
    const e = o + Math.sin(s * 0.35 + (seed % 7)) * 0.1 + (r() - 0.5) * 0.06;
    d += `${on ? "L" : "M"}${f3(p.x - p.ty * e)} ${f3(p.y + p.tx * e)}`; on = true;
  }
  return d;
}
/** Point d'une ligne à la longueur s, et sa direction. */
function along(pts, s) {
  let k = 0, acc = 0, L = 0;
  for (; k < pts.length - 1; k++) { L = Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]); if (acc + L >= s || k === pts.length - 2) break; acc += L; }
  const t = L ? Math.min(1, (s - acc) / L) : 0, [a, b] = [pts[k], pts[k + 1]];
  return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, tx: L ? (b[0] - a[0]) / L : 1, ty: L ? (b[1] - a[1]) / L : 0 };
}

/** Pavés posés le long d'une rue : les rangées suivent sa courbe. Gardés en mémoire tant que la rue ne change pas. */
const paved = new Map();
function pavedPath(q, pts) {
  const key = JSON.stringify([q.id, q.width, q.closed, q.nodes]);
  if (!paved.has(key)) {
    if (paved.size > 400) paved.clear();
    paved.set(key, paving({ guide: q.closed ? [...pts, pts[0]] : pts, from: -q.width / 2, to: q.width / 2, course: 0.4, len: [0.38, 0.75], tones: COBBLE, seed: idSeed(q.id) }, [-1e4, -1e4, 1e4, 1e4]));
  }
  return paved.get(key);
}

/** Objets à plat (cratères, gravats) : sous les tranchées et les chemins, sans ombre portée. */
function renderFlats(map) {
  let out = "";
  for (const p of map.props ?? []) {
    const def = PROP_BY_ID.get(p.type);
    if (def?.flat) out += propGroup(p, def, defaultResolve);
  }
  return out;
}

const propGroup = (p, def, resolve) => `<g data-prop="${p.id}" transform="translate(${p.x} ${p.y}) rotate(${p.a}) scale(${p.k}) translate(${-def.w / 2} ${-def.h / 2})">${propArt(def, resolve, propSeed(p), p.hurt ?? 0, p.a)}</g>`;
/** Graine du dessin d'un objet : la sienne, ou tirée de son identifiant (deux tables ne se ressemblent pas). */
export const propSeed = (p) => p.s ?? idSeed(p.id) % 9973;

/** Graine stable tirée de l'identifiant d'un élément. */
export function idSeed(id) {
  let h = 2166136261;
  for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

const PLANK_TONES = ["#6e5f4b", "#5e5242", "#7a6b55", "#4f4536", "#665a47", "#5a4a36", "#73624a"];

/**
 * Passerelle de planches : deux longerons, des planches posées en travers, inégales, un peu de
 * biais, quelques-unes manquantes ou cassées, des pieux aux bouts et le long des longerons.
 */
export function plankBridge(q, pts) {
  const rand = mulberry32(idSeed(q.id)), w = q.width, half = w / 2;
  // Longueurs cumulées le long de la ligne.
  const acc = [0];
  for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = acc.at(-1);
  const at = (s) => {
    let i = 1;
    while (i < acc.length - 1 && acc[i] < s) i++;
    const t = (s - acc[i - 1]) / Math.max(1e-6, acc[i] - acc[i - 1]);
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, dx: (bx - ax) / len, dy: (by - ay) / len };
  };
  const side = (k) => polylinePath(pts.map(([x, y], i) => {
    const p = at(acc[i]);
    return [x - p.dy * k, y + p.dx * k];
  }));
  let shadow = `<path d="${polylinePath(pts)}" stroke="#000" stroke-opacity="0.4" stroke-width="${f3(w + 0.1)}" stroke-linecap="butt" fill="none"/>`;
  let body = "";
  // Longerons, sous les planches.
  for (const k of [-half * 0.72, half * 0.72]) {
    body += `<path data-z="0.02" data-m="wood" d="${side(k)}" stroke="#2c1f12" stroke-width="0.11" stroke-linecap="round" fill="none"/>`;
  }
  // Pieux : aux deux bouts et environ toutes les 1,6 case, juste hors du tablier.
  const posts = Math.max(1, Math.round(L / 1.6));
  for (let i = 0; i <= posts; i++) {
    const p = at((i / posts) * L);
    for (const sgn of [-1, 1]) {
      if (rand() < 0.15 && i > 0 && i < posts) continue;
      const r = 0.07 + rand() * 0.035, o = half + 0.02;
      const cx = p.x - p.dy * o * sgn, cy = p.y + p.dx * o * sgn;
      shadow += `<circle cx="${f3(cx)}" cy="${f3(cy)}" r="${f3(r + 0.05)}" fill="#000" fill-opacity="0.5"/>`;
      body += `<circle data-z="0.4" data-m="wood" cx="${f3(cx)}" cy="${f3(cy)}" r="${f3(r)}" fill="#3a2816" stroke="#1e140a" stroke-width="0.025"/>`
        + `<circle cx="${f3(cx - r * 0.25)}" cy="${f3(cy - r * 0.25)}" r="${f3(r * 0.45)}" fill="#5a4229"/>`;
    }
  }
  // Planches en travers.
  const step = 0.21;
  for (let s = 0.08; s < L - 0.05; s += step * (0.92 + rand() * 0.16)) {
    const r = rand();
    if (r < 0.06 && s > 0.6 && s < L - 0.6) continue; // planche manquante
    const p = at(s), ang = (Math.atan2(p.dy, p.dx) * 180) / Math.PI + (rand() - 0.5) * 7;
    const len = w * (0.9 + rand() * 0.18), th = step * (0.78 + rand() * 0.12);
    let x0 = -len / 2 + (rand() - 0.5) * 0.08, x1 = len / 2 + (rand() - 0.5) * 0.08;
    if (r < 0.12) { if (rand() < 0.5) x0 = -len * (0.05 + rand() * 0.2); else x1 = len * (0.05 + rand() * 0.2); } // cassée
    const tone = PLANK_TONES[Math.floor(rand() * PLANK_TONES.length)];
    // Repère de la planche : u le long de la planche (en travers du pont), v le long du pont.
    body += `<g transform="translate(${f3(p.x)} ${f3(p.y)}) rotate(${f3(ang + 90)})">`
      + `<rect data-z="0.07" data-m="wood" x="${f3(x0)}" y="${f3(-th / 2)}" width="${f3(x1 - x0)}" height="${f3(th)}" rx="0.025" fill="${tone}" stroke="#24180c" stroke-width="0.02"/>`
      + `<path d="M${f3(x0 + 0.05)} ${f3(-th * 0.12)}H${f3(x1 - 0.08)}M${f3(x0 + 0.12)} ${f3(th * 0.22)}H${f3(x1 - 0.2)}" stroke="#000" stroke-opacity="0.18" stroke-width="0.012"/>`
      + `<path d="M${f3(x0 + 0.03)} ${f3(-th / 2 + 0.02)}H${f3(x1 - 0.03)}" stroke="#fff" stroke-opacity="0.1" stroke-width="0.018"/>`
      + (rand() < 0.5 ? `<circle cx="${f3(x0 + 0.08)}" cy="0" r="0.018" fill="#1a120a"/><circle cx="${f3(x1 - 0.08)}" cy="0" r="0.018" fill="#1a120a"/>` : "")
      + `</g>`;
  }
  return { shadow, body };
}

/** Dessin d'un type d'objet dans son rectangle w×h (catalogue : SVG, bibliothèque : image). */
export function propArt(def, resolve = defaultResolve, seed = 0, hurt = 0, a = 0) {
  if (def.make) return hurt === 2 ? abandoned(def.make(seed ?? 0, 2, a), def, seed ?? 0) : def.make(seed ?? 0, hurt, a);
  return def.src
    ? `<image href="${attr(resolve(def.src))}" width="${def.w}" height="${def.h}" preserveAspectRatio="xMidYMid meet"/>`
    : def.svg;
}

/**
 * Objets posés, avec une ombre portée.
 * treeArt(prop, def) : dessin d'un arbre généré, autour du pied de son tronc (déjà tourné et à
 * sa taille) ; "" : arbre laissé de côté (à l'export, il est animé dans la scène) ; null : son
 * dessin simple, le temps qu'il soit calculé.
 */
export function renderProps(map, prefix = "cad", resolve = defaultResolve, { treeArt = null, flames = true, only = null, view = null } = {}) {
  // only : « things » (sous les murs) ou « plants » (par-dessus, comme dans la scène) ; tout sinon.
  // Les arbres portent leur propre ombre : ils restent hors du filtre (coûteux) des autres objets.
  // L'ordre de pose est conservé : chaque suite d'objets ou d'arbres forme son propre groupe.
  let out = "", run = "", runIsTree = null;
  const flush = () => {
    if (run) out += runIsTree ? `<g>${run}</g>` : `<g filter="url(#${prefix}-drop)">${run}</g>`;
    run = "";
  };
  // Les plantes générées, des plus petites aux plus grandes : le sous-bois reste sous les arbres.
  const size = (p) => plantOrder(TREE_BY_TYPE.get(p.type), p.k);
  const isProc = (p) => !!TREE_BY_TYPE.get(p.type)?.proc;
  const ordered = [...map.props.filter((p) => !isProc(p)), ...map.props.filter(isProc).sort((a, b) => size(a) - size(b))];
  for (const p of ordered) {
    const def = PROP_BY_ID.get(p.type) ?? TREE_BY_TYPE.get(p.type) ?? (isAssetKey(p.type) ? map.assets?.[p.type.slice(6)] : null);
    if (!def || def.flat) continue;
    if (view && !nearView(view, p.x, p.y, (Math.max(def.w, def.h) * (p.k ?? 1)) / 2 + VIEW_MARGIN)) continue;
    const isTree = !!def.tree;
    if (only && isTree !== (only === "plants")) continue;
    if (isTree !== runIsTree) { flush(); runIsTree = isTree; }
    if (def.proc && treeArt) {
      const art = treeArt(p, def);
      if (art === "") continue;
      if (art) { run += `<g data-prop="${p.id}" transform="translate(${p.x} ${p.y})">${art}</g>`; continue; }
      run += `<g data-prop="${p.id}" opacity="0.55" transform="translate(${p.x} ${p.y}) rotate(${p.a}) scale(${p.k}) translate(${-def.w / 2} ${-def.h / 2})">${propArt(def, resolve, p.s)}</g>`;
      continue;
    }
    run += propGroup(p, def, resolve);
  }
  flush();
  if (only === "plants") return out;
  // Foyers et chandelles : la lueur au sol, puis les flammes (Ember s'en charge en plein air).
  const fires = firePlaces(map);
  const seen = view ? fires.filter((o) => nearView(view, o.x, o.y, (o.glow ?? o.r ?? 3) + VIEW_MARGIN + 4)) : fires;
  return out + glows(map, seen, prefix) + seen.filter((o) => o.flame && (flames || o.indoor)).map((o) => fire({ x: o.x, y: o.y, r: o.flame, a: -Math.PI / 2, seed: o.seed })).join("");
}

/** Marge (cases) autour d'une portion rendue seule : ombres portées et lueurs qui débordent. */
const VIEW_MARGIN = 2;
/** Un objet de rayon r en (x, y) touche-t-il la portion [vx, vy, vw, vh] (en cases) ? */
const nearView = ([vx, vy, vw, vh], x, y, r) => x + r >= vx && x - r <= vx + vw && y + r >= vy && y - r <= vy + vh;

/**
 * Morceaux de murs à dessiner, portes retirées.
 * @param {"editor"|"export"} mode  à l'export, une porte secrète reste un mur sur l'image
 */
export function wallPieces(map, mode = "export", styled = null) {
  const pieces = [];
  for (const wall of map.walls) {
    // Pied de falaise : un mur pour Foundry seulement, la falaise est déjà peinte.
    if (wall.cliff || (styled !== null && !!wall.style !== styled)) continue;
    const pts = wallPoints(wall);
    const cuts = map.doors
      .filter((d) => d.wall === wall.id && (d.kind !== "secret" || mode === "editor"))
      .map((d) => [d.s - d.w / 2, d.s + d.w / 2]);
    for (const piece of cutIntervals(pts, wall.closed, cuts)) pieces.push(styled ? { piece, style: wall.style, seed: idSeed(wall.id), hurt: wall.hurt ?? 0, out: WORKS[wall.style] ? outerSide(pts) : 1 } : piece);
  }
  return pieces;
}

/** Mur dessiné selon son style : ouvrage de pierre ou de bois (finish/works.js), béton ou ruine (trench.js). */
export const drawWall = ({ piece, style, seed, hurt, out }) => (WORKS[style] ? WORKS[style](piece, seed, out, hurt) : styledWall(piece, style, seed));

/** Éboulis des brèches (portes de genre « breach »). */
export const breaches = (map) => map.doors.filter((d) => d.kind === "breach").map((d) => {
  const ends = doorEnds(map, d);
  return ends ? breach(ends.a, ends.b, { style: map.walls.find((w) => w.id === d.wall)?.style, seed: idSeed(d.id) }) : "";
});
/** Lierre et mousse sur les murs en ruine. */
function overgrown(map, mode) {
  const old = map.walls.filter((w) => w.hurt === 3 && !w.cliff), dry = DRY_BIOMES.includes(map.biome?.id);
  if (!old.length) return "";
  const own = { ...map, walls: old };
  return [true, false].flatMap((styled) => wallPieces(own, mode, styled)).map((q) => q.piece ?? q).map((pts, k) => ivy(pts, Math.round(pts[0][0] * 131 + pts[0][1] * 977) + k, { half: WIDE.has(old.find((w) => w.style && Math.hypot(w.nodes[0].x - pts[0][0], w.nodes[0].y - pts[0][1]) < 0.01)?.style) ? 0.5 : 0.2, dry })).join("");
}
const DRY_BIOMES = ["desert", "savanna"], WIDE = new Set(["rampart"]);

/** Vantail vu de dessus : épaisseur de planches, deux pentures de fer, un montant de chaque côté. */
const doorLeaf = (len) => `<rect x="0.04" y="-0.09" width="${f3(Math.max(0.05, len - 0.08))}" height="0.18" fill="${COLORS.doorWood}" stroke="${COLORS.doorEdge}" stroke-width="0.036"/>`
  + `<path d="M0.08 -0.05H${f3(len - 0.08)}" stroke="#ffe0ac" stroke-opacity="0.45" stroke-width="0.022"/><path d="M0.06 0.03H${f3(len - 0.06)}" stroke="${COLORS.doorEdge}" stroke-width="0.018"/>`
  + `<path d="M${f3(len * 0.22)} -0.09v0.18M${f3(len * 0.78)} -0.09v0.18" stroke="${COLORS.doorEdge}" stroke-width="0.1"/><path d="M${f3(len * 0.22)} -0.08v0.16M${f3(len * 0.78)} -0.08v0.16" stroke="#8b8992" stroke-width="0.055"/>`
  + [0, len].map((x) => `<rect x="${f3(x - 0.09)}" y="-0.17" width="0.18" height="0.34" rx="0.02" fill="#94714b" stroke="${COLORS.doorEdge}" stroke-width="0.036"/>`).join("");

const BLOCKS = ["#8b8375", "#7c7467", "#99907f", "#857a6a"];
/** Pierres du dessus d'un mur, une rangée de blocs inégaux ; un tracé par teinte, pour rester léger. */
function masonry(pieces) {
  const tones = new Map();
  let light = "";
  pieces.forEach((pts, i) => {
    const r = rng(Math.round(pts[0][0] * 131 + pts[0][1] * 977) + i);
    for (let k = 0; k + 1 < pts.length; k++) {
      const [ax, ay] = pts[k], L = Math.hypot(pts[k + 1][0] - ax, pts[k + 1][1] - ay);
      if (L < 0.01) continue;
      const ux = (pts[k + 1][0] - ax) / L, uy = (pts[k + 1][1] - ay) / L, P = (s, d) => [ax + ux * s - uy * d, ay + uy * s + ux * d];
      for (let s = 0; s < L - 0.001;) {
        let e = s + 0.3 + r() * 0.36; if (L - e < 0.2) e = L;
        const g = Math.min(0.012, (e - s) / 4), c = tint(pick(BLOCKS, r), Math.round((r() - 0.5) * 3) / 10);
        tones.set(c, (tones.get(c) ?? "") + polyD(hand([P(s + g, -0.112), P(e - g, -0.112), P(e - g, 0.112), P(s + g, 0.112)], r, 0.008, 0.2)));
        // Arête éclairée : le côté tourné vers le nord-ouest.
        const up = -uy * 0.62 + ux * 0.78 > 0 ? -0.075 : 0.075;
        light += polyD([P(s + g * 3, up), P(e - g * 3, up)], false);
        s = e;
      }
    }
  });
  return [...tones].map(([c, d]) => `<path d="${d}" fill="${c}"/>`).join("") + inkLine(light, "#fff3d6", 0.024, 0.4);
}

export function renderWalls(map, mode = "export", prefix = "cad") {
  const pieces = wallPieces(map, mode, false);
  const doors = map.doors
    .filter((d) => d.kind === "door" || (d.kind === "secret" && mode === "editor"))
    .map((d) => ({ door: d, ends: doorEnds(map, d) }))
    .filter((x) => x.ends);

  const wallD = pieces.map(polylinePath).join("");
  const chordD = doors.map(({ ends }) => polylinePath([ends.a, ends.b])).join("");
  // Béton et ruines d'abord : les murs ordinaires et les portes passent dessus.
  let out = wallPieces(map, mode, true).map(drawWall).join("");
  if (wallD || chordD) {
    out += `<path d="${wallD}${chordD}" stroke="#000" stroke-opacity="0.5" stroke-width="0.45" stroke-linecap="round" stroke-linejoin="round" fill="none" filter="url(#${prefix}-blur)"/>`;
  }

  for (const { door, ends } of doors) {
    if (door.kind !== "door") continue;
    const [ax, ay] = ends.a, [bx, by] = ends.b;
    const len = Math.hypot(bx - ax, by - ay);
    const ang = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
    out += `<g transform="translate(${f3(ax)} ${f3(ay)}) rotate(${f3(ang)})">`
      + doorLeaf(len) + `</g>`;
  }
  const fallen = breaches(map).join("");

  if (wallD) {
    const stroke = (color, width, extra = "") =>
      `<path d="${wallD}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" fill="none"${extra}/>`;
    out += stroke(COLORS.wallOutline, 0.3);
    out += stroke(COLORS.wallBody, 0.25);
    out += masonry(pieces);
  }

  out += fallen + overgrown(map, mode);

  // Éditeur : la porte secrète est dessinée comme un mur, marquée en pointillé.
  const secrets = doors.filter(({ door }) => door.kind === "secret");
  if (secrets.length) {
    const d = secrets.map(({ ends }) => polylinePath([ends.a, ends.b])).join("");
    out += `<path d="${d}" stroke="${COLORS.wallOutline}" stroke-width="0.3" stroke-linecap="round" fill="none"/>`;
    out += `<path d="${d}" stroke="${COLORS.wallBody}" stroke-width="0.22" stroke-linecap="round" fill="none"/>`;
    out += `<path d="${d}" stroke="${COLORS.secretMark}" stroke-width="0.1" stroke-dasharray="0.12 0.1" fill="none"/>`;
  }
  return out;
}

/** Quadrillage (éditeur, ou export si demandé). */
export function renderGrid(map, opacity = 0.12) {
  let d = "";
  for (let x = 0; x <= map.width; x++) d += `M${x} 0V${map.height}`;
  for (let y = 0; y <= map.height; y++) d += `M0 ${y}H${map.width}`;
  return `<path d="${d}" stroke="${COLORS.grid}" stroke-opacity="${opacity}" stroke-width="0.02" fill="none"/>`;
}

/** Contenu complet (sans la balise <svg>). */
export function renderContent(map, { mode = "export", grid = false, prefix = "cad", resolve = defaultResolve, part = "all", treeArt = null, groundPpc, roofs = true, flames = true, view = null } = {}) {
  // « ground » : fond, sols et eau ; « top » : chemins, objets et murs. L'eau animée et l'herbe
  // se glissent entre les deux.
  const ground = part !== "top", top = part !== "ground";
  return renderDefs(map, prefix, resolve, groundPpc)
    + (ground ? `<rect x="0" y="0" width="${map.width}" height="${map.height}" fill="${map.background}"/>`
      + renderTerrains(map, prefix)
      + (map.finish?.sea ? renderSea(map, prefix) : renderWater(map, prefix))
      + (map.finish ? finishGround(map, prefix) : "") : "")
    + (top ? renderPaths(map, prefix)
      + (map.finish ? finishMarks(map, prefix) : "")
      + renderProps(map, prefix, resolve, { flames, only: "things", view })
      + renderWalls(map, mode, prefix)
      // Les feuillages passent au-dessus des murs, et sous les toits.
      + renderProps(map, prefix, resolve, { treeArt, only: "plants", view })
      + (roofs ? renderRoofs(map, prefix, { flames, view }) : "")
      + (map.finish ? finishTop(map, prefix, { flames }) : "")
      + (grid ? renderGrid(map) : "") : "");
}

/**
 * Document SVG autonome, à la taille voulue en pixels.
 * @param {{scale?:number, grid?:boolean, mode?:"editor"|"export", resolve?:(src:string)=>string}} [options]
 *   scale = pixels par case ; resolve = URL de chaque image d'asset (à l'export : images intégrées)
 */
export function renderSVG(map, { scale = map.gridSize, grid = false, mode = "export", resolve = defaultResolve, part = "all", treeArt = null, groundPpc, view = null, cast = true, roofs = true, flames = true } = {}) {
  // cast : garder les ombres portées peintes (non quand la scène pose les siennes).
  // view : portion de la carte (en cases) à rendre seule, pour un fond découpé en tuiles.
  const [vx, vy, vw, vh] = view ?? [0, 0, map.width, map.height];
  const w = Math.round(vw * scale), h = Math.round(vh * scale), content = renderContent(map, { mode, grid, resolve, part, treeArt, groundPpc, roofs, flames, view });
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="${vx} ${vy} ${vw} ${vh}" shape-rendering="geometricPrecision">`
    + (cast ? content : withoutCast(content))
    + "</svg>";
}
