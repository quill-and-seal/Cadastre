/**
 * Modèle d'une ville : portage JavaScript de TownGeneratorOS de watabou
 * (https://github.com/watabou/TownGeneratorOS), sous licence GPL-3.0.
 * Copyright (C) watabou ; portage (C) quill-and-seal.
 *
 * Quartiers en Voronoï autour du centre, muraille sur leur pourtour, portes, rues tracées par A*
 * sur les bords des quartiers, puis chaque quartier découpé en îlots et en bâtiments selon son
 * type (artisans, marchands, temple, marché, citadelle, fermes…). Unités : environ une case.
 */
import * as G from "./geom.js";

const { pt, dist, len } = G;

export const MAIN_STREET = 2, REGULAR_STREET = 1, ALLEY = 0.6;

class Patch {
  constructor(vertices) { this.shape = vertices.slice(); this.ward = null; this.withinWalls = false; this.withinCity = false; }
  static fromRegion(r) { return new Patch(r.vertices.map((tr) => tr.c)); }
}

/* -------------------------------------------- */
/*  Découpes                                    */
/* -------------------------------------------- */

const Cutter = {
  bisect(poly, vertex, ratio = 0.5, angle = 0, gap = 0) {
    const nx = G.next(poly, vertex), p1 = G.interpolate(vertex, nx, ratio), d = G.sub(nx, vertex);
    const c = Math.cos(angle), s = Math.sin(angle), vx = d.x * c - d.y * s, vy = d.y * c + d.x * s;
    return G.cut(poly, p1, pt(p1.x - vy, p1.y + vx), gap);
  },
  radial(poly, center = null, gap = 0) {
    center ??= G.centroid(poly);
    const out = [];
    G.forEdge(poly, (v0, v1) => {
      let s = [center, v0, v1];
      if (gap > 0) s = G.shrink(s, [gap / 2, 0, gap / 2]);
      out.push(s);
    });
    return out;
  },
  semiRadial(poly, center = null, gap = 0) {
    if (!center) { const c = G.centroid(poly); center = G.minBy(poly, (v) => dist(v, c)); }
    gap /= 2;
    const out = [];
    G.forEdge(poly, (v0, v1) => {
      if (v0 === center || v1 === center) return;
      let s = [center, v0, v1];
      if (gap > 0) s = G.shrink(s, [G.findEdge(poly, center, v0) === -1 ? gap : 0, 0, G.findEdge(poly, v1, center) === -1 ? gap : 0]);
      out.push(s);
    });
    return out;
  },
  ring(poly, thickness) {
    const slices = [];
    G.forEdge(poly, (v1, v2) => {
      const v = G.sub(v2, v1), n = G.norm(G.rotate90(v), thickness);
      slices.push({ p1: G.add(v1, n), p2: G.add(v2, n), len: len(v) });
    });
    slices.sort((a, b) => a.len - b.len);
    const peel = [];
    let p = poly;
    for (const s of slices) {
      const halves = G.cut(p, s.p1, s.p2);
      p = halves[0];
      if (halves.length === 2) peel.push(halves[1]);
    }
    return peel;
  }
};

/* -------------------------------------------- */
/*  Quartiers                                   */
/* -------------------------------------------- */

class Ward {
  constructor(model, patch) { this.model = model; this.patch = patch; this.geometry = []; }
  get kind() { return "ward"; }
  createGeometry() { this.geometry = []; }
  getCityBlock() {
    const m = this.model, inset = [], innerPatch = !m.wall || this.patch.withinWalls;
    G.forEdge(this.patch.shape, (v0, v1) => {
      if (m.wall && m.wall.bordersBy(this.patch, v0, v1)) inset.push(MAIN_STREET / 2);
      else {
        let onStreet = innerPatch && m.plaza && G.findEdge(m.plaza.shape, v1, v0) !== -1;
        if (!onStreet) onStreet = m.arteries.some((s) => s.includes(v0) && s.includes(v1));
        inset.push((onStreet ? MAIN_STREET : innerPatch ? REGULAR_STREET : ALLEY) / 2);
      }
    });
    return G.isConvex(this.patch.shape) ? G.shrink(this.patch.shape, inset) : G.buffer(this.patch.shape, inset);
  }
  filterOutskirts() {
    const m = this.model, rng = m.rng, shape = this.patch.shape, edges = [];
    const addEdge = (v1, v2, factor = 1) => {
      const dx = v2.x - v1.x, dy = v2.y - v1.y, ds = new Map();
      const d = G.maxBy(shape, (v) => { const r = (v !== v1 && v !== v2 ? G.distance2line(v1.x, v1.y, dx, dy, v.x, v.y) : 0) * factor; ds.set(v, r); return r; });
      edges.push({ x: v1.x, y: v1.y, dx, dy, d: ds.get(d) });
    };
    G.forEdge(shape, (v1, v2) => {
      if (m.arteries.some((s) => s.includes(v1) && s.includes(v2))) addEdge(v1, v2, 1);
      else {
        const n = m.getNeighbour(this.patch, v1);
        if (n && n.withinCity) addEdge(v1, v2, m.isEnclosed(n) ? 1 : 0.4);
      }
    });
    const density = shape.map((v) => m.gates.includes(v) ? 1 : m.patchByVertex(v).every((p) => p.withinCity) ? 2 * rng.float() : 0);
    this.geometry = this.geometry.filter((b) => {
      let minDist = 1;
      for (const e of edges) for (const v of b) {
        const r = G.distance2line(e.x, e.y, e.dx, e.dy, v.x, v.y) / e.d;
        if (r < minDist) minDist = r;
      }
      const w = G.interpolateWeights(shape, G.center(b));
      let p = 0;
      for (let j = 0; j < w.length; j++) p += density[j] * w[j];
      minDist /= p;
      return rng.fuzzy(1) > minDist;
    });
  }
  static createAlleys(rng, p, minSq, gridChaos, sizeChaos, emptyProb = 0.04, split = true, depth = 0) {
    let v = null, length = -1;
    G.forEdge(p, (p0, p1) => { const l = dist(p0, p1); if (l > length) { length = l; v = p0; } });
    const spread = 0.8 * gridChaos, ratio = (1 - spread) / 2 + rng.float() * spread;
    const angleSpread = (Math.PI / 6) * gridChaos * (G.square(p) < minSq * 4 ? 0 : 1);
    const b = (rng.float() - 0.5) * angleSpread;
    const halves = Cutter.bisect(p, v, ratio, b, split ? ALLEY : 0);
    let out = [];
    for (const half of halves) {
      if (G.square(half) < minSq * Math.pow(2, 4 * sizeChaos * (rng.float() - 0.5)) || depth > 30) {
        if (!rng.bool(emptyProb)) out.push(half);
      } else out = out.concat(Ward.createAlleys(rng, half, minSq, gridChaos, sizeChaos, emptyProb, G.square(half) > minSq / (rng.float() * rng.float()), depth + 1));
    }
    return out;
  }
  static createOrthoBuilding(rng, poly, minBlockSq, fill) {
    const longest = (q) => G.minBy(q, (v) => -len(G.vector(q, v)));
    const slice = (q, c1, c2, depth) => {
      const v0 = longest(q), v1 = G.next(q, v0), v = G.sub(v1, v0), ratio = 0.4 + rng.float() * 0.2;
      const p1 = G.interpolate(v0, v1, ratio);
      const c = Math.abs(G.dot(v, c1)) < Math.abs(G.dot(v, c2)) ? c1 : c2;
      let out = [];
      for (const half of G.cut(q, p1, G.add(p1, c))) {
        if (G.square(half) < minBlockSq * Math.pow(2, rng.normal() * 2 - 1) || depth > 20) { if (rng.bool(fill)) out.push(half); }
        else out = out.concat(slice(half, c1, c2, depth + 1));
      }
      return out;
    };
    if (G.square(poly) < minBlockSq) return [poly];
    const c1 = G.vector(poly, longest(poly)), c2 = G.rotate90(c1);
    for (let t = 0; t < 50; t++) { const blocks = slice(poly, c1, c2, 0); if (blocks.length) return blocks; }
    return [poly];
  }
  static rateLocation() { return 0; }
}

class CommonWard extends Ward {
  constructor(model, patch, minSq, gridChaos, sizeChaos, emptyProb = 0.04) {
    super(model, patch);
    Object.assign(this, { minSq, gridChaos, sizeChaos, emptyProb });
  }
  createGeometry() {
    const block = this.getCityBlock();
    this.geometry = block && block.length >= 3 ? Ward.createAlleys(this.model.rng, block, this.minSq, this.gridChaos, this.sizeChaos, this.emptyProb) : [];
    if (!this.model.isEnclosed(this.patch)) this.filterOutskirts();
  }
}

class CraftsmenWard extends CommonWard {
  constructor(m, p) { const r = m.rng; super(m, p, 10 + 80 * r.float() * r.float(), 0.5 + r.float() * 0.2, 0.6); }
  get kind() { return "craftsmen"; }
}
class GateWard extends CommonWard {
  constructor(m, p) { const r = m.rng; super(m, p, 10 + 50 * r.float() * r.float(), 0.5 + r.float() * 0.3, 0.7); }
  get kind() { return "gate"; }
}
class MerchantWard extends CommonWard {
  constructor(m, p) { const r = m.rng; super(m, p, 50 + 60 * r.float() * r.float(), 0.5 + r.float() * 0.3, 0.7, 0.15); }
  get kind() { return "merchant"; }
  static rateLocation(m, p) { return G.polyDistance(p.shape, m.plaza ? G.center(m.plaza.shape) : m.center); }
}
class AdministrationWard extends CommonWard {
  constructor(m, p) { const r = m.rng; super(m, p, 80 + 30 * r.float() * r.float(), 0.1 + r.float() * 0.3, 0.3); }
  get kind() { return "administration"; }
  static rateLocation(m, p) {
    return m.plaza ? (G.borders(p.shape, m.plaza.shape) ? 0 : G.polyDistance(p.shape, G.center(m.plaza.shape))) : G.polyDistance(p.shape, m.center);
  }
}
class PatriciateWard extends CommonWard {
  constructor(m, p) { const r = m.rng; super(m, p, 80 + 30 * r.float() * r.float(), 0.5 + r.float() * 0.3, 0.8, 0.2); }
  get kind() { return "patriciate"; }
  static rateLocation(m, patch) {
    let rate = 0;
    for (const p of m.patches) if (p.ward && G.borders(p.shape, patch.shape)) {
      if (p.ward instanceof Park) rate--;
      else if (p.ward instanceof Slum) rate++;
    }
    return rate;
  }
}
class Slum extends CommonWard {
  constructor(m, p) { const r = m.rng; super(m, p, 10 + 30 * r.float() * r.float(), 0.6 + r.float() * 0.4, 0.8, 0.03); }
  get kind() { return "slum"; }
  static rateLocation(m, p) { return -G.polyDistance(p.shape, m.plaza ? G.center(m.plaza.shape) : m.center); }
}
class Cathedral extends Ward {
  get kind() { return "cathedral"; }
  createGeometry() {
    const r = this.model.rng, block = this.getCityBlock();
    this.geometry = r.bool(0.4) ? Cutter.ring(block, 2 + r.float() * 4) : Ward.createOrthoBuilding(r, block, 50, 0.8);
  }
  static rateLocation(m, p) {
    if (m.plaza && G.borders(p.shape, m.plaza.shape)) return -1 / G.square(p.shape);
    return G.polyDistance(p.shape, m.plaza ? G.center(m.plaza.shape) : m.center) * G.square(p.shape);
  }
}
class Market extends Ward {
  get kind() { return "market"; }
  createGeometry() {
    const r = this.model.rng, statue = r.bool(0.6), off = statue || r.bool(0.3);
    let v0 = null, v1 = null;
    if (statue || off) {
      let l = -1;
      G.forEdge(this.patch.shape, (p0, p1) => { const d = dist(p0, p1); if (d > l) { l = d; v0 = p0; v1 = p1; } });
    }
    let object;
    if (statue) { object = G.rect(1 + r.float(), 1 + r.float()); G.rotate(object, Math.atan2(v1.y - v0.y, v1.x - v0.x)); }
    else object = G.regular(16, 1 + r.float());
    G.offset(object, off ? G.interpolate(G.centroid(this.patch.shape), G.interpolate(v0, v1), 0.2 + r.float() * 0.4) : G.centroid(this.patch.shape));
    this.geometry = [object];
    this.statue = statue;
  }
  static rateLocation(m, patch) {
    for (const p of m.inner) if (p.ward instanceof Market && G.borders(p.shape, patch.shape)) return Infinity;
    return m.plaza ? G.square(patch.shape) / G.square(m.plaza.shape) : G.polyDistance(patch.shape, m.center);
  }
}
class MilitaryWard extends Ward {
  get kind() { return "military"; }
  createGeometry() {
    const r = this.model.rng, block = this.getCityBlock();
    this.geometry = Ward.createAlleys(r, block, Math.sqrt(G.square(block)) * (1 + r.float()), 0.1 + r.float() * 0.3, 0.3, 0.25);
  }
  static rateLocation(m, p) {
    if (m.citadel && G.borders(m.citadel.shape, p.shape)) return 0;
    if (m.wall && m.wall.borders(p)) return 1;
    return !m.citadel && !m.wall ? 0 : Infinity;
  }
}
class Park extends Ward {
  get kind() { return "park"; }
  createGeometry() {
    const block = this.getCityBlock();
    this.geometry = G.compactness(block) >= 0.7 ? Cutter.radial(block, null, ALLEY) : Cutter.semiRadial(block, null, ALLEY);
  }
}
class Farm extends Ward {
  get kind() { return "farm"; }
  createGeometry() {
    const r = this.model.rng, housing = G.rect(4, 4);
    const pos = G.interpolate(G.pick(this.patch.shape, r), G.centroid(this.patch.shape), 0.3 + r.float() * 0.4);
    G.rotate(housing, r.float() * Math.PI);
    G.offset(housing, pos);
    this.geometry = Ward.createOrthoBuilding(r, housing, 8, 0.5);
  }
}
class Castle extends Ward {
  constructor(model, patch) {
    super(model, patch);
    this.wall = new CurtainWall(true, model, [patch], patch.shape.filter((v) => model.patchByVertex(v).some((p) => !p.withinCity)));
  }
  get kind() { return "castle"; }
  createGeometry() {
    const block = G.shrinkEq(this.patch.shape, MAIN_STREET * 2);
    this.geometry = Ward.createOrthoBuilding(this.model.rng, block, Math.sqrt(G.square(block)) * 4, 0.6);
  }
}

const WARDS = [
  CraftsmenWard, CraftsmenWard, MerchantWard, CraftsmenWard, CraftsmenWard, Cathedral,
  CraftsmenWard, CraftsmenWard, CraftsmenWard, CraftsmenWard, CraftsmenWard,
  CraftsmenWard, CraftsmenWard, CraftsmenWard, AdministrationWard, CraftsmenWard,
  Slum, CraftsmenWard, Slum, PatriciateWard, Market,
  Slum, CraftsmenWard, CraftsmenWard, CraftsmenWard, Slum,
  CraftsmenWard, CraftsmenWard, CraftsmenWard, MilitaryWard, Slum,
  CraftsmenWard, Park, PatriciateWard, Market, MerchantWard];

/* -------------------------------------------- */
/*  Muraille                                    */
/* -------------------------------------------- */

class CurtainWall {
  constructor(real, model, patches, reserved) {
    this.real = true;
    this.patches = patches;
    if (patches.length === 1) this.shape = patches[0].shape;
    else {
      this.shape = Model.findCircumference(patches);
      if (real) {
        const f = Math.min(1, 40 / patches.length);
        const sm = this.shape.map((v) => reserved.includes(v) ? v : G.smoothVertex(this.shape, v, f));
        this.shape.forEach((v, i) => G.setP(v, sm[i]));
      }
    }
    this.segments = this.shape.map(() => true);
    this.buildGates(real, model, reserved);
  }
  buildGates(real, model, reserved) {
    const rng = model.rng, shape = this.shape;
    this.gates = [];
    const entrances = this.patches.length > 1
      ? shape.filter((v) => !reserved.includes(v) && this.patches.filter((p) => p.shape.includes(v)).length > 1)
      : shape.filter((v) => !reserved.includes(v));
    if (!entrances.length) throw new Error("Bad walled area shape!");
    do {
      const index = rng.int(0, entrances.length), gate = entrances[index];
      this.gates.push(gate);
      if (real) {
        const outerWards = model.patchByVertex(gate).filter((w) => !this.patches.includes(w));
        if (outerWards.length === 1) {
          const outer = outerWards[0];
          if (outer.shape.length > 3) {
            const wall = G.sub(G.next(shape, gate), G.prev(shape, gate)), out = pt(wall.y, -wall.x);
            const farthest = G.maxBy(outer.shape, (v) => {
              if (shape.includes(v) || reserved.includes(v)) return -Infinity;
              const dir = G.sub(v, gate);
              return G.dot(dir, out) / len(dir);
            });
            G.replace(model.patches, outer, G.split(outer.shape, gate, farthest).map((h) => new Patch(h)));
          }
        }
      }
      if (index === 0) { entrances.splice(0, 2); entrances.pop(); }
      else if (index === entrances.length - 1) { entrances.splice(index - 1, 2); entrances.shift(); }
      else entrances.splice(index - 1, 3);
    } while (entrances.length >= 3);
    if (!this.gates.length) throw new Error("Bad walled area shape!");
    if (real) for (const gate of this.gates) G.setP(gate, G.smoothVertex(shape, gate));
  }
  buildTowers() {
    this.towers = [];
    if (!this.real) return;
    const n = this.shape.length;
    for (let i = 0; i < n; i++) {
      const t = this.shape[i];
      if (!this.gates.includes(t) && (this.segments[(i + n - 1) % n] || this.segments[i])) this.towers.push(t);
    }
  }
  getRadius() { return Math.max(0, ...this.shape.map(len)); }
  bordersBy(p, v0, v1) {
    const i = this.patches.includes(p) ? G.findEdge(this.shape, v0, v1) : G.findEdge(this.shape, v1, v0);
    return i !== -1 && this.segments[i];
  }
  borders(p) {
    const within = this.patches.includes(p), n = this.shape.length;
    for (let i = 0; i < n; i++) if (this.segments[i]) {
      const v0 = this.shape[i], v1 = this.shape[(i + 1) % n];
      if ((within ? G.findEdge(p.shape, v0, v1) : G.findEdge(p.shape, v1, v0)) !== -1) return true;
    }
    return false;
  }
}

/* -------------------------------------------- */
/*  Réseau des rues                             */
/* -------------------------------------------- */

class Topology {
  constructor(model) {
    this.graph = new G.Graph();
    this.pt2node = new Map();
    this.node2pt = new Map();
    this.inner = [];
    this.outer = [];
    let blocked = [];
    if (model.citadel) blocked = blocked.concat(model.citadel.shape);
    if (model.wall) blocked = blocked.concat(model.wall.shape);
    this.blocked = new Set(G.difference(blocked, model.gates));
    const border = model.border.shape;
    for (const p of model.patches) {
      let v1 = G.last(p.shape), n1 = this.process(v1);
      for (let i = 0; i < p.shape.length; i++) {
        const v0 = v1, n0 = n1;
        v1 = p.shape[i]; n1 = this.process(v1);
        if (n0 && !border.includes(v0)) G.addUnique(p.withinCity ? this.inner : this.outer, n0);
        if (n1 && !border.includes(v1)) G.addUnique(p.withinCity ? this.inner : this.outer, n1);
        if (n0 && n1) G.Graph.link(n0, n1, dist(v0, v1));
      }
    }
  }
  process(v) {
    let n = this.pt2node.get(v);
    if (!n) { n = this.graph.add(); this.pt2node.set(v, n); this.node2pt.set(n, v); }
    return this.blocked.has(v) ? null : n;
  }
  buildPath(from, to, exclude = null) {
    const path = this.graph.aStar(this.pt2node.get(from), this.pt2node.get(to), exclude);
    return path ? path.map((n) => this.node2pt.get(n)) : null;
  }
}

/* -------------------------------------------- */
/*  Ville                                       */
/* -------------------------------------------- */

export class Model {
  /**
   * @param {number} nPatches  quartiers dans la ville (petit bourg 6, gros bourg 10, petite ville 15, grande ville 24)
   * @param {number} seed
   * @param {{plaza?:boolean, citadel?:boolean, walls?:boolean}} [o]  sinon tiré au hasard
   */
  constructor(nPatches = 15, seed = 1, o = {}) {
    this.rng = new G.Random(seed);
    this.nPatches = nPatches;
    this.plazaNeeded = o.plaza ?? this.rng.bool();
    this.citadelNeeded = o.citadel ?? this.rng.bool();
    this.wallsNeeded = o.walls ?? this.rng.bool();
    for (let t = 0; ; t++) {
      try { this.build(); return; } catch (e) {
        if (t > 40) throw e;
      }
    }
  }
  build() {
    this.streets = []; this.roads = [];
    this.plaza = null; this.citadel = null; this.wall = null;
    this.buildPatches();
    this.optimizeJunctions();
    this.buildWalls();
    this.buildStreets();
    this.createWards();
    for (const p of this.patches) p.ward.createGeometry();
  }
  buildPatches() {
    const rng = this.rng, sa = rng.float() * 2 * Math.PI, points = [];
    for (let i = 0; i < this.nPatches * 8; i++) {
      const a = sa + Math.sqrt(i) * 5, r = i === 0 ? 0 : 10 + i * (2 + rng.float());
      points.push(pt(Math.cos(a) * r, Math.sin(a) * r));
    }
    let v = G.Voronoi.build(points);
    for (let i = 0; i < 3; i++) {
      const toRelax = [v.points[0], v.points[1], v.points[2], v.points[this.nPatches]];
      v = G.Voronoi.relax(v, toRelax);
    }
    v.points.sort((p1, p2) => G.sign(len(p1) - len(p2)));
    const regions = v.partitioning();
    this.patches = []; this.inner = [];
    let count = 0;
    for (const r of regions) {
      const patch = Patch.fromRegion(r);
      this.patches.push(patch);
      if (count === 0) {
        this.center = G.minBy(patch.shape, len);
        if (this.plazaNeeded) this.plaza = patch;
      } else if (count === this.nPatches && this.citadelNeeded) {
        this.citadel = patch;
        this.citadel.withinCity = true;
      }
      if (count < this.nPatches) {
        patch.withinCity = true;
        patch.withinWalls = this.wallsNeeded;
        this.inner.push(patch);
      }
      count++;
    }
  }
  buildWalls() {
    const reserved = this.citadel ? this.citadel.shape.slice() : [];
    this.border = new CurtainWall(this.wallsNeeded, this, this.inner, reserved);
    if (this.wallsNeeded) { this.wall = this.border; this.wall.buildTowers(); }
    const radius = this.border.getRadius();
    this.patches = this.patches.filter((p) => G.polyDistance(p.shape, this.center) < radius * 3);
    this.gates = this.border.gates.slice();
    if (this.citadel) {
      const castle = new Castle(this, this.citadel);
      castle.wall.buildTowers();
      this.citadel.ward = castle;
      if (G.compactness(this.citadel.shape) < 0.75) throw new Error("Bad citadel shape!");
      this.gates = this.gates.concat(castle.wall.gates);
    }
  }
  static findCircumference(wards) {
    if (!wards.length) return [];
    if (wards.length === 1) return wards[0].shape.slice();
    const A = [], B = [];
    for (const w1 of wards) G.forEdge(w1.shape, (a, b) => {
      if (!wards.some((w2) => G.findEdge(w2.shape, b, a) !== -1)) { A.push(a); B.push(b); }
    });
    const out = [];
    let index = 0, guard = 0;
    do { out.push(A[index]); index = A.indexOf(B[index]); } while (index > 0 && ++guard <= A.length);
    return out;
  }
  patchByVertex(v) { return this.patches.filter((p) => p.shape.includes(v)); }
  buildStreets() {
    this.topology = new Topology(this);
    const topo = this.topology;
    for (const gate of this.gates) {
      const end = this.plaza ? G.minBy(this.plaza.shape, (v) => dist(v, gate)) : this.center;
      const street = topo.buildPath(gate, end, topo.outer);
      if (!street) throw new Error("Unable to build a street!");
      this.streets.push(street);
      if (this.border.gates.includes(gate)) {
        const dir = G.norm(gate, 1000);
        let start = null, d = Infinity;
        for (const p of topo.node2pt.values()) { const e = dist(p, dir); if (e < d) { d = e; start = p; } }
        const road = topo.buildPath(start, gate, topo.inner);
        if (road) this.roads.push(road);
      }
    }
    this.tidyUpRoads();
    for (const a of this.arteries) {
      const sm = G.smoothVertexEq(a, 3);
      for (let i = 1; i < a.length - 1; i++) G.setP(a[i], sm[i]);
    }
  }
  tidyUpRoads() {
    const segments = [];
    const cut = (street) => {
      let v1 = street[0];
      for (let i = 1; i < street.length; i++) {
        const v0 = v1; v1 = street[i];
        if (this.plaza && this.plaza.shape.includes(v0) && this.plaza.shape.includes(v1)) continue;
        if (!segments.some((s) => s.start === v0 && s.end === v1)) segments.push({ start: v0, end: v1 });
      }
    };
    for (const s of this.streets) cut(s);
    for (const r of this.roads) cut(r);
    this.arteries = [];
    while (segments.length) {
      const seg = segments.pop();
      let attached = false;
      for (const a of this.arteries) {
        if (a[0] === seg.end) { a.unshift(seg.start); attached = true; break; }
        if (G.last(a) === seg.start) { a.push(seg.end); attached = true; break; }
      }
      if (!attached) this.arteries.push([seg.start, seg.end]);
    }
  }
  optimizeJunctions() {
    const toOpt = this.citadel ? this.inner.concat([this.citadel]) : this.inner, clean = [];
    for (const w of toOpt) {
      let index = 0;
      while (index < w.shape.length) {
        const v0 = w.shape[index], v1 = w.shape[(index + 1) % w.shape.length];
        if (v0 !== v1 && dist(v0, v1) < 8) {
          for (const w1 of this.patchByVertex(v1)) if (w1 !== w) { w1.shape[w1.shape.indexOf(v1)] = v0; clean.push(w1); }
          G.addEq(v0, v1); G.scaleEq(v0, 0.5);
          G.remove(w.shape, v1);
        }
        index++;
      }
    }
    for (const w of clean) for (let i = 0; i < w.shape.length; i++) {
      const v = w.shape[i];
      let d;
      while ((d = w.shape.indexOf(v, i + 1)) !== -1) w.shape.splice(d, 1);
    }
  }
  createWards() {
    const rng = this.rng, unassigned = this.inner.slice();
    if (this.plaza) { this.plaza.ward = new Market(this, this.plaza); G.remove(unassigned, this.plaza); }
    for (const gate of this.border.gates) for (const patch of this.patchByVertex(gate))
      if (patch.withinCity && !patch.ward && rng.bool(this.wall ? 0.5 : 0.2)) { patch.ward = new GateWard(this, patch); G.remove(unassigned, patch); }
    const wards = WARDS.slice();
    for (let i = 0; i < Math.trunc(wards.length / 10); i++) {
      const index = rng.int(0, wards.length - 1);
      [wards[index], wards[index + 1]] = [wards[index + 1], wards[index]];
    }
    while (unassigned.length) {
      const W = wards.length ? wards.shift() : Slum;
      let best;
      if (W.rateLocation === Ward.rateLocation) { best = G.pick(unassigned, rng); }
      else best = G.minBy(unassigned, (p) => (p.ward ? Infinity : W.rateLocation(this, p)));
      best.ward = new W(this, best);
      G.remove(unassigned, best);
    }
    if (this.wall) for (const gate of this.wall.gates) if (!rng.bool(1 / (this.nPatches - 5))) {
      for (const patch of this.patchByVertex(gate)) if (!patch.ward) { patch.withinCity = true; patch.ward = new GateWard(this, patch); }
    }
    this.cityRadius = 0;
    for (const patch of this.patches) {
      if (patch.withinCity) for (const v of patch.shape) this.cityRadius = Math.max(this.cityRadius, len(v));
      else if (!patch.ward) patch.ward = rng.bool(0.2) && G.compactness(patch.shape) >= 0.7 ? new Farm(this, patch) : new Ward(this, patch);
    }
  }
  getNeighbour(patch, v) {
    const nx = G.next(patch.shape, v);
    return this.patches.find((p) => G.findEdge(p.shape, nx, v) !== -1) ?? null;
  }
  getNeighbours(patch) { return this.patches.filter((p) => p !== patch && G.borders(p.shape, patch.shape)); }
  isEnclosed(patch) { return patch.withinCity && (patch.withinWalls || this.getNeighbours(patch).every((p) => p.withinCity)); }
}
