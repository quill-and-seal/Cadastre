/**
 * Paysages agricoles : la carte découpée en parcelles, chacune cultivée en rangs (vigne, lavande),
 * en grille (verger) ou en plein (blé, prairie), séparées par des chemins de terre ou des haies.
 *
 * Parcelles : la carte est coupée en deux, puis chaque morceau encore trop grand aussi, par des
 * droites à peu près en travers de sa plus grande longueur (un peu de biais, comme un vrai
 * parcellaire). Les morceaux restent convexes : une ligne de rang les traverse en un seul segment.
 */

import * as M from "./model.js";
import * as poly from "./poly.js";
import { TREE_PREFIX } from "./trees.js";

/* -------------------------------------------- */
/*  Géométrie (pure, testée)                    */
/* -------------------------------------------- */

const cross = (ax, ay, bx, by) => ax * by - ay * bx;

/** Coupe un polygone convexe par la droite (point p, direction d) : [gauche, droite] (vides si la droite ne le coupe pas). */
export function splitConvex(pts, p, d) {
  const side = (q) => cross(d[0], d[1], q[0] - p[0], q[1] - p[1]);
  const A = [], B = [];
  for (let k = 0; k < pts.length; k++) {
    const a = pts[k], b = pts[(k + 1) % pts.length], sa = side(a), sb = side(b);
    (sa >= 0 ? A : B).push(a);
    if ((sa > 0 && sb < 0) || (sa < 0 && sb > 0)) {
      const t = sa / (sa - sb), q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      A.push(q); B.push(q);
    }
  }
  return [A, B];
}

export const polyArea = (pts) => Math.abs(pts.reduce((s, a, k) => { const b = pts[(k + 1) % pts.length]; return s + cross(a[0], a[1], b[0], b[1]); }, 0)) / 2;
const centroid = (pts) => [pts.reduce((s, q) => s + q[0], 0) / pts.length, pts.reduce((s, q) => s + q[1], 0) / pts.length];

/** Plus grande longueur d'un polygone : la direction (angle) de son plus long côté… ou de sa plus grande diagonale. */
function longAxis(pts) {
  let best = 0, ang = 0;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    const dx = pts[j][0] - pts[i][0], dy = pts[j][1] - pts[i][1], d = dx * dx + dy * dy;
    if (d > best) { best = d; ang = Math.atan2(dy, dx); }
  }
  return ang;
}

/**
 * Parcellaire d'une carte W × H : parcelles d'environ `size` cases², convexes.
 * @returns {{ parcels: {pts:[number,number][], angle:number}[], cuts: [[number,number],[number,number]][] }}
 *   angle : sens des rangs (le long de la parcelle) ; cuts : les limites tracées entre parcelles.
 */
export function parcels(W, H, rand, size) {
  const done = [], cuts = [];
  const todo = [[[0, 0], [W, 0], [W, H], [0, H]]];
  while (todo.length) {
    const pts = todo.pop();
    if (polyArea(pts) <= size * 1.4 || done.length + todo.length > 60) { done.push(pts); continue; }
    // Coupe en travers de la grande longueur, près du milieu, un peu de biais.
    const a = longAxis(pts) + Math.PI / 2 + (rand() - 0.5) * 0.35, d = [Math.cos(a), Math.sin(a)];
    const c = centroid(pts), t = (rand() - 0.5) * 0.3, along = longAxis(pts);
    const p = [c[0] + Math.cos(along) * t * Math.sqrt(polyArea(pts)), c[1] + Math.sin(along) * t * Math.sqrt(polyArea(pts))];
    const [A, B] = splitConvex(pts, p, d);
    if (A.length < 3 || B.length < 3) { done.push(pts); continue; }
    // La limite : les deux points de coupe, communs aux deux morceaux.
    const shared = A.filter((q) => B.some((r) => Math.hypot(r[0] - q[0], r[1] - q[1]) < 1e-6));
    if (shared.length === 2) cuts.push(shared);
    todo.push(A, B);
  }
  return { parcels: done.map((pts) => ({ pts, angle: longAxis(pts) })), cuts };
}

/**
 * Rangs d'une parcelle convexe : des droites parallèles à `angle`, espacées de `gap`, chacune
 * coupée au polygone puis raccourcie de `inset` à chaque bout ; les rangs à moins de `inset`
 * du bord sont laissés (tournières).
 * @returns {[[number,number],[number,number]][]}
 */
export function rowSegments(pts, angle, gap, inset) {
  const u = [Math.cos(angle), Math.sin(angle)], n = [-u[1], u[0]];
  const proj = pts.map((q) => q[0] * n[0] + q[1] * n[1]), lo = Math.min(...proj) + inset, hi = Math.max(...proj) - inset;
  const out = [];
  for (let s = lo + ((hi - lo) % gap) / 2; s <= hi + 1e-9; s += gap) {
    // Intersections de la droite (n·q = s) avec les côtés.
    const hits = [];
    for (let k = 0; k < pts.length; k++) {
      const a = pts[k], b = pts[(k + 1) % pts.length], pa = proj[k], pb = proj[(k + 1) % pts.length];
      if ((pa - s) * (pb - s) > 0 || pa === pb) continue;
      const t = (s - pa) / (pb - pa);
      hits.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
    if (hits.length < 2) continue;
    const along = hits.map((q) => q[0] * u[0] + q[1] * u[1]), i0 = along.indexOf(Math.min(...along)), i1 = along.indexOf(Math.max(...along));
    const L = along[i1] - along[i0] - 2 * inset;
    if (L <= 0) continue;
    const a = hits[i0];
    out.push([[a[0] + u[0] * inset, a[1] + u[1] * inset], [a[0] + u[0] * (inset + L), a[1] + u[1] * (inset + L)]]);
  }
  return out;
}

/* -------------------------------------------- */
/*  Ferme                                       */
/* -------------------------------------------- */

/**
 * Cultive la carte (applyBiome) selon `farm` :
 *   size        surface d'une parcelle (cases²)
 *   tracks      part des limites qui deviennent des chemins de terre (le reste : rien, ou une haie)
 *   trackW      largeur des chemins (cases)
 *   inset       tournière : bande non plantée au bord de chaque parcelle (cases)
 *   fieldSoil   sol peint dans chaque parcelle (blé, prairie…), sinon le sol du biome
 *   fieldSoils  au choix, un par parcelle (bocage : prés et champs)
 *   crop        { kind, gap, step, size, jitter, grid } : plantes en rangs (grid : quinconce, verger)
 *   hedges      { kind, tree, every } : une haie sur chaque limite qui n'est pas un chemin, et au
 *               bord de la carte ; un arbre tous les `every` cases
 * Chaque prop et chaque chemin est marqué b (retiré si le biome change).
 * @returns {{ field, edge }} zones de semis : l'intérieur des parcelles, les tournières et talus
 */
export function addFarm(map, rand, farm) {
  const W = map.width, H = map.height, all = poly.rectRings(0, 0, W, H);
  const { parcels: list, cuts } = parcels(W, H, rand, farm.size);
  // Des centaines de pieds : une douzaine de variantes (graine, taille) suffisent à l'œil, et
  // chacune n'est dessinée qu'une fois.
  const base = Math.floor(rand() * 2 ** 20);
  const prop = (kind, x, y, k) => {
    const p = M.addProp(map, `${TREE_PREFIX}${kind}`, x, y, Math.round(rand() * 360), Math.round(k * 20) / 20, base + Math.floor(rand() * 12));
    if (p) p.b = 1;
    return p;
  };
  // Chemins sur une partie des limites ; haies sur les autres (et le long du bord de la carte).
  let tracks = [];
  const hedgeLines = [];
  for (const [a, b] of cuts) {
    if (rand() < (farm.tracks ?? 0)) {
      const q = M.addPath(map, [{ x: a[0], y: a[1] }, { x: b[0], y: b[1] }], { width: farm.trackW ?? 2, terrain: "dirt" });
      if (q) q.b = 1;
      tracks = poly.union(tracks, poly.strokeRings([a, b], (farm.trackW ?? 2) / 2 + 0.3));
      // Bocage : le chemin est creux, entre deux haies.
      if (farm.hedges) {
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]), o = (farm.trackW ?? 2) / 2 + 0.9, nx = -(b[1] - a[1]) / L * o, ny = (b[0] - a[0]) / L * o;
        hedgeLines.push([[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny]], [[a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny]]);
      }
    } else if (farm.hedges) hedgeLines.push([a, b]);
  }
  // Et au bord de la carte, un peu en dedans.
  if (farm.hedges) { const m = 0.8; hedgeLines.push([[m, m], [W - m, m]], [[W - m, m], [W - m, H - m]], [[W - m, H - m], [m, H - m]], [[m, H - m], [m, m]]); }
  let field = [];
  for (const { pts, angle } of list) {
    const ring = [poly.pointsRing(pts)], inner = poly.difference(poly.offsetRings(ring, -(farm.inset ?? 1)), tracks);
    const soil = farm.fieldSoils ? farm.fieldSoils[Math.floor(rand() * farm.fieldSoils.length)] : farm.fieldSoil;
    if (soil) M.paintArea(map, inner, soil);
    field = poly.union(field, inner);
    const c = farm.crop;
    if (!c) continue;
    // Rangs (ou quinconce) ; une plante tous les `step`, un peu de jeu.
    let r = 0;
    for (const [a, b] of rowSegments(pts, angle, c.gap, (farm.inset ?? 1) + (c.margin ?? 0.3))) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
      const shift = c.grid && r++ % 2 ? c.step / 2 : 0;
      for (let s = shift; s <= L + 1e-9; s += c.step) {
        // Un pied manque ici et là (mort, arraché).
        if (rand() < (c.missing ?? 0.03)) continue;
        const j = c.jitter ?? 0.05, x = a[0] + ux * s + (rand() - 0.5) * j, y = a[1] + uy * s + (rand() - 0.5) * j;
        if (poly.pointInRings(tracks, x, y)) continue;
        prop(c.kind, x, y, c.size[0] + rand() * (c.size[1] - c.size[0]));
      }
    }
  }
  // Haies : des buissons serrés le long de la limite, un arbre de temps en temps.
  for (const [a, b] of hedgeLines) {
    const h = farm.hedges, L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
    let next = h.every * (0.3 + rand() * 0.7);
    for (let s = 0.5; s < L; s += 0.9 + rand() * 0.4) {
      const off = (rand() - 0.5) * 0.6, x = Math.min(W - 0.3, Math.max(0.3, a[0] + ux * s - uy * off)), y = Math.min(H - 0.3, Math.max(0.3, a[1] + uy * s + ux * off));
      if (s >= next) { prop(h.tree, x, y, 0.7 + rand() * 0.5); next = s + h.every * (0.6 + rand() * 0.8); continue; }
      prop(h.kind, x, y, 0.7 + rand() * 0.6);
    }
  }
  return { field: poly.intersection(field, all), edge: poly.difference(poly.difference(all, field), tracks) };
}
