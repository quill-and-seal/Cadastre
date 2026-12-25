/**
 * Finition d'une carte (map.finish) : sols ajustés, toits, eau de port, traces, effets et lumière.
 * Données JSON simples : { sea, paving[], coping[], decks[], roofs[], towers[], marks[], fires[], soot[], smoke[], lights[], grade }.
 */
import { paving, coping, deck } from "./floor.js";
import { roof, tower } from "./roof.js";
import { renderSea } from "./sea.js";
import { impact, pool, drag, fire, smoke, soot, grime, lighting, effectDefs } from "./effects.js";

export { renderSea };
const each = (list, fn) => (list ?? []).map(fn).join("");
const MARKS = { impact, pool, drag };

/** Sous les objets : pavés, quai, pontons, puis ce qui a marqué le sol. */
export function finishGround(map, prefix = "cad") {
  const F = map.finish, view = [0, 0, map.width, map.height];
  return effectDefs(map, prefix) + each(F.paving, (o) => paving(o, view)) + grime(map, prefix) + each(F.coping, coping) + each(F.decks, deck)
    + each((F.marks ?? []).filter((m) => m.k === "impact"), impact) + soot((F.soot ?? []).filter((s) => !s.top), prefix) + each((F.marks ?? []).filter((m) => m.k !== "impact"), (m) => MARKS[m.k](m));
}
/** Au-dessus des objets : toits, tours, suie, feu, fumée, lumière. */
export function finishTop(map, prefix = "cad") {
  const F = map.finish;
  return each(F.towers, tower) + each(F.roofs, roof) + each(F.over, (m) => MARKS[m.k](m)) + lighting(map, prefix)
    // La suie et les flammes passent après la lumière : la lueur ne doit pas délaver le brûlé.
    + soot((F.soot ?? []).filter((s) => s.top), prefix) + each(F.fires, fire) + smoke(F.smoke ?? [], prefix);
}
