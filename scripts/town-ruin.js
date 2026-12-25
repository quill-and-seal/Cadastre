/**
 * L'état « ruine » d'une agglomération, abandonnée depuis longtemps : toits effondrés ou disparus, murs
 * écroulés que l'on franchit, meubles et rues repris par les plantes. Ni feu, ni sang, ni habitants.
 * Tout est fait de murs, de brèches, d'objets et de plantes ordinaires, retouchables à la main.
 */
import * as M from "./model.js";
import { TREE_BY_TYPE, TREE_PREFIX } from "./trees.js";

const pick = (list, rand) => list[Math.floor(rand() * list.length)];
const r2 = (n) => Math.round(n * 100) / 100;
/** Ce qui repousse, selon le biome : grands arbres, plantes basses. */
const FLORA = {
  plains: { trees: ["oak", "birch", "beech"], low: ["fern", "undergrowth", "grasstuft", "bush", "wildflowers", "leaffall"] },
  conifer: { trees: ["spruce", "pine", "birch"], low: ["fern", "bilberry", "grasstuft", "undergrowth", "mossrock"] },
  jungle: { trees: ["ficus", "treefern", "banana"], low: ["monstera", "undergrowth", "fern", "heliconia", "liana", "roots"] },
  dry: { trees: ["acacia"], low: ["drygrass", "dryshrub", "drygrass"] },
  cold: { trees: ["spruce", "birch"], low: ["dwarfshrub", "grasstuft", "juniper", "mossrock"] }
};
const FLORA_OF = { conifer: "conifer", taiga: "conifer", jungle: "jungle", desert: "dry", savanna: "dry", mountain: "cold", highmountain: "cold", heath: "cold" };
/** Ce que les habitants n'ont pas laissé, ou qui n'a pas tenu. */
const GONE = ["vhens", "vlaundry", "vhay", "hbasket", "hplanter"];
/** Largeur d'une brèche, en cases. */
const GAP = { house: [0.9, 1.9], wall: [2.5, 4.5] };

/**
 * @param {{houses:{pts:number[][], door:number[]|null, role:string, wall:object}[], lines:{pts:number[][], width:number}[],
 *   place:{x:number, y:number, r:number}|null, added:object[], inside:(x:number, y:number)=>boolean, polyDist:Function, road:Function, biome?:string|null}} o
 */
export function ruinTown(map, rand, { houses, lines, place, added, inside, polyDist, road, biome = "plains" }) {
  const flora = FLORA[FLORA_OF[biome] ?? "plains"], dry = FLORA_OF[biome] === "dry", marks = [], seed = () => Math.floor(rand() * 9999);
  const moss = (x, y, r) => marks.push({ k: "moss", x: r2(x), y: r2(y), r: r2(r), seed: seed(), ...(dry ? { dry: 1 } : {}) });
  // Peu de graines, de tailles et d'orientations : les mêmes dessins servent partout, l'export reste rapide.
  const step = (r) => (r < 1 ? (r < 0.45 ? 0.35 : 0.65) : r < 2.2 ? 1.8 : 3);
  /** Une plante de rayon voulu (en cases). */
  const plant = (id, x, y, r) => { const def = TREE_BY_TYPE.get(TREE_PREFIX + id); return x > 0.5 && y > 0.5 && x < map.width - 0.5 && y < map.height - 0.5 ? M.addProp(map, TREE_PREFIX + id, x, y, 90 * Math.floor(rand() * 4), Math.min(1.3, (2 * step(r)) / def.w), 1 + Math.floor(rand() * 5)) : null; };
  const low = (x, y, r = 0.35 + rand() * 0.45) => plant(pick(flora.low, rand), x, y, r);
  // Rues et cours : la moitié des objets a disparu, le reste est rongé.
  const lost = new Set(added.filter((p) => GONE.includes(p.type) || rand() < 0.4));
  map.props = map.props.filter((p) => !lost.has(p));
  for (const p of added) p.hurt = 2;
  for (const p of map.props) if (p.type === "istatue") p.hurt = 2;

  const cuts = new Map();
  for (const d of map.doors) (cuts.get(d.wall) ?? cuts.set(d.wall, []).get(d.wall)).push(d);
  /** Ouvre une brèche au milieu d'un côté du mur, loin des angles et des portes. */
  const breach = (wall, [w0, w1]) => {
    const n = wall.nodes, m = wall.closed ? n.length : n.length - 1, sides = [];
    for (let k = 0, s = 0; k < m; k++) { const a = n[k], b = n[(k + 1) % n.length], L = Math.hypot(b.x - a.x, b.y - a.y); if (L > w0 + 0.8) sides.push([s, L]); s += L; }
    for (let t = 0; t < 6 && sides.length; t++) {
      const [s0, L] = pick(sides, rand), w = Math.min(L - 0.7, w0 + rand() * (w1 - w0)), s = s0 + 0.35 + w / 2 + rand() * (L - 0.7 - w), list = cuts.get(wall.id) ?? [];
      if (list.some((d) => Math.abs(d.s - s) < (d.w + w) / 2 + 0.35)) continue;
      const d = M.addDoor(map, wall.id, s, w, "breach");
      if (d) cuts.set(wall.id, [...list, d]);
      return d;
    }
    return null;
  };

  const boxes = houses.map((h) => { const xs = h.pts.map((p) => p[0]), ys = h.pts.map((p) => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; });
  // Meubles et murs intérieurs, par maison : une grille évite de parcourir toute la carte à chaque fois.
  const cells = new Map(), key = (x, y) => `${Math.floor(x / 8)},${Math.floor(y / 8)}`;
  for (const p of map.props) (cells.get(key(p.x, p.y)) ?? cells.set(key(p.x, p.y), []).get(key(p.x, p.y))).push(p);
  const gone = new Set();
  houses.forEach((h, k) => {
    const w = h.wall, [x0, y0, x1, y1] = boxes[k], within = (x, y, m) => polyDist(h.pts, x, y) < -m;
    if (!w) return;
    delete w.smoke;
    w.hurt = 3;
    const open = !w.roof || rand() < 0.4, area = (x1 - x0) * (y1 - y0);
    if (open) delete w.roof;
    // Murs : une ou deux brèches, et la porte a souvent disparu.
    for (let n = (open ? 1 : 0) + (rand() < 0.55 ? 1 : 0) + (open && area > 60 ? 1 : 0); n-- > 0;) breach(w, GAP.house);
    for (const d of cuts.get(w.id) ?? []) if (d.kind === "door" && rand() < 0.55) d.kind = "breach";
    // Le mobilier : un tiers perdu.
    const things = [];
    for (let i = Math.floor(x0 / 8); i <= Math.floor(x1 / 8); i++) for (let j = Math.floor(y0 / 8); j <= Math.floor(y1 / 8); j++) for (const p of cells.get(`${i},${j}`) ?? []) if (!p.type.startsWith(TREE_PREFIX) && within(p.x, p.y, 0)) things.push(p);
    for (const p of things) { if (rand() < 0.33) gone.add(p); else p.hurt = 2; }
    // Un arbre a poussé au milieu d'une maison à ciel ouvert.
    const spot = (m) => { for (let t = 0; t < 12; t++) { const x = x0 + rand() * (x1 - x0), y = y0 + rand() * (y1 - y0); if (within(x, y, m)) return [x, y]; } return null; };
    const tree = open && area > 14 && rand() < 0.45 && spot(1.1);
    if (tree) {
      plant(pick(flora.trees, rand), tree[0], tree[1], 1.5 + rand() * 1.2);
      for (const p of things) if (Math.hypot(p.x - tree[0], p.y - tree[1]) < 1) gone.add(p);
      moss(tree[0], tree[1], 1.6);
    }
    for (let n = Math.round(area / (open ? 7 : 16)) + 1; n-- > 0;) { const p = spot(0.4); if (p) moss(p[0], p[1], (open ? 0.8 : 0.5) + rand() * 0.8); }
    if (open) for (let n = Math.round(area / 9); n-- > 0;) { const p = spot(0.45); if (p) low(p[0], p[1]); }
    // Dehors, au pied des murs.
    for (let n = 2 + Math.floor(rand() * 3); n-- > 0;) { const i = Math.floor(rand() * h.pts.length), a = h.pts[i], b = h.pts[(i + 1) % h.pts.length], t = rand(), x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, d = Math.hypot(x - cx, y - cy) || 1, u = x + ((x - cx) / d) * 0.6, v = y + ((y - cy) / d) * 0.6; if (road(u, v) > -0.4 && polyDist(h.pts, u, v) > 0.15) low(u, v, 0.3 + rand() * 0.4); }
  });
  map.props = map.props.filter((p) => !gone.has(p));

  // Cloisons, muraille, tours, puits et fontaines.
  const outer = new Set(houses.map((h) => h.wall?.id));
  for (const w of [...map.walls]) {
    if (outer.has(w.id) || w.cliff) continue;
    w.hurt = 3;
    if (w.style === "rampart" || w.style === "palisade") { const L = w.nodes.reduce((s, a, k) => { const b = w.nodes[(k + 1) % w.nodes.length]; return s + Math.hypot(b.x - a.x, b.y - a.y); }, 0); for (let n = Math.round(L / 28) + 1; n-- > 0;) breach(w, GAP.wall); }
    else if (!w.closed && rand() < 0.6) breach(w, GAP.house);
  }

  // Rues : la mousse gagne par les bords, des touffes percent entre les pavés.
  const away = (x, y, m) => houses.every((h, k) => x < boxes[k][0] - m || y < boxes[k][1] - m || x > boxes[k][2] + m || y > boxes[k][3] + m || polyDist(h.pts, x, y) > m);
  for (const q of lines) for (let k = 0; k + 1 < q.pts.length; k++) {
    const [ax, ay] = q.pts[k], dx = q.pts[k + 1][0] - ax, dy = q.pts[k + 1][1] - ay, L = Math.hypot(dx, dy);
    for (let s = rand() * 2.2; s < L; s += 1.6 + rand() * 2.4) {
      const e = (rand() < 0.5 ? -1 : 1) * q.width * (0.18 + rand() * 0.36), x = ax + (dx * s - dy * e) / L, y = ay + (dy * s + dx * e) / L;
      if (x < 0 || y < 0 || x > map.width || y > map.height || !away(x, y, 0.3)) continue;
      moss(x, y, 0.6 + rand() * 0.9);
      if (rand() < 0.3) low(x, y, 0.25 + rand() * 0.3);
    }
  }
  if (place) for (let n = Math.round(place.r * place.r * 0.35); n-- > 0;) {
    const a = rand() * 6.28, d = place.r * Math.sqrt(rand()), x = place.x + Math.cos(a) * d, y = place.y + Math.sin(a) * d;
    if (!away(x, y, 0.3)) continue;
    moss(x, y, 0.7 + rand() * 1.1);
    if (rand() < 0.35 && d > 2.2) low(x, y);
  }
  // Quelques arbres dans les cours, loin des murs et des rues.
  for (let t = 0, n = Math.round(houses.length * 0.8); t < houses.length * 12 && n > 0; t++) {
    const x = rand() * map.width, y = rand() * map.height;
    if (!inside(x, y) || road(x, y) < 2 || !away(x, y, 1.6)) continue;
    plant(pick(flora.trees, rand), x, y, 1.8 + rand() * 1.8); n--;
  }
  map.finish = { grime: false, marks };
}
