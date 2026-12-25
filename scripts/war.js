/**
 * Guerre de tranchées : un sous-état d'un biome de carte entière. Le biome garde son sol, son eau et
 * sa végétation ; le front passe dessus : tranchées, cratères, terre retournée, arbres hachés,
 * barbelés, abris. Pensé pour Trench Crusade (couloirs de 2 à 4 cases pour 1 case = 1 pouce).
 *
 * Trois dispositions, d'après les champs de bataille du jeu :
 *   front   : deux lignes face à face, un no man's land labouré entre elles
 *   network : des lignes parallèles reliées entre elles, on se bat surtout dedans
 *   ruins   : un village rasé, traversé par une tranchée
 *
 * Tout sort en éléments ordinaires de la carte, marqués `b` (ils partent avec le biome) : chemins
 * `trench` et `wire` (trench.js), objets (war-props.js), murs `style`. Pur : ni Foundry ni DOM.
 */
import * as M from "./model.js";
import * as poly from "./poly.js";
import { TREE_BY_TYPE, treeRadius } from "./trees.js";
import { along, churnSoil, trenchRings } from "./trench.js";

export const WAR_LAYOUTS = ["front", "network", "ruins"];
export const CHURN_SOILS = ["churn", "churnsand", "churnsnow"];
/** Biomes sans guerre : les parois d'un canyon ne se creusent pas. */
export const WARLESS = ["canyonsand", "canyonrock"];

const num = (v, min, max, d) => (v !== null && v !== "" && Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Number(v))) : d);

/** Réglages remis en forme, ou null s'il n'y a pas de guerre. */
export function normalizeWar(w) {
  if (!w || typeof w !== "object") return null;
  return { layout: WAR_LAYOUTS.includes(w.layout) ? w.layout : "front", level: num(w.level, 0.3, 2, 1), width: num(w.width, 1.5, 4, 2.4), walls: !!w.walls };
}

const segDist = (x, y, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)) : 0;
  return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
};

/** Bord d'une zone rendu irrégulier : points tous les 0,6 case, poussés au hasard. */
function roughen(rings, rand, amp) {
  return rings.map((r) => {
    const pts = poly.ringPoints(r);
    pts.push(pts[0]);
    const s = along(pts, 0.6);
    return s.length < 6 ? r : poly.pointsRing(s.map((p) => { const o = (rand() - 0.5) * 2 * amp; return [p.x - p.dy * o, p.y + p.dx * o]; }));
  });
}

/**
 * Pose le front sur la carte (dont le biome vient d'être semé).
 * @param {object} map
 * @param {() => number} rand
 * @param {{layout?:string, level?:number, width?:number, walls?:boolean}} options
 *   level : violence des combats (cratères, terre retournée, arbres hachés) ; width : largeur des
 *   tranchées (cases) ; walls : murs Foundry au bord des tranchées, ouverts aux échelles
 * @param {number[][][]} area  là où le biome peut semer (ni eau, ni pièces, ni routes, ni murs)
 */
export function addWar(map, rand, options, area) {
  const o = normalizeWar(options) ?? normalizeWar({}), { level, width: w, layout } = o;
  const W = map.width, H = map.height, flip = W === H ? rand() < 0.5 : W < H;
  // Repère du front : u le long des lignes, v d'un camp à l'autre.
  const U = flip ? H : W, V = flip ? W : H, P = (u, v) => (flip ? [v, u] : [u, v]);
  const between = (a, b) => a + rand() * (b - a), scale = (U * V) / 2304;
  const solid = poly.difference(poly.rectRings(0, 0, W, H), area);
  const lines = [], segs = [], taken = [];
  const near = (x, y) => { let d = Infinity; for (const s of segs) d = Math.min(d, segDist(x, y, s.a, s.b) - s.r); return d; };
  /** Tout l'objet tient sur un sol libre (le bord de la carte ne compte pas). */
  const dryLand = (x, y, r) => poly.pointInRings(area, x, y) && (!solid.length || [0, 1, 2, 3, 4, 5, 6, 7].every((k) => {
    const px = x + Math.cos(k * 0.785) * r, py = y + Math.sin(k * 0.785) * r;
    return px <= 0 || py <= 0 || px >= W || py >= H || poly.pointInRings(area, px, py);
  }));
  const ok = (x, y, r, gap = 0.9) => x > r * 0.5 && y > r * 0.5 && x < W - r * 0.5 && y < H - r * 0.5 && dryLand(x, y, r)
    && near(x, y) > r + gap && !taken.some((t) => Math.hypot(t.x - x, t.y - y) < t.r + r);
  const prop = (type, x, y, a = 0, k = 1) => {
    const p = M.addProp(map, type, x, y, a, k, Math.floor(rand() * 2 ** 20));
    if (p) p.b = 1;
    return p;
  };
  /** Angle d'un objet dont l'avant (le haut du dessin) regarde vers (dx, dy). */
  const face = (dx, dy) => (Math.atan2(dx, -dy) * 180) / Math.PI;
  const facing = (e) => { const [dx, dy] = P(0, e); return face(dx, dy); };

  /** Chemin de guerre, coupé là où il ne peut pas passer (eau, pièces, routes de la carte). */
  const path = (pts, width, extra, margin, min = width + 0.8) => {
    for (const piece of poly.clipPolyline(pts, false, margin, { inside: true })) {
      const L = piece.slice(1).reduce((s, p, k) => s + Math.hypot(p[0] - piece[k][0], p[1] - piece[k][1]), 0);
      if (L < min) continue;
      const q = M.addPath(map, piece.map(([x, y]) => ({ x, y })), { width, terrain: "dirt" });
      if (q) Object.assign(q, { b: true }, extra);
    }
  };
  // Les tranchées sortent de la carte : la zone permise déborde donc de ses bords.
  const outer = poly.rectRings(-3, -3, W + 3, H + 3);
  const digArea = solid.length ? poly.difference(outer, poly.offsetRings(solid, w / 2 + 0.7)) : outer;
  const wireArea = solid.length ? poly.difference(outer, poly.offsetRings(solid, 0.6)) : outer;

  const dig = (pts, width = w, kind = "line", e = 0) => {
    lines.push({ pts, width, kind, e });
    for (let k = 0; k + 1 < pts.length; k++) segs.push({ a: pts[k], b: pts[k + 1], r: width / 2 });
    path(pts, width, { trench: true, ...(o.walls ? { walled: true } : {}) }, digArea, solid.length && kind !== "post" ? width + 2 : 1);
  };

  /** Ligne de feu crénelée : des saillants de tir, coupés de pare-éclats en retrait. e : côté ennemi. */
  const fireLine = (v0, e) => {
    const bays = [], backs = [], pts = [], depth = w + between(0.7, 1.3), amp = between(0.4, 1.4), ph = rand() * 6.28;
    let u = -2 - rand() * 4, forward = rand() < 0.5;
    while (u < U + 3) {
      const len = forward ? between(5, 8.5) : w + between(1.6, 3), v = v0 + Math.sin(u * 0.13 + ph) * amp - (forward ? 0 : e * depth);
      const jit = () => (rand() - 0.5) * 0.35;
      pts.push(P(u + jit(), v + jit()), P(u + len + jit(), v + jit()));
      (forward ? bays : backs).push({ u: u + len / 2, v, len });
      u += len;
      forward = !forward;
    }
    dig(pts, w, "fire", e);
    return { bays, backs, v0, e };
  };
  /** Boyau en zigzag entre deux lignes. */
  const boyau = (u0, va, u1, vb) => {
    const n = Math.max(2, Math.round(Math.abs(vb - va) / 3)), pts = [];
    for (let k = 0; k <= n; k++) { const t = k / n; pts.push(P(u0 + (u1 - u0) * t + (k && k < n ? (k % 2 ? 1 : -1) * between(0.7, 1.4) : 0), va + (vb - va) * t)); }
    dig(pts, Math.max(1.5, w * 0.8), "comm");
  };
  const inner = (list, m = 3) => list.filter((q) => q.u > m && q.u < U - m);
  const choose = (list, n) => { const out = [...list]; for (let k = out.length - 1; k > 0; k--) { const j = Math.floor(rand() * (k + 1)); [out[k], out[j]] = [out[j], out[k]]; } return out.slice(0, n); };

  /* ---------- tracé ---------- */
  const fronts = [];
  let noMan = [0, V];
  if (layout === "ruins") {
    fronts.push(fireLine(V * between(0.42, 0.58), rand() < 0.5 ? 1 : -1));
  } else if (layout === "network") {
    const n = Math.max(2, Math.round(V / 13));
    for (let k = 0; k < n; k++) fronts.push(fireLine((V * (k + 0.5)) / n, k < n / 2 ? 1 : -1));
    for (let k = 0; k + 1 < n; k++) for (const q of choose(inner(fronts[k].backs.concat(fronts[k].bays)), Math.max(2, Math.round(U / 20)))) boyau(q.u, q.v, Math.min(U - 2, Math.max(2, q.u + between(-3, 3))), fronts[k + 1].v0);
  } else {
    const half = Math.min(V * 0.25, 30);
    for (const e of [1, -1]) {
      const v0 = e === 1 ? V / 2 - half : V / 2 + half, line = fireLine(v0, e);
      fronts.push(line);
      // Lignes de soutien derrière, reliées par des boyaux.
      const room = e === 1 ? v0 : V - v0;
      let prev = line;
      for (let k = 1, d = 9; k <= 3 && d + 1.5 < room; k++, d += 13) {
        const v = v0 - e * d, ph = rand() * 6.28, pts = [];
        for (let u = -3; u <= U + 5; u += 5) pts.push(P(u, v + Math.sin(u * 0.17 + ph) * 0.8));
        dig(pts, Math.max(1.5, w * 0.9), "support");
        const from = prev.backs ? inner(prev.backs) : Array.from({ length: Math.ceil(U / 8) }, (_, i) => ({ u: 4 + i * 8, v: prev.v0 }));
        for (const q of choose(from, Math.max(2, Math.round(U / 22)))) boyau(q.u, q.v, Math.min(U - 2, Math.max(2, q.u + between(-3, 3))), v);
        prev = { v0: v };
      }
      // Sapes : elles avancent vers l'ennemi jusqu'à un poste d'écoute.
      for (const q of choose(inner(line.bays, 5), Math.max(1, Math.round(U / 26)))) {
        const L = Math.min(half * 0.45, between(4, 7)), du = between(-1.5, 1.5), tip = q.v + e * L;
        dig([P(q.u, q.v), P(q.u + du * 0.4, q.v + e * L * 0.5), P(q.u + du, tip)], Math.max(1.5, w * 0.7), "sap");
        dig([P(q.u + du - 1.3, tip), P(q.u + du + 1.3, tip)], Math.max(1.5, w * 0.8), "post");
        q.sap = true;
      }
    }
    noMan = [V / 2 - half + w, V / 2 + half - w];
  }

  /* ---------- le long des lignes ---------- */
  // Une ligne coupée par l'eau ou une maison : rien n'est posé là où la tranchée n'existe pas.
  const dug = trenchRings(map), inTrench = (u, v) => poly.pointInRings(dug, ...P(u, v));
  const reserve = (x, y, r) => taken.push({ x, y, r });
  /** Objet adossé à une ligne, du côté `s` de v (devant : e, derrière : -e). */
  const beside = (type, u, v, s, half, r, turn = 0) => {
    const [x, y] = P(u, v + s * (w / 2 + half));
    if (!inTrench(u, v) || !dryLand(x, y, half) || near(x, y) < half - 0.35 || taken.some((t) => Math.hypot(t.x - x, t.y - y) < t.r + r)) return false;
    reserve(x, y, r);
    return !!prop(type, x, y, facing(s) + turn, 1);
  };
  for (const F of fronts) {
    const bays = inner(F.bays, 2);
    bays.forEach((q, k) => {
      // Échelle d'assaut contre le parapet, abri derrière, mitrailleuse de temps en temps.
      if (!q.sap || q.len > 6) {
        const u = q.u + (q.sap ? 2.2 : between(-1, 1) * 1.2), [x, y] = P(u, q.v + F.e * (w / 2 - 0.15));
        if (inTrench(u, q.v)) { prop("ladder", x, y, facing(F.e)); reserve(...P(u, q.v + F.e * (w / 2 + 0.7)), 0.5); }
      }
      if (k % 2 === 0) beside("dugout", q.u + between(-0.8, 0.8), q.v, -F.e, 1.15, 1.5);
      else if (rand() < 0.55) beside("shells", q.u + between(-1, 1), q.v, -F.e, 1.2, 0.8, 90);
    });
    // Nids de mitrailleuse devant le parapet : un par vingtaine de cases, là où il y a la place.
    let guns = Math.max(1, Math.round(U / 24));
    for (const q of choose(bays, bays.length)) for (const du of [-1.6, 1.6, 0]) if (guns > 0 && beside("mgnest", q.u + du, q.v, F.e, 1.45, 1.4)) { guns--; break; }
    // Passerelles jetées par-dessus la tranchée.
    for (const q of choose(inner(F.backs), Math.max(1, Math.round(U / 30)))) {
      const a = P(q.u, q.v - w / 2 - 0.9), b = P(q.u, q.v + w / 2 + 0.9);
      if (inTrench(q.u, q.v) && poly.pointInRings(area, ...a) && poly.pointInRings(area, ...b)) path([a, b], 1.1, { planks: true }, wireArea);
    }
  }
  // Fond des tranchées : braseros, ossements.
  for (const l of lines) for (const p of along(l.pts, 9, 3 + rand() * 5)) {
    if (p.x < 1 || p.y < 1 || p.x > W - 1 || p.y > H - 1 || !poly.pointInRings(dug, p.x, p.y) || rand() < 0.35) continue;
    const side = (rand() < 0.5 ? -1 : 1) * (l.width / 2 - 0.62);
    prop(rand() < 0.6 ? "brazier" : "bones", p.x - p.dy * side, p.y + p.dx * side, rand() * 360, 0.62);
  }

  /* ---------- gros éléments ---------- */
  const spot = (r, [v0, v1] = [0, V], gap = 0.9, tries = 60) => {
    for (let t = 0; t < tries; t++) { const u = between(r, U - r), v = between(Math.max(r * 0.6, v0), Math.min(V - r * 0.6, v1)), [x, y] = P(u, v); if (ok(x, y, r, gap)) return [x, y, v]; }
    return null;
  };
  const put = (type, r, band, a, k = 1, gap = 0.9) => { const s = spot(r, band, gap); if (!s) return null; reserve(s[0], s[1], r); prop(type, s[0], s[1], typeof a === "function" ? a(s[2]) : a ?? rand() * 360, k); return s; };
  const many = (n) => Math.max(1, Math.round(n * scale));

  const ruin = (x, y, k) => {
    const a = Math.round(between(-14, 14)) + (rand() < 0.5 ? 90 : 0), c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180), hw = 3 * k, hh = 2.5 * k;
    prop("ruinfloor", x, y, a, k);
    const at = (px, py) => ({ x: x + px * c - py * s, y: y + px * s + py * c }), C = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
    const gone = Math.floor(rand() * 4);
    // Des angles debout ; les murs entre eux sont tombés plus ou moins loin, un angle a disparu.
    C.forEach((p, i) => {
      if (i === gone) return;
      const q = C[(i + 1) % 4], o2 = C[(i + 3) % 4], arm = (t, k2) => at(p[0] + (t[0] - p[0]) * k2, p[1] + (t[1] - p[1]) * k2);
      const wall = M.addWall(map, [arm(o2, between(0.16, 0.42)), at(...p), arm(q, rand() < 0.3 ? 0.62 : between(0.16, 0.42))]);
      if (wall) Object.assign(wall, { b: 1, style: "ruin" });
    });
    for (let i = 0; i < 2; i++) { const p = C[gone], t = rand() * 0.4; prop("rubble", ...Object.values(at(p[0] * (1 - t), p[1] * (1 - t))), rand() * 360, 0.6 + rand() * 0.4); }
    reserve(x, y, Math.hypot(hw, hh) + 0.4);
  };
  for (let k = 0, n = layout === "ruins" ? many(8) : layout === "front" ? many(1) : 0; k < n; k++) {
    const q = between(0.75, 1.35), s = spot(3.9 * q, undefined, 0.6, 120);
    if (s) ruin(s[0], s[1], q);
  }
  // Blockhaus derrière la première ligne (devant, faute de place), l'entrée tournée vers l'arrière.
  let lost = 1;
  const bunker = (F) => {
    const band = F.e === 1 ? [0, F.v0 + 4] : [F.v0 - 4, V], s = spot(3.1, band, 0.4, 150) ?? (lost-- > 0 ? spot(3.1, undefined, 0.4, 100) : null);
    if (!s) return;
    const [x, y] = s, c = (facing(F.e) * Math.PI) / 180, at = (px, py) => ({ x: x + px * Math.cos(c) - py * Math.sin(c), y: y + px * Math.sin(c) + py * Math.cos(c) });
    const floor = prop("ruinfloor", x, y, facing(F.e), 0.78);
    if (floor) floor.s &= ~1; // dallage, pas plancher
    const wall = M.addWall(map, [at(1, 2), at(2.4, 2), at(2.4, -1.4), at(1.7, -2.1), at(-1.7, -2.1), at(-2.4, -1.4), at(-2.4, 2), at(-1, 2)]);
    if (wall) Object.assign(wall, { b: 1, style: "concrete" });
    prop("shells", ...Object.values(at(1.4, 0.9)), facing(F.e), 0.8);
    prop("mortar", ...Object.values(at(-1.1, 0.5)), facing(F.e), 0.6);
    reserve(x, y, 3.2);
  };
  for (const F of fronts) if (layout !== "ruins") for (let k = 0; k < Math.max(1, Math.round(U / 60)); k++) bunker(F);

  const mid = layout === "front" ? noMan : [0, V];
  const relics = choose(["tank", "shrine", "calvary"], 3);
  for (let k = 0, n = Math.max(2, Math.round(2 * Math.sqrt(scale))); k < n; k++) {
    const t = relics[k % 3];
    put(t, t === "tank" ? 4.2 : t === "calvary" ? 2.9 : 2.1, mid, t === "shrine" ? 0 : undefined);
  }
  for (let k = 0; k < many(layout === "front" ? 2 : 1); k++) {
    const F = fronts[k % fronts.length], band = layout === "front" ? (F.e === 1 ? [0, F.v0] : [F.v0, V]) : undefined;
    put(k % 2 ? "mortar" : "howitzer", k % 2 ? 1.2 : 2.3, band, facing(F.e), 1, 0.5);
  }
  for (let k = 0; k < many(3); k++) { const s = put("grave", 0.9, layout === "front" && rand() < 0.6 ? (rand() < 0.5 ? [0, noMan[0]] : [noMan[1], V]) : undefined, between(-12, 12)); if (s) for (let j = 1; j < 4; j++) { const x = s[0] + j * 1.35, y = s[1] + between(-0.2, 0.2); if (ok(x, y, 0.55, 0.6)) { prop("grave", x, y, between(-12, 12), between(0.85, 1)); reserve(x, y, 0.6); } } }
  for (let k = 0; k < many(3); k++) put("barricade", 1.5, mid, facing(rand() < 0.5 ? 1 : -1) + between(-20, 20));

  /* ---------- barbelés ---------- */
  const wires = [];
  if (layout !== "ruins") for (const F of fronts) {
    const rows = layout === "front" ? [5.2, 7.2] : [w / 2 + 2.4];
    rows.forEach((d, row) => {
      for (let u = between(-2, 3); u < U;) {
        const L = between(8, 15), pts = [], ph = rand() * 6.28;
        for (let t = 0; t <= L; t += 1.4) pts.push(P(u + t, F.v0 + F.e * d + Math.sin((u + t) * 0.5 + ph) * 0.45));
        // Les morceaux qui toucheraient une tranchée ou un gros objet sont laissés.
        let run = [];
        const flush = () => { if (run.length > 2) { wires.push(run); path(run, 1, { wire: true }, wireArea); } run = []; };
        for (const p of pts) { if (near(...p) > 1 && !taken.some((q) => Math.hypot(q.x - p[0], q.y - p[1]) < q.r + 0.5)) run.push(p); else flush(); }
        flush();
        u += L + between(1.4, 3) + (row ? 2 : 0);
      }
    });
  }
  const onWire = (x, y, r) => wires.some((l) => l.some((p) => Math.hypot(p[0] - x, p[1] - y) < r + 0.7));
  for (let k = 0; k < many(3); k++) { const s = spot(1.4, mid); if (s && !onWire(s[0], s[1], 1.4)) { reserve(s[0], s[1], 1.4); prop("hedgehog", s[0], s[1], (P(1, 0)[0] ? 0 : 90) + between(-25, 25)); } }

  /* ---------- cratères et terre retournée ---------- */
  const dry = churnSoil(map.biome?.id) === "churnsand";
  const holes = [], craterN = Math.round((U * (mid[1] - mid[0]) * (layout === "front" ? 0.034 : 0.016) + U * V * 0.004) * level);
  for (let k = 0; k < craterN; k++) {
    const big = rand(), r = 0.45 + big * big * big * 1.9, s = spot(r, rand() < 0.85 ? mid : undefined, 0.45, 12);
    if (!s || holes.some((h) => Math.hypot(h[0] - s[0], h[1] - s[1]) < (h[2] + r) * 0.85) || (r > 0.7 && onWire(s[0], s[1], r * 0.6))) continue;
    holes.push([s[0], s[1], r]);
    const hole = prop("crater", s[0], s[1], 0, r / 1.12);
    if (hole && dry) hole.s -= hole.s % 3; // sable : pas d'eau au fond
  }
  for (let k = 0; k < many(3); k++) { const s = spot(0.7, mid); if (s) prop("bones", s[0], s[1], rand() * 360, between(0.8, 1)); }

  const spots = [];
  const blobAt = (x, y, r) => spots.push(poly.pointsRing(Array.from({ length: 12 }, (_, k) => { const a = (k / 12) * 6.283, q = r * between(0.72, 1.2); return [x + Math.cos(a) * q, y + Math.sin(a) * q]; })));
  for (const [x, y, r] of holes) blobAt(x, y, r * 1.45 + 0.3);
  for (const t of taken) blobAt(t.x, t.y, t.r + 0.5);
  for (let k = 0, n = Math.round(((U * (mid[1] - mid[0])) / 26) * level * (layout === "front" ? 0.6 : 0.4)); k < n; k++) blobAt(...P(between(0, U), between(mid[0], mid[1])), between(1.2, 3.2));
  for (const l of lines) spots.push(...poly.strokeRings(l.pts, l.width / 2 + 1.1));
  for (const l of wires) spots.push(...poly.strokeRings(l, 0.8));
  const churned = poly.intersection(poly.union([], roughen(poly.union([], spots), rand, 0.3)), area);
  if (churned.length) M.paintArea(map, churned, churnSoil(map.biome?.id));

  /* ---------- végétation ---------- */
  const stumps = [];
  map.props = map.props.filter((p) => {
    const def = p.b ? TREE_BY_TYPE.get(p.type) : null;
    if (!def) return true;
    const r = treeRadius(def, p.k), big = r > 0.9, d = near(p.x, p.y);
    if (d < r * 0.85 + 0.6 || taken.some((t) => Math.hypot(t.x - p.x, t.y - p.y) < t.r + r * 0.6)) { if (big) stumps.push(p); return false; }
    const inMud = poly.pointInRings(churned, p.x, p.y), v = flip ? p.x : p.y, hot = v > mid[0] && v < mid[1];
    if (rand() >= (inMud ? 1 : Math.min(0.97, (hot ? 0.4 : 0.1) + 0.25 * level))) return true;
    if (big) stumps.push(p);
    return false;
  });
  // Les arbres hachés laissent un moignon ; un sol sans arbre en garde quelques-uns quand même.
  for (let k = 0; k < many(5); k++) stumps.push({ x: rand() * W, y: rand() * H });
  for (const p of stumps) if (rand() < 0.85 && ok(p.x, p.y, 0.5, 0.75) && !holes.some((h) => Math.hypot(h[0] - p.x, h[1] - p.y) < h[2] + 0.4) && !onWire(p.x, p.y, 0.3)) {
    prop("splinter", p.x, p.y, rand() * 360, between(0.75, 1.35));
    reserve(p.x, p.y, 0.7);
  }
  return { trenches: lines.length, craters: holes.length, width: w };
}
