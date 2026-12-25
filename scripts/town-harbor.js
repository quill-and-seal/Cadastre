/**
 * Bord de l'eau d'une agglomération : rivage, quai pavé au bout d'une route, pontons, bateaux et
 * matériel de port. L'eau est un sol ordinaire (elle s'anime dans la scène) ; les objets se retouchent
 * à la main ; dalles, bordure et tabliers de planches sont dans map.finish.
 */
import * as M from "./model.js";
import * as poly from "./poly.js";
import { flattenNodes, rdp } from "./curves.js";
import { PROP_BY_ID } from "./catalog.js";
import { TREE_BY_TYPE } from "./trees.js";
import { MAX_CELLS } from "./constants.js";

/** Profondeur du quai, et eau voulue devant lui (cases). */
const QUAY = 5.5, WATER = 24, SHORT = 14;
/** Directions du large : est, sud, ouest, nord. */
const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]];

/**
 * Ajoute l'eau sur un côté de la carte.
 * @param {object} map  carte déjà générée
 * @param {() => number} rand
 * @param {{centre:number[], attacked?:boolean, ruin?:boolean}} o
 * @returns {boolean}  false : pas assez de place entre les maisons et le bord
 */
export function addHarbor(map, rand, { centre, attacked = false, ruin = false }) {
  const built = map.walls.flatMap((w) => w.nodes), roads = map.paths.map((q) => flattenNodes(q.nodes, q.closed, 0.05));
  const plans = SIDES.map(([nx, ny]) => {
    // Repère du rivage : t le long de l'eau (l'eau à droite), v vers le large.
    const at = (t, v) => [ny * t + nx * v, -nx * t + ny * v], reach = Math.max(...built.map((p) => p.x * nx + p.y * ny), centre[0] * nx + centre[1] * ny);
    const edge = nx + ny > 0 ? map.width * nx + map.height * ny : 0, line = reach + QUAY + 2;
    // Vers l'est et le sud la carte peut s'agrandir (seulement s'il ne s'y ajoute que de l'eau).
    const room = nx + ny > 0 && line + 2 < edge ? Math.max(edge, Math.min(MAX_CELLS, line + WATER)) : edge;
    let cross = null;
    for (const q of roads) for (let k = 0; k + 1 < q.length; k++) {
      const [a, b] = [q[k], q[k + 1]], va = a[0] * nx + a[1] * ny - line, vb = b[0] * nx + b[1] * ny - line;
      if (va * vb < 0) { const s = va / (va - vb); cross ??= (a[0] + (b[0] - a[0]) * s) * ny - (a[1] + (b[1] - a[1]) * s) * nx; }
    }
    return { nx, ny, at, line, edge: room, cross, deep: room - line };
  }).filter((p) => p.deep >= SHORT);
  const plan = plans.sort((a, b) => (b.cross !== null) - (a.cross !== null) || b.deep - a.deep)[0];
  if (!plan) return false;
  const { nx, ny, at, line, edge } = plan;
  if (nx > 0) M.resizeMap(map, Math.max(map.width, Math.ceil(edge)), map.height);
  if (ny > 0) M.resizeMap(map, map.width, Math.max(map.height, Math.ceil(edge)));
  // Étendue du rivage, d'un bord de la carte à l'autre.
  const ends = [[0, 0], [map.width, map.height]].map(([x, y]) => x * ny - y * nx).sort((a, b) => a - b), span = ends[1] - ends[0];
  const half = Math.min(30, Math.max(11, span * 0.16)), t0 = Math.min(ends[1] - half - 3, Math.max(ends[0] + half + 3, plan.cross ?? centre[0] * ny - centre[1] * nx));
  // Rivage : droit au quai, puis de plus en plus sinueux ; il ne remonte jamais vers les maisons.
  const ph = [rand() * 6.28, rand() * 6.28];
  const shore = (t) => { const k = Math.min(1, Math.max(0, (Math.abs(t - t0) - half) / 14)); return line + k * k * (3 - 2 * k) * (1.8 + 1.6 * Math.sin(t * 0.13 + ph[0]) + 0.9 * Math.sin(t * 0.31 + ph[1])); };
  const bank = [];
  for (let t = ends[0] - 1; t <= ends[1] + 1; t += 1) bank.push(at(t, shore(t)));
  const far = edge + 2, water = [poly.pointsRing([...bank, at(ends[1] + 1, far), at(ends[0] - 1, far)])];
  const rect = (a, b, v0, v1) => poly.pointsRing([at(a, v0), at(b, v0), at(b, v1), at(a, v1)]), quay = [rect(t0 - half, t0 + half, line - QUAY, line)];
  M.paintArea(map, water, "water");
  M.paintArea(map, quay, "cobble");

  // Les routes s'arrêtent au quai ou au rivage ; plus rien ne pousse là.
  const zone = poly.union(water, quay), kept = [];
  map.paths.forEach((q, k) => {
    if (!roads[k].some(([x, y]) => poly.pointInRings(zone, x, y))) return kept.push(q);
    for (const piece of poly.clipPolyline(roads[k], q.closed, zone)) {
      const nodes = rdp(piece, 0.04).map(([x, y]) => ({ x, y }));
      if (nodes.length > 1) kept.push({ ...q, id: kept.some((o) => o.id === q.id) ? `${q.id}-${kept.length}` : q.id, closed: false, nodes });
    }
  });
  map.paths = kept;
  const bare = poly.offsetRings(zone, 0.7), clear = poly.offsetRings(quay, 4.5);
  map.props = map.props.filter((p) => !poly.pointInRings(TREE_BY_TYPE.get(p.type)?.canopy ? clear : bare, p.x, p.y) && !poly.pointInRings(bare, p.x, p.y));
  // Une route qui ne venait pas jusqu'ici : on la prolonge depuis la plus proche.
  if (plan.cross === null) {
    const goal = at(t0, line - QUAY), near = kept.flatMap((q) => q.nodes).sort((a, b) => Math.hypot(a.x - goal[0], a.y - goal[1]) - Math.hypot(b.x - goal[0], b.y - goal[1]))[0];
    if (near) M.addPath(map, [near, { x: goal[0], y: goal[1] }], { width: 2.4, terrain: "dirt" });
  }

  const F = (map.finish ??= { grime: false }), seed = () => Math.floor(rand() * 9999), r2 = (n) => Math.round(n * 100) / 100, deg = (Math.atan2(ny, nx) * 180) / Math.PI;
  const hits = attacked || ruin ? Array.from({ length: 3 }, () => { const [x, y] = at(t0 + (rand() - 0.5) * half * 1.7, line - 0.7 - rand() * 3); return { x: r2(x), y: r2(y), r: r2(0.7 + rand() * 0.5) }; }) : [];
  const guide = [at(t0 - half, line - 0.02), at(t0, line - 0.02), at(t0 + half, line - 0.02)].map((p) => p.map(r2));
  F.paving = [...(F.paving ?? []), { guide, from: 0.6, to: 2.1, course: 0.75, len: [1, 1.7], hits, seed: seed() }];
  F.coping = [...(F.coping ?? []), { guide, width: 0.62, drop: 0.34, hits, seed: seed() }];
  // Ruine : le quai est disjoint et moussu, sans trace de feu.
  if (ruin) F.marks = [...(F.marks ?? []).filter((m) => m.k !== "moss" || m.x * nx + m.y * ny < line - m.r), ...Array.from({ length: Math.round(half * 1.6) }, () => { const [x, y] = at(t0 + (rand() * 2 - 1) * half, line - 0.4 - rand() * (QUAY - 0.8)); return { k: "moss", x: r2(x), y: r2(y), r: r2(0.5 + rand() * 0.9), seed: seed() }; })];
  if (attacked) { F.marks = [...(F.marks ?? []), ...hits.map((h) => ({ k: "impact", ...h, seed: seed() }))]; F.soot = [...(F.soot ?? []), ...hits.map((h) => ({ ...h, r: r2(h.r * 1.7) }))]; }

  // Objets : ni l'un sur l'autre, ni en travers de l'arrivée de la route.
  const taken = hits.map((h) => [h.x * ny - h.y * nx, h.x * nx + h.y * ny, h.r]);
  const put = (type, t, v, turn = 0, k = 1) => {
    const def = PROP_BY_ID.get(type), r = (Math.min(def.w, def.h) * 0.5 + Math.max(def.w, def.h) * 0.5) * 0.5 * k;
    if (taken.some((q) => Math.hypot(q[0] - t, q[1] - v) < q[2] + r)) return null;
    taken.push([t, v, r]);
    if (ruin && (type === "hcog" || type === "hbasket" || rand() < 0.45)) return null;
    const [x, y] = at(t, v), p = M.addProp(map, type, x, y, deg - 90 + turn, k, Math.floor(rand() * 997));
    if (p && attacked && rand() < 0.45) p.hurt = 1;
    if (p && ruin) p.hurt = 2;
    return p;
  };

  // Pontons, et les bateaux à leur bord ; l'eau s'arrête sous les planches.
  const n = half > 20 ? 3 : 2, deep = edge - line, piers = Array.from({ length: n }, (_, k) => ({ t: t0 - half + ((k + 0.5) * 2 * half) / n + (rand() - 0.5) * 2, length: Math.min(deep - 4, 9 + rand() * 5), width: 2.4 }));
  F.decks = F.decks ?? [];
  // Grue entre deux pontons, le bras au-dessus de l'eau.
  put("hcrane", n === 3 ? t0 + (rand() < 0.5 ? -1 : 1) * half * 0.34 : t0, line + 0.5, 180, 0.9);
  for (const [k, p] of piers.entries()) {
    const [x, y] = at(p.t, line - 0.35), broken = ruin || (attacked && rand() < 0.7) ? (ruin ? [0.3, 0.62, 0.9] : [0.35 + rand() * 0.4]).map((q) => at(p.t + (rand() - 0.5), line + p.length * q)).map(([u, v]) => ({ x: r2(u), y: r2(v), r: 0.9 })) : [];
    M.paintArea(map, [rect(p.t - p.width / 2, p.t + p.width / 2, line - 0.4, line - 0.35 + p.length)], "wood");
    F.decks.push({ x: r2(x), y: r2(y), a: deg, length: r2(p.length), width: p.width, hits: broken, seed: seed() });
    taken.push([p.t, line - 1, 1.5]);
    const beside = p.width / 2 + 1.35;
    // Un navire marchand au premier ponton, s'il y a assez de fond et de place.
    const ship = k === 0 && deep > 18 && put("hcog", p.t + p.width / 2 + 3.1, line + 8, 180);
    if (ship && attacked) {
      const [x, y] = [r2(ship.x), r2(ship.y)];
      ship.hurt = 1;
      F.soot = [...(F.soot ?? []), { x, y, r: 2, top: true }];
      F.smoke = [...(F.smoke ?? []), { x: r2(x + 0.4), y: r2(y - 0.8), r: 0.9, len: 5, a: -0.75, seed: seed() }];
      F.fires = [...(F.fires ?? []), { x, y, r: 1.1, a: -1.05, seed: seed() }];
    }
    for (const side of [-1, 1]) for (const v of [3, 7.6]) if (v < p.length - 1 && rand() < 0.7) put("hrowboat", p.t + side * (beside + rand() * 0.2), line + v, (rand() < 0.5 ? 0 : 180) + (rand() - 0.5) * 14);
    if (rand() < 0.8) put(["hrope", "hbasket", "hcrates"][Math.floor(rand() * 3)], p.t + 0.3, line + p.length - 1.5, rand() * 360, 0.7);
  }
  // Quai : bittes au bord, lanternes, marchandises en tas derrière.
  taken.push([t0, line - QUAY, 2.2]);
  for (let t = t0 - half + 1.2; t < t0 + half - 1; t += 4) put("hbollard", t, line - 0.75, 0, 0.8);
  for (let t = t0 - half + 1; t < t0 + half; t += 9) put("hlamp", t, line - QUAY + 0.5);
  const goods = ["hcrates", "hbarrels", "hsacks", "hnet", "hbasket", "hcrates", "hbarrels", "hrope", "hanchor", "hcart"];
  for (let k = 0; k < half * 1.3; k++) put(goods[Math.floor(rand() * goods.length)], t0 + (rand() * 2 - 1) * (half - 1.4), line - 1.9 - rand() * (QUAY - 3), rand() * 360, 0.85);
  return true;
}
