/**
 * Ce que les liquides et les corps font au sol : terre détrempée qui devient boue, ornières,
 * sillons d'un corps traîné. Le relief en est changé : la suite coule dans les creux ainsi faits.
 *
 * Même grille que les liquides (relief.js), découpée en mêmes blocs. Par point :
 *   mud  : terre devenue boue (0..1), elle le reste ; damp : son humidité, qui sèche ;
 *   dig  : creux (négatif) ou bourrelet (cases) ; bare : herbe arrachée, terre retournée (0..1).
 * Pur : ni Foundry ni DOM.
 */
import { MAT } from "./relief.js";
import { CHUNK, CAPACITY } from "./liquid.js";

/** Terres qui se changent en boue. */
const TURNS = new Set([MAT.EARTH, MAT.GRASS]);
/** Profondeur du sillon d'un corps traîné, par matière (cases). */
//             pierre bois terre sable boue neige herbe gravier eau
const FURROW = [0,     0,   0.05, 0.07, 0.1, 0.13, 0.04, 0.03,   0];
const RUT = 0.05;

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Irrégularité douce d'un sillon, -1..1. */
const wobble = (x, y) => (Math.sin(x * 5.1 + 1.7 * Math.sin(y * 3.3)) + Math.sin(y * 6.7 + 1.3 * Math.sin(x * 4.1 + 2))) / 2;

export class Ground {
  /** dry : secondes pour que la boue sèche. */
  constructor(relief, { dry = 1800 } = {}) {
    const n = relief.W * relief.H;
    Object.assign(this, { rl: relief, dry, soil: relief.m.slice() });
    for (const k of ["mud", "damp", "dig", "bare"]) this[k] = new Float32Array(n);
    this.cw = Math.ceil(relief.W / CHUNK);
    this.used = new Set();
    this.dirty = new Set();
    this.turn = 0;
  }

  #mark(x, y) { const c = Math.floor(y / CHUNK) * this.cw + Math.floor(x / CHUNK); this.used.add(c); this.dirty.add(c); }

  /**
   * La terre boit : trempée, elle devient boue ; laissée, elle sèche. À appeler de temps en temps.
   * @param {Iterable<object>} liquids  liquides de la scène (liquid.js)
   * @param {number} dt  secondes depuis le dernier appel
   * @param {number} [most]  blocs regardés au plus par appel, chacun son tour
   */
  soak(liquids, dt, most = 16) {
    const wets = [...liquids].filter((q) => q.kind.wets), all = new Set(this.used);
    for (const q of wets) for (const c of q.used) all.add(c);
    const list = [...all], n = Math.min(most, list.length), time = dt * (n ? list.length / n : 1);
    for (let k = 0; k < n; k++) this.#soakBlock(list[(this.turn + k) % list.length], wets, time);
    this.turn = list.length ? (this.turn + n) % list.length : 0;
  }

  #soakBlock(c, wets, dt) {
    const { rl, soil, mud, damp } = this, { W, H, h, m } = rl, x0 = (c % this.cw) * CHUNK, y0 = Math.floor(c / this.cw) * CHUNK;
    let any = false;
    for (let y = y0; y < Math.min(H, y0 + CHUNK); y++) for (let x = x0; x < Math.min(W, x0 + CHUNK); x++) {
      const i = y * W + x, turns = TURNS.has(soil[i]);
      if (!turns && soil[i] !== MAT.MUD) continue;
      let wet = 0;
      for (const q of wets) wet += (q.stain[i] / CAPACITY[soil[i]] + Math.min(0.4, q.amt[i] * 0.4)) * q.kind.wets;
      if (!wet && !damp[i]) continue;
      any = true;
      const was = damp[i];
      damp[i] = wet > damp[i] ? damp[i] + (Math.min(1, wet) - damp[i]) * Math.min(1, dt * 0.6) : Math.max(Math.min(1, wet), damp[i] - dt / this.dry);
      if (turns) {
        const goal = smooth(0.32, 0.8, damp[i]);
        // Le sol s'affaisse un peu en se gorgeant d'eau.
        if (goal > mud[i]) { const q = (goal - mud[i]) * Math.min(1, dt * 0.35); mud[i] += q; h[i] -= q * 0.02; }
        m[i] = mud[i] > 0.45 && damp[i] > 0.12 ? MAT.MUD : soil[i];
      }
      if (Math.abs(was - damp[i]) > 1e-4) this.dirty.add(c);
    }
    if (any) this.used.add(c);
  }

  /** Change le creux d'un point ; le relief suit. */
  #carve(i, v) {
    const old = this.dig[i], next = v < 0 ? Math.min(old, v) : old < 0 ? old : Math.max(old, v);
    this.dig[i] = next; this.rl.h[i] += next - old;
  }

  /** Passe le long d'un trajet : fn(i, d (distance au trajet), s (chemin fait), x, y). */
  #along(pts, reach, fn) {
    const { W, H, R } = this.rl, near = new Map();
    let s0 = 0;
    for (let k = 0; k + 1 < pts.length; k++) {
      const [ax, ay] = pts[k], [bx, by] = pts[k + 1], u = bx - ax, v = by - ay, q = u * u + v * v || 1, L = Math.sqrt(q);
      for (let y = Math.max(0, Math.floor((Math.min(ay, by) - reach) * R)); y < Math.min(H, (Math.max(ay, by) + reach) * R); y++) for (let x = Math.max(0, Math.floor((Math.min(ax, bx) - reach) * R)); x < Math.min(W, (Math.max(ax, bx) + reach) * R); x++) {
        const X = (x + 0.5) / R, Y = (y + 0.5) / R, t = Math.max(0, Math.min(1, ((X - ax) * u + (Y - ay) * v) / q)), d = Math.hypot(X - ax - u * t, Y - ay - v * t), i = y * W + x;
        if (d < reach && d < (near.get(i)?.[0] ?? Infinity)) near.set(i, [d, s0 + L * t, X, Y]);
      }
      s0 += L;
    }
    for (const [i, [d, s, x, y]] of near) { fn(i, d, s, x, y, s0); this.#mark(i % W, Math.floor(i / W)); }
  }

  /** Corps traîné : un sillon bordé de bourrelets ; l'herbe est arrachée, la terre mise à nu. r : rayon du corps. */
  drag(pts, r) {
    const w = r * 0.62;
    this.#along(pts, w * 1.7, (i, d, s, x, y, all) => {
      const deep = FURROW[this.rl.m[i]];
      if (!deep) return;
      // Le corps s'enfonce peu à peu, et le sillon garde la forme de ce qui l'a creusé.
      const q = d / (w * (1 + 0.1 * wobble(x * 0.7, y * 0.7) + 0.03 * wobble(x * 3, y * 3))), start = 0.35 + 0.65 * smooth(0, 0.5, s) * (1 - 0.4 * smooth(all - 0.25, all, s)), uneven = 1 + 0.2 * wobble(y * 0.6, x * 0.6) + 0.05 * wobble(x * 1.9, y * 1.9);
      if (q < 1) this.#carve(i, -deep * r * 2 * start * uneven * (1 - q * q) ** 1.5);
      else if (q < 1.6) this.#carve(i, deep * r * 0.8 * start * uneven * smooth(1, 1.2, q) * (1 - smooth(1.25, 1.6, q)));
      if (this.soil[i] === MAT.EARTH || this.soil[i] === MAT.GRASS) this.bare[i] = Math.max(this.bare[i], start * (1 - smooth(0.55, 1.25, q)) * (0.8 + 0.2 * wobble(x * 2.3, y * 2.3)));
    });
  }

  /** Pas dans la boue : le passage la creuse en ornière, où l'eau revient. */
  tread(pts, r) {
    const w = r * 0.55;
    this.#along(pts, w * 1.5, (i, d, s, x, y) => {
      if (this.rl.m[i] !== MAT.MUD && this.mud[i] < 0.3) return;
      const q = d / w, lump = 0.6 + 0.4 * wobble(x * 2.6, y * 2.6);
      if (q < 1) this.#carve(i, -RUT * Math.min(1.5, r * 2) * lump * (1 - q * q)); else this.#carve(i, RUT * 0.5 * r * lump * (1 - smooth(1, 1.5, q)));
    });
  }

  /** Remet le sol d'origine dans un rayon ; sans arguments, partout. */
  clean(x, y, radius) {
    const { W, H, R, h, m } = this.rl;
    for (const c of this.used) {
      const x0 = (c % this.cw) * CHUNK, y0 = Math.floor(c / this.cw) * CHUNK;
      for (let v = y0; v < Math.min(H, y0 + CHUNK); v++) for (let u = x0; u < Math.min(W, x0 + CHUNK); u++) {
        if (x !== undefined && Math.hypot((u + 0.5) / R - x, (v + 0.5) / R - y) > radius) continue;
        const i = v * W + u;
        h[i] += this.mud[i] * 0.02 - this.dig[i]; m[i] = this.soil[i];
        this.mud[i] = this.damp[i] = this.dig[i] = this.bare[i] = 0;
      }
      this.dirty.add(c);
    }
    if (x === undefined) this.used.clear();
  }

  /** Boue fraîche sous un point (cases) : son humidité, 0 s'il n'y en a pas. */
  muddy(x, y) {
    const { W, H, R } = this.rl, u = Math.floor(x * R), v = Math.floor(y * R), i = v * W + u;
    if (u < 0 || v < 0 || u >= W || v >= H) return 0;
    // Un sol de vase est toujours mouillé.
    return this.soil[i] === MAT.MUD && this.rl.m[i] === MAT.MUD ? Math.max(0.6, this.damp[i]) : this.mud[i] > 0.45 ? this.damp[i] : 0;
  }

  /** Le relief fin de l'export (relief.js) avec les creux faits depuis. */
  over(fine) {
    const { W, H } = this.rl, F = fine.W / W, h = fine.h.slice();
    for (const c of this.used) {
      const x0 = (c % this.cw) * CHUNK * F, y0 = Math.floor(c / this.cw) * CHUNK * F;
      for (let y = y0; y < Math.min(fine.H, y0 + CHUNK * F); y++) for (let x = x0; x < Math.min(fine.W, x0 + CHUNK * F); x++) {
        const gx = Math.max(0, Math.min(W - 1.001, (x + 0.5) / F - 0.5)), gy = Math.max(0, Math.min(H - 1.001, (y + 0.5) / F - 0.5)), a = Math.floor(gx), b = Math.floor(gy), s = gx - a, t = gy - b, o = b * W + a, { dig } = this;
        h[y * fine.W + x] += (dig[o] * (1 - s) + dig[o + 1] * s) * (1 - t) + (dig[o + W] * (1 - s) + dig[o + W + 1] * s) * t;
      }
    }
    return { ...fine, h };
  }

  /** Image d'un bloc, bordée de deux points : boue, humidité, creux (128 = aucun, 640 par case), terre à nu. */
  pixels(c, out = new Uint8Array((CHUNK + 4) ** 2 * 4)) {
    const { W, H } = this.rl, S = CHUNK + 4, x0 = (c % this.cw) * CHUNK - 2, y0 = Math.floor(c / this.cw) * CHUNK - 2;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = Math.max(0, Math.min(H - 1, y0 + y)) * W + Math.max(0, Math.min(W - 1, x0 + x)), o = (y * S + x) * 4;
      out[o] = this.mud[i] * 255; out[o + 1] = this.damp[i] * 255; out[o + 2] = Math.max(0, Math.min(255, 128 + this.dig[i] * 640)); out[o + 3] = Math.max(0, Math.min(1, this.bare[i])) * 255;
    }
    return out;
  }
}
