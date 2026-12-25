/**
 * Toits d'une carte, prêts pour la scène : chacun est dessiné à part, rangé dans des pages d'images,
 * et roof-layer.js les pose au-dessus des jetons. L'image de fond garde l'intérieur des maisons.
 */
import { roofed, roofOf, roofFlames, seedOf } from "./finish/index.js";
import { effectDefs, soot } from "./finish/effects.js";
import { wallPoints } from "./model.js";
import { firePlaces } from "./hearth.js";

export const ROOF_PAGE = 4096;
/** Nombre de pages au plus (mémoire de la carte graphique des joueurs). */
export const ROOF_BUDGET = 3;
/** Émetteurs Ember au plus : chacun anime ses particules chez tous les joueurs. */
export const EMBER_FIRES = 40;
const GAP = 4;

/** Place des rectangles [w, h] (pixels) en étagères : [{page, u, v}], null pour celui qui ne tient pas dans une page. */
export function shelve(sizes, side = ROOF_PAGE) {
  const order = sizes.map((s, i) => i).sort((a, b) => sizes[b][1] - sizes[a][1]), out = sizes.map(() => null);
  let page = 0, x = 0, y = 0, row = 0;
  for (const i of order) {
    const [w, h] = sizes[i];
    if (w > side || h > side) continue;
    if (x + w > side) { x = 0; y += row + GAP; row = 0; }
    if (y + h > side) { page++; x = y = row = 0; }
    out[i] = { page, u: x, v: y };
    x += w + GAP; row = Math.max(row, h);
  }
  return out;
}

/**
 * @param {object} map
 * @param {number} want  pixels par case voulus
 * @param {{flames?:boolean}} [o]  flames : flammes et fumée peintes (sans Ember)
 * @returns {{ppc:number, pages:{svg:string, w:number, h:number}[], items:object[]}|null}
 *   items : { p (page), u, v, w, h (pixels), x, y (cases, coin), ring (contour des murs, en cases) }
 */
export function packRoofs(map, want, { flames = true } = {}) {
  const list = roofed(map).map((wall) => ({ wall, q: roofOf(wall), ring: wallPoints(wall, 0.05) })).filter((o) => o.q.svg);
  if (!list.length) return null;
  for (const o of list) {
    // Un feu peint dépasse du toit, sa fumée surtout, vers le nord-est.
    const m = !flames ? [0, 0, 0, 0] : o.q.fires.length ? [1, 7, 7, 1] : o.q.smokes.length ? [0, 3, 3, 0] : [0, 0, 0, 0];
    o.box = [o.q.box[0] - m[0], o.q.box[1] - m[1], o.q.box[2] + m[2], o.q.box[3] + m[3]];
  }
  const sizes = (s) => list.map(({ box }) => [Math.ceil((box[2] - box[0]) * s), Math.ceil((box[3] - box[1]) * s)]);
  let ppc = want, spots;
  for (;; ppc = Math.floor(ppc * 0.9)) {
    spots = shelve(sizes(ppc));
    if ((spots.every(Boolean) && Math.max(...spots.map((s) => s.page)) < ROOF_BUDGET) || ppc <= 20) break;
  }
  const dims = sizes(ppc), pages = [], items = [], r2 = (n) => Math.round(n * 100) / 100;
  list.forEach(({ wall, q, box, ring }, i) => {
    const at = spots[i], [w, h] = dims[i];
    if (!at) return;
    const page = (pages[at.page] ??= { body: "", w: 0, h: 0 }), seed = seedOf(wall.id);
    page.w = Math.max(page.w, at.u + w); page.h = Math.max(page.h, at.v + h);
    page.body += `<svg x="${at.u}" y="${at.v}" width="${w}" height="${h}" viewBox="${box[0]} ${box[1]} ${w / ppc} ${h / ppc}">${q.svg}${soot(q.fires.map((o) => ({ x: o.x + 0.3, y: o.y - 0.4, r: o.r * 1.6 })), "cad")}${flames ? roofFlames(q, seed, "cad") : ""}</svg>`;
    items.push({ p: at.page, u: at.u, v: at.v, w, h, x: r2(box[0]), y: r2(box[1]), ring: ring.map((p) => p.map(r2)) });
  });
  return { ppc, items, pages: pages.map(({ body, w, h }) => ({ w, h, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${effectDefs("cad")}${body}</svg>` })) };
}

/**
 * Émetteurs Ember d'une carte : un feu à chaque toit en flammes, un filet de fumée à chaque cheminée
 * allumée, et les feux et fumées posés dans map.finish. Positions et rayons en cases. Une ville entière
 * en flammes en demanderait des centaines : au-delà de EMBER_FIRES, les plus gros sont gardés, bien
 * répartis ; les autres trous restent calcinés, sans flammes.
 * @returns {{preset:string, label:string, x:number, y:number, radius:number, size:number, density:number, elevation:number, light:string}[]}
 */
export function emberSpots(map) {
  const out = [], fire = (o, elevation) => out.push({ preset: "bonfire", label: "Cadastre, incendie", x: o.x, y: o.y, radius: Math.max(0.35, o.r * 0.75), size: 1.1 + o.r * 0.5, density: 0.8 + o.r * 0.6, elevation, light: "auto", lightScale: 1.2 });
  const smoke = (o, elevation) => out.push({ preset: "smoke", label: "Cadastre, fumée", x: o.x, y: o.y, radius: 0.15, size: 0.7 + o.r, density: 0.5, elevation, light: "off" });
  for (const wall of roofed(map)) { const q = roofOf(wall); q.fires.forEach((o) => fire(o, ROOF_LIFT)); q.smokes.forEach((o) => smoke(o, ROOF_LIFT)); }
  (map.finish?.fires ?? []).forEach((o) => fire(o, 0));
  // Un foyer sous un toit garde ses flammes peintes : une flamme d'Ember passerait par-dessus le toit fermé.
  firePlaces(map).filter((o) => o.flame && !o.indoor).forEach((o) => out.push({ preset: "bonfire", label: "Cadastre, foyer", x: o.x, y: o.y, radius: o.flame * 0.6, size: 0.7, density: 0.8, elevation: 0, light: "auto", lightScale: 1 }));
  // Un feu d'Ember fume déjà : seules les fumées sans feu à côté ont leur émetteur.
  (map.finish?.smoke ?? []).filter((o) => !(map.finish.fires ?? []).some((q) => Math.hypot(q.x - o.x, q.y - o.y) < 2)).forEach((o) => smoke(o, 0));
  return spread(out, EMBER_FIRES);
}
/** Au plus n émetteurs, les plus gros d'abord, de plus en plus espacés tant qu'il y en a trop. */
function spread(list, n) {
  const byRadius = [...list].sort((a, b) => b.radius - a.radius);
  for (let gap = 0, kept = list; ; gap += 2) {
    if (kept.length <= n) return kept;
    kept = [];
    for (const o of byRadius) if (kept.every((q) => Math.hypot(q.x - o.x, q.y - o.y) >= gap)) kept.push(o);
  }
}
/** Élévation des feux de toit : au-dessus des toits, qui sont juste au-dessus des jetons au sol. */
export const ROOF_LIFT = 1;
