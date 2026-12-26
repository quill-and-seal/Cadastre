/**
 * Sols construits (planches, dalles, pavés, textures de bibliothèque) dans le sens des murs : dans une
 * pièce tournée, le motif tourne avec elle. Rien n'est enregistré, tout se déduit du tracé des murs :
 * une pièce déplacée ou tournée garde un sol d'équerre.
 */
import { TERRAINS } from "./catalog.js";
import { wallPoints } from "./model.js";
import * as poly from "./poly.js";

/** Enceintes et ouvrages : ce qu'ils entourent n'est pas une pièce. */
const NOT_ROOMS = new Set(["rampart", "palisade", "tower", "well", "fountain"]);
const NATURAL = new Set(TERRAINS.filter((t) => t.soft || /cliff/.test(t.id)).map((t) => t.id));
/** Ce sol a-t-il un sens de pose ? */
export const isLaid = (key) => !NATURAL.has(key);
const r3 = (n) => Math.round(n * 1000) / 1000;

/** Sens du plus long côté, ramené entre -45° et 45° ; null pour une pièce ronde. */
function heading(pts) {
  let best = 0, a = 0, sum = 0;
  pts.forEach(([x, y], k) => { const [u, v] = pts[(k + 1) % pts.length], L = Math.hypot(u - x, v - y); sum += L; if (L > best) { best = L; a = Math.atan2(v - y, u - x); } });
  if (best < sum * 0.15) return null;
  const deg = (a * 180) / Math.PI;
  return deg - 90 * Math.round(deg / 90);
}

/**
 * Pièces tournées, les plus grandes d'abord (une pièce dans une autre a le dernier mot).
 * @returns {{id:string, ring:number[], a:number, x:number, y:number}[]}  a : degrés ; (x, y) : coin d'où part le motif
 */
export function roomFrames(map) {
  const out = [];
  let turned = false;
  for (const w of map.walls ?? []) {
    if (!w.closed || w.cliff || NOT_ROOMS.has(w.style)) continue;
    const pts = wallPoints(w, 0.05).filter((p, k, all) => !k || Math.hypot(p[0] - all[k - 1][0], p[1] - all[k - 1][1]) > 0.01), a = pts.length > 2 && heading(pts);
    if (a === null || a === false) continue;
    const straight = Math.abs(a) < 0.2;
    turned ||= !straight;
    // Une pièce d'équerre avec la carte garde le motif de la carte.
    out.push({ id: w.id, ring: pts.flat().map(r3), a: straight ? 0 : r3(a), x: straight ? 0 : r3(pts[0][0]), y: straight ? 0 : r3(pts[0][1]) });
  }
  return turned ? out.sort((p, q) => Math.abs(poly.ringArea(q.ring)) - Math.abs(poly.ringArea(p.ring))) : [];
}

const boxOf = (ring) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (let k = 0; k + 1 < ring.length; k += 2) { x0 = Math.min(x0, ring[k]); x1 = Math.max(x1, ring[k]); y0 = Math.min(y0, ring[k + 1]); y1 = Math.max(y1, ring[k + 1]); } return [x0, y0, x1, y1]; };
const meet = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/** Morceaux de sol à redessiner dans le sens de leur pièce. */
export function laidFloors(map) {
  const frames = roomFrames(map), out = [];
  if (!frames.length) return out;
  const soils = Object.entries(map.terrains ?? {}).filter(([key, rings]) => rings?.length && isLaid(key)).map(([key, rings]) => [key, rings.map((ring) => [ring, boxOf(ring)])]);
  for (const f of frames) {
    const box = boxOf(f.ring);
    for (const [key, list] of soils) {
      const near = list.filter(([, b]) => meet(b, box)).map(([ring]) => ring), rings = near.length ? poly.intersection(near, [f.ring]) : [];
      if (rings.length) out.push({ key, rings, frame: f });
    }
  }
  return out;
}
