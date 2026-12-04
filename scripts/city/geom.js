/**
 * Géométrie du générateur de villes : portage JavaScript de TownGeneratorOS de watabou
 * (https://github.com/watabou/TownGeneratorOS), sous licence GPL-3.0.
 * Copyright (C) watabou ; portage (C) quill-and-seal.
 *
 * Les points sont des objets { x, y } partagés et modifiables : deux quartiers voisins ont les
 * mêmes objets aux mêmes sommets, et beaucoup de tests comparent les points par identité.
 * Un polygone est un simple tableau de points.
 */

/* -------------------------------------------- */
/*  Hasard (générateur de Lehmer, comme l'original) */
/* -------------------------------------------- */

export class Random {
  constructor(seed = 1) { this.seed = Math.max(1, Math.floor(seed) % 2147483647); }
  next() { return (this.seed = (this.seed * 48271) % 2147483647); }
  float() { return this.next() / 2147483647; }
  normal() { return (this.float() + this.float() + this.float()) / 3; }
  int(min, max) { return Math.trunc(min + (this.next() / 2147483647) * (max - min)); }
  bool(chance = 0.5) { return this.float() < chance; }
  fuzzy(f = 1) { return f === 0 ? 0.5 : (1 - f) / 2 + f * this.normal(); }
}

/* -------------------------------------------- */
/*  Points                                      */
/* -------------------------------------------- */

export const pt = (x = 0, y = 0) => ({ x, y });
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const len = (p) => Math.hypot(p.x, p.y);
export const add = (a, b) => pt(a.x + b.x, a.y + b.y);
export const sub = (a, b) => pt(a.x - b.x, a.y - b.y);
export const scale = (p, f) => pt(p.x * f, p.y * f);
export const dot = (a, b) => a.x * b.x + a.y * b.y;
export const rotate90 = (p) => pt(-p.y, p.x);
export const setP = (p, q) => { p.x = q.x; p.y = q.y; };
export const addEq = (p, q) => { p.x += q.x; p.y += q.y; };
export const scaleEq = (p, f) => { p.x *= f; p.y *= f; };
export function norm(p, l = 1) {
  const n = len(p);
  return n ? pt((p.x / n) * l, (p.y / n) * l) : pt();
}
export const cross = (x1, y1, x2, y2) => x1 * y2 - y1 * x2;
export const sign = (v) => (v === 0 ? 0 : v < 0 ? -1 : 1);

export function intersectLines(x1, y1, dx1, dy1, x2, y2, dx2, dy2) {
  const d = dx1 * dy2 - dy1 * dx2;
  if (d === 0) return null;
  const t2 = (dy1 * (x2 - x1) - dx1 * (y2 - y1)) / d;
  const t1 = dx1 !== 0 ? (x2 - x1 + dx2 * t2) / dx1 : (y2 - y1 + dy2 * t2) / dy1;
  return pt(t1, t2);
}

export const interpolate = (p1, p2, ratio = 0.5) => pt(p1.x + (p2.x - p1.x) * ratio, p1.y + (p2.y - p1.y) * ratio);

export const distance2line = (x1, y1, dx1, dy1, x0, y0) =>
  (dx1 * y0 - dy1 * x0 + (y1 + dy1) * x1 - (x1 + dx1) * y1) / Math.sqrt(dx1 * dx1 + dy1 * dy1);

/* -------------------------------------------- */
/*  Tableaux                                    */
/* -------------------------------------------- */

export const last = (a) => a[a.length - 1];
export const contains = (a, v) => a.indexOf(v) !== -1;
export function remove(a, v) {
  const i = a.indexOf(v);
  if (i === -1) return false;
  a.splice(i, 1);
  return true;
}
export function minBy(a, f) {
  let r = a[0], m = f(r);
  for (let i = 1; i < a.length; i++) { const v = f(a[i]); if (v < m) { m = v; r = a[i]; } }
  return r;
}
export function maxBy(a, f) {
  let r = a[0], m = f(r);
  for (let i = 1; i < a.length; i++) { const v = f(a[i]); if (v > m) { m = v; r = a[i]; } }
  return r;
}
export const pick = (a, rng) => a[Math.trunc(rng.float() * a.length)];
export const difference = (a, b) => a.filter((e) => !b.includes(e));
export function addUnique(a, e) { if (!a.includes(e)) a.push(e); }
export function replace(a, el, els) {
  let i = a.indexOf(el);
  a[i++] = els[0];
  for (let k = 1; k < els.length; k++) a.splice(i++, 0, els[k]);
}

/* -------------------------------------------- */
/*  Polygones                                   */
/* -------------------------------------------- */

export function square(p) {
  let v1 = last(p), v2 = p[0], s = v1.x * v2.y - v2.x * v1.y;
  for (let i = 1; i < p.length; i++) { v1 = v2; v2 = p[i]; s += v1.x * v2.y - v2.x * v1.y; }
  return s * 0.5;
}
export function forEdge(p, f) { for (let i = 0; i < p.length; i++) f(p[i], p[(i + 1) % p.length]); }
export function perimeter(p) { let l = 0; forEdge(p, (a, b) => { l += dist(a, b); }); return l; }
export function compactness(p) { const per = perimeter(p); return (4 * Math.PI * square(p)) / (per * per); }
export function center(p) {
  const c = pt();
  for (const v of p) addEq(c, v);
  scaleEq(c, 1 / p.length);
  return c;
}
export function centroid(p) {
  let x = 0, y = 0, a = 0;
  forEdge(p, (v0, v1) => {
    const f = cross(v0.x, v0.y, v1.x, v1.y);
    a += f; x += (v0.x + v1.x) * f; y += (v0.y + v1.y) * f;
  });
  const s6 = 1 / (3 * a);
  return pt(s6 * x, s6 * y);
}
export const next = (p, a) => p[(p.indexOf(a) + 1) % p.length];
export const prev = (p, a) => p[(p.indexOf(a) + p.length - 1) % p.length];
export const vector = (p, v) => sub(next(p, v), v);
export const vectori = (p, i) => sub(p[i === p.length - 1 ? 0 : i + 1], p[i]);
export function isConvexVertex(p, v1) {
  const v0 = prev(p, v1), v2 = next(p, v1);
  return cross(v1.x - v0.x, v1.y - v0.y, v2.x - v1.x, v2.y - v1.y) > 0;
}
export const isConvex = (p) => p.every((v) => isConvexVertex(p, v));
export function smoothVertex(p, v, f = 1) {
  const a = prev(p, v), b = next(p, v);
  return scale(pt(a.x + v.x * f + b.x, a.y + v.y * f + b.y), 1 / (2 + f));
}
/** Comme l'original : distance au premier sommet (l'original ne garde jamais le plus proche). */
export function polyDistance(p, q) { return dist(p[0], q); }
export function smoothVertexEq(p, f = 1) {
  const n = p.length;
  let v1 = p[n - 1], v2 = p[0];
  const out = [];
  for (let i = 0; i < n; i++) {
    const v0 = v1; v1 = v2; v2 = p[(i + 1) % n];
    out.push(pt((v0.x + v1.x * f + v2.x) / (2 + f), (v0.y + v1.y * f + v2.y) / (2 + f)));
  }
  return out;
}
export function findEdge(p, a, b) {
  const i = p.indexOf(a);
  return i !== -1 && p[(i + 1) % p.length] === b ? i : -1;
}
export function borders(p, q) {
  const n1 = p.length, n2 = q.length;
  for (let i = 0; i < n1; i++) {
    const j = q.indexOf(p[i]);
    if (j !== -1) {
      const nx = p[(i + 1) % n1];
      if (nx === q[(j + 1) % n2] || nx === q[(j + n2 - 1) % n2]) return true;
    }
  }
  return false;
}
export function split(p, p1, p2) {
  let i1 = p.indexOf(p1), i2 = p.indexOf(p2);
  if (i1 > i2) [i1, i2] = [i2, i1];
  return [p.slice(i1, i2 + 1), p.slice(i2).concat(p.slice(0, i1 + 1))];
}
export function cut(p, p1, p2, gap = 0) {
  const x1 = p1.x, y1 = p1.y, dx1 = p2.x - x1, dy1 = p2.y - y1, n = p.length;
  let edge1 = 0, ratio1 = 0, edge2 = 0, ratio2 = 0, count = 0;
  for (let i = 0; i < n; i++) {
    const v0 = p[i], v1 = p[(i + 1) % n];
    const t = intersectLines(x1, y1, dx1, dy1, v0.x, v0.y, v1.x - v0.x, v1.y - v0.y);
    if (t !== null && t.y >= 0 && t.y <= 1) {
      if (count === 0) { edge1 = i; ratio1 = t.x; } else if (count === 1) { edge2 = i; ratio2 = t.x; }
      count++;
    }
  }
  if (count !== 2) return [p.slice()];
  const point1 = add(p1, scale(sub(p2, p1), ratio1)), point2 = add(p1, scale(sub(p2, p1), ratio2));
  let half1 = p.slice(edge1 + 1, edge2 + 1);
  half1.unshift(point1); half1.push(point2);
  let half2 = p.slice(edge2 + 1).concat(p.slice(0, edge1 + 1));
  half2.unshift(point2); half2.push(point1);
  if (gap > 0) { half1 = peel(half1, point2, gap / 2); half2 = peel(half2, point1, gap / 2); }
  const v = vectori(p, edge1);
  return cross(dx1, dy1, v.x, v.y) > 0 ? [half1, half2] : [half2, half1];
}
export function peel(p, v1, d) {
  const i1 = p.indexOf(v1), v2 = p[i1 === p.length - 1 ? 0 : i1 + 1];
  const n = norm(rotate90(sub(v2, v1)), d);
  return cut(p, add(v1, n), add(v2, n), 0)[0];
}
export function shrink(p, d) {
  let q = p.slice(), i = 0;
  forEdge(p, (v1, v2) => {
    const dd = d[i++];
    if (dd > 0) {
      const n = norm(rotate90(sub(v2, v1)), dd);
      q = cut(q, add(v1, n), add(v2, n), 0)[0];
    }
  });
  return q;
}
export const shrinkEq = (p, d) => shrink(p, p.map(() => d));
export function buffer(p, d) {
  const DELTA = 0.000001;
  const q = [];
  let i = 0;
  forEdge(p, (v0, v1) => {
    const dd = d[i++];
    if (dd === 0) { q.push(v0, v1); } else {
      const n = norm(rotate90(sub(v1, v0)), dd);
      q.push(add(v0, n), add(v1, n));
    }
  });
  let wasCut, lastEdge = 0, guard = 0;
  do {
    wasCut = false;
    const n = q.length;
    for (let a = lastEdge; a < n - 2; a++) {
      lastEdge = a;
      const p11 = q[a], p12 = q[a + 1], x1 = p11.x, y1 = p11.y, dx1 = p12.x - x1, dy1 = p12.y - y1;
      for (let j = a + 2; j < (a > 0 ? n : n - 1); j++) {
        const p21 = q[j], p22 = j < n - 1 ? q[j + 1] : q[0];
        const t = intersectLines(x1, y1, dx1, dy1, p21.x, p21.y, p22.x - p21.x, p22.y - p21.y);
        if (t !== null && t.x > DELTA && t.x < 1 - DELTA && t.y > DELTA && t.y < 1 - DELTA) {
          const pn = pt(x1 + dx1 * t.x, y1 + dy1 * t.x);
          q.splice(j + 1, 0, pn);
          q.splice(a + 1, 0, pn);
          wasCut = true;
          break;
        }
      }
      if (wasCut) break;
    }
  } while (wasCut && ++guard < 1000);
  const regular = q.map((_, k) => k);
  let best = null, bestSq = -Infinity;
  while (regular.length > 0) {
    const indices = [], start = regular[0];
    let k = start, g = 0;
    do {
      indices.push(k);
      remove(regular, k);
      const nx = (k + 1) % q.length, v = q[nx];
      let n1 = q.indexOf(v);
      if (n1 === nx) n1 = q.lastIndexOf(v);
      k = n1 === -1 ? nx : n1;
    } while (k !== start && ++g < q.length * 2);
    const part = indices.map((m) => q[m]), s = square(part);
    if (s > bestSq) { best = part; bestSq = s; }
  }
  return best;
}
export function interpolateWeights(p, q) {
  let sum = 0;
  const dd = p.map((v) => { const d = 1 / dist(v, q); sum += d; return d; });
  return dd.map((d) => d / sum);
}
export function rotate(p, a) {
  const c = Math.cos(a), s = Math.sin(a);
  for (const v of p) { const x = v.x * c - v.y * s, y = v.y * c + v.x * s; v.x = x; v.y = y; }
}
export function offset(p, q) { for (const v of p) { v.x += q.x; v.y += q.y; } }
export const rect = (w = 1, h = 1) => [pt(-w / 2, -h / 2), pt(w / 2, -h / 2), pt(w / 2, h / 2), pt(-w / 2, h / 2)];
export function regular(n = 8, r = 1) {
  const out = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; out.push(pt(r * Math.cos(a), r * Math.sin(a))); }
  return out;
}

/* -------------------------------------------- */
/*  Voronoï (triangulation de Delaunay incrémentale) */
/* -------------------------------------------- */

class Triangle {
  constructor(p1, p2, p3) {
    const s = (p2.x - p1.x) * (p2.y + p1.y) + (p3.x - p2.x) * (p3.y + p2.y) + (p1.x - p3.x) * (p1.y + p3.y);
    this.p1 = p1;
    this.p2 = s > 0 ? p2 : p3;
    this.p3 = s > 0 ? p3 : p2;
    const x1 = (p1.x + p2.x) / 2, y1 = (p1.y + p2.y) / 2, x2 = (p2.x + p3.x) / 2, y2 = (p2.y + p3.y) / 2;
    const dx1 = p1.y - p2.y, dy1 = p2.x - p1.x, dx2 = p2.y - p3.y, dy2 = p3.x - p2.x;
    const tg1 = dy1 / dx1, t2 = ((y1 - y2) - (x1 - x2) * tg1) / (dy2 - dx2 * tg1);
    this.c = pt(x2 + dx2 * t2, y2 + dy2 * t2);
    this.r = dist(this.c, p1);
  }
  hasEdge(a, b) { return (this.p1 === a && this.p2 === b) || (this.p2 === a && this.p3 === b) || (this.p3 === a && this.p1 === b); }
}

class Region {
  constructor(seed) { this.seed = seed; this.vertices = []; }
  sortVertices() {
    const s = this.seed;
    this.vertices.sort((v1, v2) => {
      const x1 = v1.c.x - s.x, y1 = v1.c.y - s.y, x2 = v2.c.x - s.x, y2 = v2.c.y - s.y;
      if (x1 >= 0 && x2 < 0) return 1;
      if (x2 >= 0 && x1 < 0) return -1;
      if (x1 === 0 && x2 === 0) return y2 > y1 ? 1 : -1;
      return sign(x2 * y1 - x1 * y2);
    });
    return this;
  }
  center() {
    const c = pt();
    for (const v of this.vertices) addEq(c, v.c);
    scaleEq(c, 1 / this.vertices.length);
    return c;
  }
}

export class Voronoi {
  constructor(minx, miny, maxx, maxy) {
    const c1 = pt(minx, miny), c2 = pt(minx, maxy), c3 = pt(maxx, miny), c4 = pt(maxx, maxy);
    this.frame = [c1, c2, c3, c4];
    this.points = [c1, c2, c3, c4];
    this.triangles = [new Triangle(c1, c2, c3), new Triangle(c2, c3, c4)];
    this._dirty = true;
  }
  addPoint(p) {
    const toSplit = this.triangles.filter((tr) => dist(p, tr.c) < tr.r);
    if (!toSplit.length) return;
    this.points.push(p);
    const a = [], b = [];
    for (const t1 of toSplit) {
      let e1 = true, e2 = true, e3 = true;
      for (const t2 of toSplit) if (t2 !== t1) {
        if (e1 && t2.hasEdge(t1.p2, t1.p1)) e1 = false;
        if (e2 && t2.hasEdge(t1.p3, t1.p2)) e2 = false;
        if (e3 && t2.hasEdge(t1.p1, t1.p3)) e3 = false;
        if (!(e1 || e2 || e3)) break;
      }
      if (e1) { a.push(t1.p1); b.push(t1.p2); }
      if (e2) { a.push(t1.p2); b.push(t1.p3); }
      if (e3) { a.push(t1.p3); b.push(t1.p1); }
    }
    let index = 0, guard = 0;
    do {
      this.triangles.push(new Triangle(p, a[index], b[index]));
      index = a.indexOf(b[index]);
    } while (index > 0 && ++guard < a.length + 1);
    const gone = new Set(toSplit);
    this.triangles = this.triangles.filter((t) => !gone.has(t));
    this._dirty = true;
  }
  get regions() {
    if (this._dirty) {
      this._regions = new Map();
      const byPoint = new Map(this.points.map((p) => [p, new Region(p)]));
      for (const tr of this.triangles) for (const p of [tr.p1, tr.p2, tr.p3]) byPoint.get(p)?.vertices.push(tr);
      for (const [p, r] of byPoint) this._regions.set(p, r.sortVertices());
      this._dirty = false;
    }
    return this._regions;
  }
  isReal(tr) { return !(this.frame.includes(tr.p1) || this.frame.includes(tr.p2) || this.frame.includes(tr.p3)); }
  partitioning() {
    const out = [];
    for (const p of this.points) {
      const r = this.regions.get(p);
      if (r.vertices.every((v) => this.isReal(v))) out.push(r);
    }
    return out;
  }
  static relax(v, toRelax = null) {
    const regions = v.partitioning();
    const points = v.points.filter((p) => !v.frame.includes(p));
    toRelax ??= v.points;
    for (const r of regions) if (toRelax.includes(r.seed)) { remove(points, r.seed); points.push(r.center()); }
    return Voronoi.build(points);
  }
  static build(vertices) {
    let minx = 1e10, miny = 1e10, maxx = -1e9, maxy = -1e9;
    for (const v of vertices) { minx = Math.min(minx, v.x); miny = Math.min(miny, v.y); maxx = Math.max(maxx, v.x); maxy = Math.max(maxy, v.y); }
    const dx = (maxx - minx) * 0.5, dy = (maxy - miny) * 0.5;
    const out = new Voronoi(minx - dx / 2, miny - dy / 2, maxx + dx / 2, maxy + dy / 2);
    for (const v of vertices) out.addPoint(v);
    return out;
  }
}

/* -------------------------------------------- */
/*  Graphe et A*                                */
/* -------------------------------------------- */

export class Graph {
  constructor() { this.nodes = []; }
  add() { const n = { links: new Map() }; this.nodes.push(n); return n; }
  static link(a, b, price = 1) { a.links.set(b, price); b.links.set(a, price); }
  aStar(start, goal, exclude = null) {
    const closed = new Set(exclude ?? []), open = [start], cameFrom = new Map(), g = new Map([[start, 0]]);
    while (open.length) {
      const current = open.shift();
      if (current === goal) {
        const path = [current];
        let c = current;
        while (cameFrom.has(c)) path.push(c = cameFrom.get(c));
        return path;
      }
      closed.add(current);
      const cur = g.get(current);
      for (const [nb, price] of current.links) {
        if (closed.has(nb)) continue;
        const score = cur + price;
        if (!open.includes(nb)) open.push(nb);
        else if (score >= g.get(nb)) continue;
        cameFrom.set(nb, current);
        g.set(nb, score);
      }
    }
    return null;
  }
}
