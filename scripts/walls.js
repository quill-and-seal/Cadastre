/**
 * Traduction des murs de la carte en données de murs Foundry (pur, testable).
 */
import { LOW_WORKS } from "./finish/works.js";
import { MODULE_ID } from "./constants.js";
import { wallPoints, doorEnds } from "./model.js";
import { cutIntervals, rdp, flattenNodes } from "./curves.js";
import { trenchRings } from "./trench.js";
import * as poly from "./poly.js";

/** Types de porte de Foundry (CONST.WALL_DOOR_TYPES). */
const DOOR = { NONE: 0, DOOR: 1, SECRET: 2 };

/** Écart maximal entre une courbe et les murs droits qui la suivent, en cases. */
export const EXPORT_TOLERANCE = 0.05;

/**
 * Données de murs pour une scène sans marge (padding 0), une case = `gridSize` px.
 * Les courbes sont découpées en segments droits ; chaque porte (ou porte secrète)
 * devient un mur à part, tendu entre ses deux bords. Tous portent un drapeau qui
 * permet de les remplacer à la mise à jour de la scène.
 */
export function buildWallData(map, { gridSize = map.gridSize, tolerance = EXPORT_TOLERANCE } = {}) {
  const px = ([x, y]) => [Math.round(x * gridSize * 10) / 10, Math.round(y * gridSize * 10) / 10];
  const out = [];
  let low = false;
  const push = (a, b, door) => {
    const c = [...px(a), ...px(b)];
    if (c[0] === c[2] && c[1] === c[3]) return;
    // Margelle d'un puits, bord d'une fontaine : on ne passe pas, mais on voit et on entend par-dessus.
    out.push({ c, door, ...(low ? { sight: 0, light: 0, sound: 0 } : {}), flags: { [MODULE_ID]: { generated: true } } });
  };

  for (const wall of map.walls) {
    low = LOW_WORKS.includes(wall.style);
    const pts = wallPoints(wall, tolerance / 2);
    const cuts = map.doors.filter((d) => d.wall === wall.id).map((d) => [d.s - d.w / 2, d.s + d.w / 2]);
    for (const piece of cutIntervals(pts, wall.closed, cuts)) {
      const simple = rdp(piece, tolerance / 2);
      for (let k = 0; k + 1 < simple.length; k++) push(simple[k], simple[k + 1], DOOR.NONE);
    }
  }
  low = false;
  // Pied des falaises : on ne l'escalade pas (la partie hors de la carte est laissée).
  const inside = ([x, y]) => x >= 0 && y >= 0 && x <= map.width && y <= map.height;
  for (const cliff of map.cliffs ?? []) {
    if (cliff.wall === false) continue;
    const pts = cliff.nodes.map((n) => [n.x, n.y]);
    if (cliff.closed) pts.push(pts[0]);
    for (let k = 0; k + 1 < pts.length; k++) if (inside(pts[k]) || inside(pts[k + 1])) push(clampPt(map, pts[k]), clampPt(map, pts[k + 1]), DOOR.NONE);
  }
  // Bords des tranchées murées : ouverts aux échelles et sous les passerelles.
  const trenches = trenchRings(map, { walled: true });
  if (trenches.length) {
    const open = [];
    for (const p of map.props) if (p.type === "ladder") open.push(...poly.strokeRings([[p.x, p.y], [p.x + 0.001, p.y]], 0.7 * p.k));
    for (const q of map.paths) if (q.planks) open.push(...poly.strokeRings(flattenNodes(q.nodes, q.closed, 0.05), q.width / 2));
    const gaps = open.length ? poly.union([], open) : [], bounds = poly.rectRings(0, 0, map.width, map.height);
    for (const ring of trenches) for (const inMap of poly.clipPolyline(poly.ringPoints(ring), true, bounds, { inside: true })) {
      for (const piece of gaps.length ? poly.clipPolyline(inMap, false, gaps) : [inMap]) {
        const simple = rdp(piece, tolerance);
        for (let k = 0; k + 1 < simple.length; k++) push(simple[k], simple[k + 1], DOOR.NONE);
      }
    }
  }
  for (const door of map.doors) {
    const ends = doorEnds(map, door);
    // Une brèche est un trou : on passe et on voit au travers.
    if (ends && door.kind !== "breach") push(ends.a, ends.b, door.kind === "secret" ? DOOR.SECRET : DOOR.DOOR);
  }
  return out;
}

const clampPt = (map, [x, y]) => [Math.min(map.width, Math.max(0, x)), Math.min(map.height, Math.max(0, y))];

/**
 * Taille de l'image à produire : la scène fait `width × gridSize` px ; au-delà de `maxSide`,
 * l'image est réduite proportionnellement (Foundry l'étire à la taille de la scène).
 */
export function textureScale(map, maxSide) {
  const side = Math.max(map.width, map.height) * map.gridSize;
  const factor = side > maxSide ? maxSide / side : 1;
  return {
    sceneWidth: map.width * map.gridSize,
    sceneHeight: map.height * map.gridSize,
    scale: map.gridSize * factor,
    reduced: factor < 1
  };
}
