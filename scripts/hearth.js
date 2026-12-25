/**
 * Feux et chandelles posés sur la carte (objets avec light ou flame, home-props.js) : leur lueur dans
 * l'image, leurs flammes, et les lumières de la scène à l'export.
 */
import { PROP_BY_ID } from "./catalog.js";
import { wallPoints } from "./model.js";
import { pointInRings } from "./poly.js";

const r3 = (n) => Math.round(n * 1000) / 1000;
/** Lumières de scène au plus : chacune se calcule chez tous les joueurs. */
export const MAX_LIGHTS = 40;

/**
 * @returns {{id:string, x:number, y:number, r:number, flame:number, seed:number, indoor:boolean}[]}
 *   en cases ; r : portée de la lueur ; flame : rayon des flammes (0 : une chandelle) ; indoor : sous un toit
 */
export function firePlaces(map) {
  const list = (map.props ?? []).filter((p) => PROP_BY_ID.get(p.type)?.light && p.hurt !== 2 && !(p.hurt && !PROP_BY_ID.get(p.type).flame));
  if (!list.length) return [];
  const roofs = map.walls.filter((w) => w.roof && w.closed).map((w) => [wallPoints(w, 0.05).flat()]);
  return list.map((p) => {
    const def = PROP_BY_ID.get(p.type), a = ((p.a ?? 0) * Math.PI) / 180, k = p.k ?? 1, u = (def.light.x - def.w / 2) * k, v = (def.light.y - def.h / 2) * k;
    const g = def.flame ?? def.light, s = (g.x - def.w / 2) * k, t = (g.y - def.h / 2) * k, put = (m, n) => [p.x + m * Math.cos(a) - n * Math.sin(a), p.y + m * Math.sin(a) + n * Math.cos(a)];
    const [x, y] = def.flame ? put(s, t) : put(u, v);
    return { id: p.id, x: r3(x), y: r3(y), r: r3(def.light.r * k), flame: def.flame ? r3(def.flame.r * k) : 0, seed: (p.s ?? 1) % 9973, indoor: roofs.some((q) => pointInRings(q, p.x, p.y)) };
  });
}

/** Lueurs au sol ; dans une pièce, elles s'arrêtent aux murs. */
export function glows(map, fires, prefix) {
  if (!fires.length) return "";
  const rings = map.rooms ?? [], room = (o) => rings.filter((q) => pointInRings([q], o.x, o.y));
  let out = "", defs = "";
  for (const o of fires) {
    const q = room(o), id = `${prefix}-gl-${o.id}`;
    if (q.length) defs += `<clipPath id="${id}"><path d="${q.map((s) => { let d = ""; for (let k = 0; k + 1 < s.length; k += 2) d += `${k ? "L" : "M"}${r3(s[k])} ${r3(s[k + 1])}`; return d + "Z"; }).join("")}"/></clipPath>`;
    const c = (k, r, a, mode) => `<circle cx="${o.x}" cy="${o.y}" r="${r3(r)}" fill="url(#${prefix}-g-${k})" fill-opacity="${a}" style="mix-blend-mode:${mode}"/>`;
    // Le découpage est posé sur chaque disque : un groupe découpé isolerait le mélange.
    const cut = (s) => (q.length ? s.replace("<circle", `<circle clip-path="url(#${id})"`) : s);
    out += cut(c("warm", o.r, o.flame ? 1 : 0.75, "overlay")) + cut(c("lamp", o.r * 0.6, o.flame ? 0.3 : 0.22, "screen"));
  }
  return `<defs>${defs}</defs>` + out;
}

/** Lumières de la scène (AmbientLight) ; size : pixels par case. skip : feux dont Ember s'occupe déjà. */
export function lightData(map, size, { skip = () => false } = {}) {
  const list = firePlaces(map).filter((o) => !skip(o)).sort((a, b) => b.r - a.r).slice(0, MAX_LIGHTS);
  return list.map((o) => ({ x: Math.round(o.x * size), y: Math.round(o.y * size), config: { dim: r3(o.r * 1.5), bright: r3(o.r * 0.6), color: o.flame ? "#ff8a3c" : "#ffc070", alpha: 0.35, animation: { type: "torch", speed: 2, intensity: o.flame ? 4 : 2 } } }));
}
