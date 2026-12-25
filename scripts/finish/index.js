/**
 * Finition d'une carte (map.finish) : sols ajustés, toits, eau de port, traces, effets et lumière.
 * Données JSON simples : { sea, paving[], coping[], decks[], roofs[], towers[], marks[], fires[], soot[], smoke[], lights[], grade }.
 */
import { paving, coping, deck } from "./floor.js";
import { roof, tower, roofOver } from "./roof.js";
import { renderSea } from "./sea.js";
import { impact, pool, drag, fire, smoke, soot, grime, lighting, effectDefs } from "./effects.js";

import { moss } from "./overgrowth.js";
import { flattenNodes } from "../curves.js";

export { renderSea, effectDefs };
const each = (list, fn) => (list ?? []).map(fn).join("");
const MARKS = { impact, pool, drag, moss };

/** Sous les objets : pavés, quai, pontons. */
export function finishGround(map, prefix = "cad") {
  const F = map.finish, view = [0, 0, map.width, map.height];
  return each(F.paving, (o) => paving(o, view)) + (F.grime === false ? "" : grime(map, prefix)) + each(F.coping, coping) + each(F.decks, deck);
}
/** Traces au sol, par-dessus l'herbe et les chemins : impacts, suie, sang. */
export function finishMarks(map, prefix = "cad") {
  const F = map.finish, of = (hit) => each((F.marks ?? []).filter((m) => (m.k === "impact") === hit && m.k !== "moss" && MARKS[m.k]), (m) => MARKS[m.k](m));
  return each((F.marks ?? []).filter((m) => m.k === "moss"), moss) + of(true) + soot((F.soot ?? []).filter((s) => !s.top), prefix) + of(false);
}
/** Au-dessus des objets : toits, tours, suie, feu, fumée, lumière. */
export function finishTop(map, prefix = "cad", { flames = true } = {}) {
  const F = map.finish;
  return each(F.towers, tower) + each(F.roofs, roof) + each(F.over, (m) => MARKS[m.k](m)) + lighting(map, prefix)
    // La suie et les flammes passent après la lumière : la lueur ne doit pas délaver le brûlé.
    + soot((F.soot ?? []).filter((s) => s.top), prefix) + (flames ? each(F.fires, fire) + smoke(F.smoke ?? [], prefix) : "");
}

/** Graine stable d'un mur. */
export const seedOf = (id) => { let h = 2166136261; for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
/** Toit d'un mur fermé (wall.roof), calculé sur son tracé : il suit le mur quand on le déplace. */
export function roofOf(wall) {
  return roofOver(flattenNodes(wall.nodes, true, 0.05), { style: wall.roof, hurt: wall.hurt ?? 0, seed: seedOf(wall.id), smoke: !!wall.smoke });
}
export const roofed = (map) => map.walls.filter((w) => w.roof && w.closed);

/**
 * Toits de la carte. flames : false quand les flammes et la fumée viennent d'Ember.
 * view : [x, y, largeur, hauteur], les toits hors de cette vue sont laissés.
 */
export function renderRoofs(map, prefix = "cad", { flames = true, view = null } = {}) {
  // Toutes les ombres d'abord : deux toits voisins, de même hauteur, ne se font pas d'ombre.
  let shadow = "", out = "", fx = "";
  for (const wall of roofed(map)) {
    const q = roofOf(wall), m = 9;
    if (!q.svg || (view && (q.box[2] + m < view[0] || q.box[3] + m < view[1] || q.box[0] - m > view[0] + view[2] || q.box[1] - m > view[1] + view[3]))) continue;
    shadow += q.shadow;
    out += `<g data-roof="${wall.id}">${q.svg}</g>`;
    fx += soot(q.fires.map((o) => ({ x: o.x + 0.3, y: o.y - 0.4, r: o.r * 1.9 })), prefix);
    if (flames) fx += roofFlames(q, seedOf(wall.id), prefix);
  }
  return shadow + out + fx;
}
/** Flammes et fumée peintes d'un toit : aperçu, et repli quand Ember n'est pas là. */
export function roofFlames(q, seed, prefix) {
  let out = "";
  for (const [k, o] of q.fires.entries()) {
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + seed, d = i ? o.r * 0.5 : 0; out += fire({ x: o.x + Math.cos(a) * d, y: o.y + Math.sin(a) * d, r: o.r * (i ? 0.42 : 0.62), a: -1.05, seed: (seed % 9973) + k * 7 + i }); }
    out += smoke([{ x: o.x + o.r * 0.5, y: o.y - o.r * 0.9, r: o.r * 0.85, len: 4.5 + o.r * 1.5, a: -0.75, seed: (seed % 9973) + k }], prefix);
  }
  return out + smoke(q.smokes.map((o) => ({ ...o, len: 2.6, a: -0.75, seed: seed % 9973 })), prefix);
}
