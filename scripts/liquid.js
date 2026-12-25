/**
 * Liquides qui coulent sur le relief de la carte (relief.js) : sang, eau, huile, boue, acide.
 *
 * Un film mince, sur la grille du relief. À chaque pas, chaque point donne du liquide à ses voisins
 * plus bas : une flaque s'étale jusqu'à son épaisseur d'équilibre, descend les pentes, remplit les
 * creux, s'arrête aux murs. Le sol en boit une part selon sa matière (le sable beaucoup, la pierre
 * pas du tout), et la neige l'attire de proche en proche. Dans l'eau, le liquide ne fait pas de
 * flaque : il s'y dissout en un nuage qui tourbillonne, part avec le courant et se dilue.
 *
 * Unités : cases ; épaisseur 1 = une flaque de sang au repos ; volume = épaisseur × cases carrées.
 * La grille est découpée en blocs ; seuls ceux où quelque chose bouge sont calculés.
 * Pur : ni Foundry ni DOM.
 */
import { MAT, BARRIER, cellAt, heightAt } from "./relief.js";
import { mulberry32 } from "./catalog.js";

export const CHUNK = 64;
/** Durée d'un pas de calcul (secondes). */
export const STEP = 1 / 20;
/** Épaisseurs de film par case de dénivelé. */
const HEAD = 40;

/** Par matière : absorption (par seconde), ce que le sol peut boire, imbibition, film retenu. */
//                 pierre bois  terre sable boue  neige herbe gravier eau
const SOAK =      [0,     0.02, 0.10, 0.55, 0.03, 0.40, 0.09, 0.30,  0];
export const CAPACITY =  [0,     0.35, 0.90, 1.60, 0.70, 1.30, 0.80, 0.80,  0];
const WICK =      [0,     0.05, 0.12, 0.25, 0.60, 1.40, 0.10, 0.05,  0];
const HOLD =      [0.19,  0.19, 0.22, 0.22, 0.20, 0.25, 0.30, 0.25,  0];

/**
 * Liquides. flow : fluidité ; edge : épaisseur qu'il faut pour gagner du terrain à plat ;
 * clot : secondes avant qu'il se fige (0 : jamais) ; dry : part de la durée de séchage réglée ;
 * vanish : s'évapore sans laisser de trace ; wets : détrempe la terre (mud.js). Couleurs (0..1) : thin, mince ; deep, épais ;
 * crust, mince et sec ; dark, épais et sec. murk : trouble dans l'eau ; k : opacité.
 */
const blood = (o) => ({ flow: 1, edge: 0.9, clot: 260, dry: 1, gloss: 1, k: 2.6, blood: true, wets: 0.8, ...o });
export const LIQUIDS = {
  blood: blood({ thin: [0.43, 0.018, 0.014], deep: [0.155, 0.004, 0.006], crust: [0.24, 0.075, 0.04], dark: [0.075, 0.022, 0.018], murk: [0.36, 0.03, 0.028] }),
  black: blood({ thin: [0.10, 0.045, 0.05], deep: [0.02, 0.01, 0.014], crust: [0.09, 0.07, 0.06], dark: [0.03, 0.025, 0.025], murk: [0.06, 0.03, 0.04] }),
  green: blood({ thin: [0.22, 0.42, 0.04], deep: [0.05, 0.17, 0.01], crust: [0.20, 0.24, 0.07], dark: [0.07, 0.10, 0.03], murk: [0.20, 0.42, 0.06] }),
  blue: blood({ thin: [0.05, 0.16, 0.46], deep: [0.01, 0.03, 0.18], crust: [0.09, 0.13, 0.24], dark: [0.03, 0.04, 0.10], murk: [0.06, 0.16, 0.45] }),
  gold: blood({ thin: [0.80, 0.50, 0.08], deep: [0.52, 0.27, 0.02], crust: [0.55, 0.38, 0.12], dark: [0.34, 0.21, 0.06], murk: [0.75, 0.50, 0.12] }),
  water: { wets: 1, flow: 2.2, edge: 0.55, clot: 0, dry: 0.35, vanish: true, gloss: 1.5, k: 0.7, thin: [0.07, 0.08, 0.075], deep: [0.035, 0.05, 0.05], crust: [0.08, 0.07, 0.05], dark: [0.06, 0.05, 0.04], murk: [0, 0, 0] },
  oil: { flow: 0.6, edge: 0.7, clot: 0, dry: 0, gloss: 1.3, k: 2.8, thin: [0.12, 0.085, 0.03], deep: [0.025, 0.018, 0.012], crust: [0.06, 0.045, 0.03], dark: [0.03, 0.022, 0.016], murk: [0.05, 0.04, 0.03] },
  mud: { wets: 1, flow: 0.35, edge: 1.5, clot: 60, dry: 1.5, gloss: 0.45, k: 3, thin: [0.27, 0.19, 0.115], deep: [0.19, 0.13, 0.08], crust: [0.40, 0.31, 0.21], dark: [0.34, 0.26, 0.17], murk: [0.36, 0.27, 0.16] },
  acid: { wets: 1, flow: 1.2, edge: 0.75, clot: 0, dry: 0.6, vanish: true, gloss: 1.1, k: 1.7, thin: [0.48, 0.70, 0.08], deep: [0.26, 0.52, 0.03], crust: [0.20, 0.22, 0.08], dark: [0.12, 0.13, 0.05], murk: [0.45, 0.72, 0.12] }
};
export const BLOODS = Object.keys(LIQUIDS).filter((k) => LIQUIDS[k].blood);
/** Liquides que le MJ peut verser. */
export const POURABLE = ["blood", "water", "oil", "mud", "acid", ...BLOODS.slice(1)];

const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 0.5], [-1, 1, 0.5], [1, -1, 0.5], [-1, -1, 0.5]];

/** Remous lents de l'eau : ils étirent un nuage en volutes. */
export function swirl(x, y, t, out) {
  let vx = 0, vy = 0;
  for (const [k, a, w, p] of [[1.7, 0.09, 0.21, 0], [4.1, 0.06, 0.37, 2.1], [9.3, 0.035, 0.6, 4.4]]) {
    vx += a * Math.sin(k * y + p + t * w + 1.3 * Math.sin(k * 0.6 * x - t * w * 0.7));
    vy += a * Math.sin(k * x + p * 1.7 - t * w * 0.8 + 1.3 * Math.sin(k * 0.6 * y + t * w * 0.5));
  }
  out[0] = vx; out[1] = vy;
}

/** Un liquide sur un relief. */
export class Liquid {
  /**
   * @param {object} relief
   * @param {string} id  liquide (LIQUIDS)
   * @param {{current?:(x:number,y:number,out:number[])=>void, puddle?:Liquid|null, dry?:number}} [o]
   *   current : vitesse de l'eau (cases par seconde) ; puddle : l'eau versée, où les autres
   *   liquides se délayent ; dry : secondes pour sécher
   */
  constructor(relief, id, { current = null, puddle = null, dry = 1800 } = {}) {
    const n = relief.W * relief.H;
    Object.assign(this, { rl: relief, id, kind: LIQUIDS[id], current, puddle, dry: dry * LIQUIDS[id].dry });
    this.amt = new Float32Array(n);    // film libre
    this.stain = new Float32Array(n);  // bu par le sol
    this.cloud = new Float32Array(n);  // dissous dans l'eau
    this.born = new Float32Array(n);   // moment (secondes) où il a coulé là, en moyenne
    this.next = new Float32Array(n);
    this.cw = Math.ceil(relief.W / CHUNK); this.ch = Math.ceil(relief.H / CHUNK);
    this.film = new Map();             // blocs où le film bouge → pas calmes de suite
    this.murk = new Set();             // blocs où l'eau est trouble
    this.used = new Set();             // blocs qui contiennent quelque chose
    this.dirty = new Set();            // blocs à redessiner
    this.sources = [];
    this.flowGrid = new Map();         // vitesse de l'eau d'un bloc, tous les 4 points
    // Un même point résiste toujours pareil, et ses voisins à peu près autant : le bord d'une
    // flaque ondule en lobes, ce n'est ni un cercle ni une dentelle. Motif de 64 × 64 points.
    const r = mulberry32(77), waves = Array.from({ length: 14 }, () => { const a = r() * Math.PI * 2, k = 1.5 + r() * 6; return [Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k), r() * Math.PI * 2]; });
    this.grain = Float32Array.from({ length: 4096 }, (_, i) => {
      const v = waves.reduce((sum, [kx, ky, p]) => sum + Math.sin(((i & 63) * kx + (i >> 6) * ky) * (Math.PI / 32) + p), 0) / Math.sqrt(waves.length / 2);
      return Math.max(0.55, Math.min(1.45, 1 + v * 0.14));
    });
  }

  #chunk(i) { return Math.floor(Math.floor(i / this.rl.W) / CHUNK) * this.cw + Math.floor((i % this.rl.W) / CHUNK); }
  #touch(i) { const c = this.#chunk(i); this.film.set(c, 0); this.used.add(c); this.dirty.add(c); }

  /** Dépose un volume dans un petit disque (dissous si c'est dans l'eau). */
  add(x, y, volume, radius = 0.08, now = 0) {
    const { rl } = this, { R, W, H, m } = rl, cells = [], r = Math.max(0.6 / R, radius);
    for (let j = Math.max(0, Math.floor((y - r) * R)); j <= Math.min(H - 1, (y + r) * R); j++) for (let i = Math.max(0, Math.floor((x - r) * R)); i <= Math.min(W - 1, (x + r) * R); i++) {
      const w = 1 - Math.hypot((i + 0.5) / R - x, (j + 0.5) / R - y) / r;
      if (w > 0) cells.push([j * W + i, w]);
    }
    if (!cells.length) { const i = cellAt(rl, x, y); if (i < 0) return; cells.push([i, 1]); }
    const sum = cells.reduce((s, c) => s + c[1], 0), v = volume * R * R;
    for (const [i, w] of cells) {
      const q = (v * w) / sum, c = this.#chunk(i);
      if (m[i] === MAT.WATER) { this.cloud[i] = Math.min(4, this.cloud[i] + q); this.murk.add(c); this.used.add(c); this.dirty.add(c); continue; }
      const had = this.amt[i] + this.stain[i];
      this.born[i] = had > 1e-4 ? (this.born[i] * had + now * q) / (had + q) : now;
      this.amt[i] += q;
      this.#touch(i);
    }
  }

  /** Source qui coule pendant `duration` secondes, vite au début puis de moins en moins. */
  pour(x, y, volume, duration, { radius = 0.1, start = 0, key = null } = {}) {
    const s = { x, y, volume, duration: Math.max(STEP, duration), radius, start, given: 0, key };
    this.sources.push(s);
    return s;
  }

  stop(key) { this.sources = this.sources.filter((s) => s.key !== key); }

  /** Retire tout dans un rayon ; sans arguments, partout. */
  clean(x, y, radius) {
    const { W, H, R } = this.rl;
    if (x === undefined) {
      for (const a of [this.amt, this.stain, this.cloud, this.born]) a.fill(0);
      this.sources = []; this.film.clear(); this.murk.clear();
      for (const c of this.used) this.dirty.add(c);
      return;
    }
    this.sources = this.sources.filter((s) => Math.hypot(s.x - x, s.y - y) > radius);
    for (let j = Math.max(0, Math.floor((y - radius) * R)); j <= Math.min(H - 1, (y + radius) * R); j++) for (let i = Math.max(0, Math.floor((x - radius) * R)); i <= Math.min(W - 1, (x + radius) * R); i++) {
      const o = j * W + i;
      if (Math.hypot((i + 0.5) / R - x, (j + 0.5) / R - y) > radius || !(this.amt[o] || this.stain[o] || this.cloud[o])) continue;
      this.amt[o] = this.stain[o] = this.cloud[o] = 0;
      this.dirty.add(this.#chunk(o));
    }
  }

  /** Sec à quel point (0 mouillé, 1 sec). Le bord et le mince sèchent avant le milieu. */
  dryness(i, now) {
    if (!this.dry) return 0;
    const a = this.amt[i];
    return Math.max(0, Math.min(1, ((now - this.born[i]) / this.dry) * 1.6 - Math.min(0.6, a * 0.45)));
  }

  /** Un pas de STEP secondes. Renvoie vrai si quelque chose bouge encore. */
  step(now) {
    if (this.sources.length) {
      this.sources = this.sources.filter((s) => {
        // Scène qu'on rouvre : la source coule à son rythme sur l'horloge du rattrapage.
        if (this.replay) s.replayed = (s.replayed ?? 0) + STEP;
        const t = Math.max(0, Math.min(1, Math.min(now - s.start, this.replay ? s.replayed : Infinity) / s.duration)), due = s.volume * (1 - (1 - t) ** 2), q = due - s.given;
        if (q > 0) { this.add(s.x, s.y, q, s.radius, Math.min(now, s.start + s.duration)); s.given = due; }
        return t < 1;
      });
    }
    if (this.film.size) this.#flow(now);
    // L'eau bouge lentement : un pas sur deux suffit.
    if (this.murk.size && (this.tock = !this.tock)) this.#drift(now, STEP * 2);
    return !!(this.sources.length || this.film.size || this.murk.size);
  }

  /** Part mouillée (0..1) d'un petit disque : la tension de surface arrondit le bord des flaques. */
  #around(x, y) {
    const { W, H } = this.rl, { amt } = this;
    let n = 0;
    for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) if (u * u + v * v <= 10) { const a = x + u, b = y + v; if (a >= 0 && b >= 0 && a < W && b < H && amt[b * W + a] > 0.05) n++; }
    return n / 37;
  }

  #flow(now) {
    const { rl, amt, stain, born, next, kind, grain, puddle } = this, { W, H, h, m } = rl;
    const active = [...this.film.keys()], moved = new Map();
    const wet = puddle && puddle !== this ? puddle.amt : null;
    for (const c of active) {
      let act = 0;
      const x0 = (c % this.cw) * CHUNK, y0 = Math.floor(c / this.cw) * CHUNK, x1 = Math.min(W, x0 + CHUNK), y1 = Math.min(H, y0 + CHUNK);
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const i = y * W + x;
        let a = amt[i];
        const mat = m[i];
        // Imbibition : le sol mouillé en passe à ses voisins plus secs.
        if (stain[i] > 0.12 && WICK[mat] && (a > 0.02 || stain[i] > CAPACITY[mat] * 0.3)) {
          const k = WICK[mat] * STEP * 0.25;
          for (let n = 0; n < 8; n++) {
            const u = x + NB[n][0], v = y + NB[n][1];
            if (u < 0 || v < 0 || u >= W || v >= H) continue;
            const j = v * W + u, d = stain[i] - stain[j];
            if (m[j] !== mat || d < 0.12 * grain[(v & 63) * 64 + (u & 63)] ** 2) continue;
            const q = d * k * NB[n][2] * 0.7;
            if (stain[j] < 1e-4) born[j] = born[i];
            stain[i] -= q; stain[j] += q;
            if (q > 4e-4) { act = Math.max(act, q * 4); this.used.add(this.#chunk(j)); if (u < x0 || u >= x1 || v < y0 || v >= y1) moved.set(this.#chunk(j), 1); }
          }
        }
        if (a <= 1e-4) continue;
        // Absorption, de plus en plus lente à mesure que le sol est plein.
        if (SOAK[mat]) {
          const q = Math.min(a, SOAK[mat] * STEP * Math.max(0, 1 - stain[i] / CAPACITY[mat]) * Math.min(1, 0.25 + a));
          amt[i] = a -= q; stain[i] += q;
          act = Math.max(act, q * 0.8);
        }
        // Dans une flaque d'eau, tout se délaye : plus rien ne retient le film.
        const loose = wet ? Math.min(1, wet[i] * 3) : 0;
        const age = now - born[i], fluid = kind.clot && !this.replay ? Math.max(loose, 1 - age / kind.clot) : 1;
        if (fluid <= 0) continue;
        const free = a - HOLD[mat] * (1 - loose);
        if (free <= 0.004) continue;
        const level = h[i] * HEAD + a + (wet ? wet[i] : 0);
        let total = 0;
        const gives = [];
        for (let n = 0; n < 8; n++) {
          const u = x + NB[n][0], v = y + NB[n][1];
          if (u < 0 || v < 0 || u >= W || v >= H) { continue; }
          const j = v * W + u, rise = h[j] - h[i];
          if (rise > BARRIER) continue;
          const fall = level - h[j] * HEAD - amt[j] - (wet ? wet[j] : 0);
          if (fall <= 0) continue;
          // Gagner un point sec demande de l'épaisseur ; une pente franche en dispense.
          if (amt[j] < 0.05 && m[j] !== MAT.WATER) {
            const need = kind.edge * grain[(v & 63) * 64 + (u & 63)] * (1 - loose) - Math.max(0, -rise) * HEAD * 0.55;
            if (a < need * 0.7 || a < need * (1.5 - 1.25 * this.#around(u, v))) continue;
          }
          const g = Math.min(fall, 3) * NB[n][2];
          gives.push(j, g); total += g;
        }
        if (!total) continue;
        const out = Math.min(free * 0.6, total * 0.11 * kind.flow * fluid * Math.min(1, 0.3 + a));
        if (out < 1e-4) continue;
        for (let k = 0; k < gives.length; k += 2) {
          const j = gives[k], q = (out * gives[k + 1]) / total;
          next[j] += q;
          if (m[j] !== MAT.WATER) { const had = amt[j] + stain[j]; born[j] = had < 1e-4 ? born[i] : born[j] + (born[i] - born[j]) * Math.min(1, q / (had + q)); }
          if (q > 1e-3) { const cj = this.#chunk(j); if (cj !== c) moved.set(cj, 1); }
        }
        next[i] -= out;
        act = Math.max(act, out);
      }
      const calm = act > 2e-3 ? 0 : this.film.get(c) + 1;
      if (act > 5e-4) this.dirty.add(c);
      if (calm > 30) this.film.delete(c); else this.film.set(c, calm);
    }
    for (const c of moved.keys()) { this.film.set(c, 0); this.used.add(c); this.dirty.add(c); }
    // Applique les échanges, blocs voisins compris (une bordure d'un point suffit).
    for (const c of active) {
      const x0 = Math.max(0, (c % this.cw) * CHUNK - 1), y0 = Math.max(0, Math.floor(c / this.cw) * CHUNK - 1), x1 = Math.min(W, x0 + CHUNK + 2), y1 = Math.min(H, y0 + CHUNK + 2);
      for (let y = y0; y < y1; y++) for (let i = y * W + x0; i < y * W + x1; i++) {
        const q = next[i];
        if (!q) continue;
        next[i] = 0;
        if (m[i] === MAT.WATER) { this.cloud[i] = Math.min(4, this.cloud[i] + q); const k = this.#chunk(i); this.murk.add(k); this.used.add(k); this.dirty.add(k); }
        else amt[i] = Math.max(0, amt[i] + q);
      }
    }
  }

  /** Vitesse de l'eau sur un bloc (points par seconde), relue toutes les demi-secondes. */
  #velocity(c, now) {
    let g = this.flowGrid.get(c);
    if (g && Math.abs(now - g.t) < 0.5) return g;
    const n = CHUNK / 4 + 1, R = this.rl.R, x0 = (c % this.cw) * CHUNK, y0 = Math.floor(c / this.cw) * CHUNK, v = [0, 0], w = [0, 0];
    g ??= { n, x: new Float32Array(n * n), y: new Float32Array(n * n) };
    g.t = now;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const px = (x0 + i * 4 + 0.5) / R, py = (y0 + j * 4 + 0.5) / R;
      v[0] = v[1] = 0;
      this.current?.(px, py, v);
      swirl(px, py, now, w);
      g.x[j * n + i] = (v[0] + w[0]) * R; g.y[j * n + i] = (v[1] + w[1]) * R;
    }
    this.flowGrid.set(c, g);
    return g;
  }

  /** Nuage dans l'eau : porté par le courant et les remous, étalé, dilué. */
  #drift(now, dt) {
    const { rl, cloud, next } = this, { W, H, m } = rl;
    const list = new Set(this.murk);
    for (const c of this.murk) for (const [dx, dy] of NB) { const x = (c % this.cw) + dx, y = Math.floor(c / this.cw) + dy; if (x >= 0 && y >= 0 && x < this.cw && y < this.ch) list.add(y * this.cw + x); }
    const fade = Math.exp(-dt * 0.03), mix = 0.07;
    const at = (x, y, self) => { const j = y * W + x; return m[j] === MAT.WATER ? cloud[j] : self; };
    const peak = new Map();
    for (const c of list) {
      const x0 = (c % this.cw) * CHUNK, y0 = Math.floor(c / this.cw) * CHUNK, x1 = Math.min(W, x0 + CHUNK), y1 = Math.min(H, y0 + CHUNK);
      const vel = this.#velocity(c, now), n = vel.n;
      let top = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const i = y * W + x;
        if (m[i] !== MAT.WATER) continue;
        const lx = (x - x0) / 4, ly = (y - y0) / 4, li = lx | 0, lj = ly | 0, o = lj * n + li, fx = lx - li, fy = ly - lj;
        const A = (1 - fx) * (1 - fy), B = fx * (1 - fy), C = (1 - fx) * fy, D = fx * fy;
        const vx = vel.x[o] * A + vel.x[o + 1] * B + vel.x[o + n] * C + vel.x[o + n + 1] * D, vy = vel.y[o] * A + vel.y[o + 1] * B + vel.y[o + n] * C + vel.y[o + n + 1] * D;
        const gx = Math.max(0, Math.min(W - 1.001, x - vx * dt)), gy = Math.max(0, Math.min(H - 1.001, y - vy * dt));
        const a = Math.floor(gx), b = Math.floor(gy), s = gx - a, t = gy - b, me = cloud[i];
        let q = (at(a, b, me) * (1 - s) + at(a + 1, b, me) * s) * (1 - t) + (at(a, b + 1, me) * (1 - s) + at(a + 1, b + 1, me) * s) * t;
        const l = x ? at(x - 1, y, me) : me, r = x < W - 1 ? at(x + 1, y, me) : me, u = y ? at(x, y - 1, me) : me, d = y < H - 1 ? at(x, y + 1, me) : me;
        q = (q + ((l + r + u + d) / 4 - me) * mix) * fade - 2e-5;
        next[i] = q > 0 ? q : 0;
        if (q > top) top = q;
      }
      peak.set(c, top);
    }
    for (const [c, top] of peak) {
      const x0 = (c % this.cw) * CHUNK, y0 = Math.floor(c / this.cw) * CHUNK, x1 = Math.min(W, x0 + CHUNK), y1 = Math.min(H, y0 + CHUNK);
      for (let y = y0; y < y1; y++) for (let i = y * W + x0; i < y * W + x1; i++) { if (m[i] === MAT.WATER) cloud[i] = top > 4e-3 ? next[i] : 0; next[i] = 0; }
      if (top > 4e-3) { this.murk.add(c); this.used.add(c); this.dirty.add(c); }
      else if (this.murk.delete(c)) this.dirty.add(c);
    }
  }

  /** Liquides qui s'évaporent (eau, acide) : à appeler de temps en temps, `dt` secondes écoulées. */
  evaporate(dt) {
    if (!this.kind.vanish || !this.dry) return;
    const { W, H } = this.rl, lose = dt / this.dry;
    for (const c of this.used) {
      const x0 = (c % this.cw) * CHUNK, y0 = Math.floor(c / this.cw) * CHUNK;
      let left = this.murk.has(c);
      for (let y = y0; y < Math.min(H, y0 + CHUNK); y++) for (let i = y * W + x0; i < y * W + Math.min(W, x0 + CHUNK); i++) {
        if (!this.amt[i] && !this.stain[i]) continue;
        this.amt[i] = Math.max(0, this.amt[i] - lose); this.stain[i] = Math.max(0, this.stain[i] - lose);
        if (this.amt[i] || this.stain[i]) left = true;
      }
      this.dirty.add(c);
      if (!left) { this.used.delete(c); this.film.delete(c); }
    }
  }

  /** Scène rouverte : ce qui s'évapore a séché depuis qu'il a coulé là. */
  age(now) {
    if (!this.kind.vanish || !this.dry) return;
    for (let i = 0; i < this.amt.length; i++) if (this.amt[i] || this.stain[i]) {
      const lose = Math.max(0, now - this.born[i]) / this.dry;
      this.amt[i] = Math.max(0, this.amt[i] - lose); this.stain[i] = Math.max(0, this.stain[i] - lose);
    }
    for (const c of this.used) this.dirty.add(c);
  }

  /** Volume posé au sol (film et sol imbibé), et dissous dans l'eau. */
  volume() {
    const k = 1 / this.rl.R ** 2;
    let ground = 0, water = 0;
    for (let i = 0; i < this.amt.length; i++) { ground += this.amt[i] + this.stain[i]; water += this.cloud[i]; }
    return { ground: ground * k, water: water * k };
  }

  /** Image d'un bloc, bordée de deux points : film, sol imbibé, nuage, sécheresse. */
  pixels(c, now, out = new Uint8Array((CHUNK + 4) ** 2 * 4)) {
    const { W, H } = this.rl, S = CHUNK + 4, x0 = (c % this.cw) * CHUNK - 2, y0 = Math.floor(c / this.cw) * CHUNK - 2;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = Math.max(0, Math.min(H - 1, y0 + y)) * W + Math.max(0, Math.min(W - 1, x0 + x)), o = (y * S + x) * 4;
      out[o] = Math.min(255, this.amt[i] * 85); out[o + 1] = Math.min(255, this.stain[i] * 127); out[o + 2] = Math.min(255, Math.sqrt(this.cloud[i]) * 127); out[o + 3] = this.dryness(i, now) * 255;
    }
    return out;
  }
}

/* -------------------------------------------- */
/*  Gouttes, traînées, empreintes               */
/* -------------------------------------------- */

export const MARK = { DROP: 0, BOOT: 1, SMEAR: 2, PRINT: 3 };

/** Une goutte partie de (x, y) : où elle tombe, arrêtée par ce qui dépasse du sol. */
function fly(rl, x, y, a, d) {
  const h0 = heightAt(rl, x, y), n = Math.ceil(d / 0.12);
  for (let k = 1; k <= n; k++) {
    const u = x + Math.cos(a) * (d * k) / n, v = y + Math.sin(a) * (d * k) / n;
    if (heightAt(rl, u, v) - h0 > 0.9) return Math.max(0, (d * (k - 1.4)) / n);
  }
  return d;
}

/**
 * Marques d'un événement (gouttes, empreintes, traînée), toujours les mêmes pour une même graine.
 *   hit  : { x, y, a (direction du coup, null : toutes), p (gravité 0..1), r (rayon du jeton) }
 *   drip : { pts, p, r, v (cases par seconde), drag }
 *   step : { pts, p, r, v }
 *   walk : { pts, r, v } : pas dans la boue, enfoncés, qui ne pâlissent pas
 * at : délai (secondes) avant que la marque se pose ; ox, oy : d'où part la goutte.
 */
export function eventMarks(ev, rl) {
  const rand = mulberry32(ev.s ?? 1), out = [], TAU = Math.PI * 2;
  const mark = (m) => { if (m.x > -0.2 && m.y > -0.2 && m.x < rl.width + 0.2 && m.y < rl.height + 0.2) out.push({ seed: rand(), k: 1, ...m }); };
  const drop = (x, y, w, l, a, at, ox = x, oy = y) => mark({ type: MARK.DROP, x, y, w, l, a, at, ox, oy });
  if (ev.k === "hit") {
    // Un coup grave gicle en plusieurs battements.
    const beats = ev.p > 0.6 ? 4 : ev.p > 0.3 ? 2 : 1;
    for (let b = 0; b < beats; b++) {
      const force = (0.55 + ev.p) * (1 - b * 0.18), n = Math.round((10 + 46 * ev.p) * (b ? 0.45 : 1)), dir = ev.a === null || ev.a === undefined ? null : ev.a + (rand() - 0.5) * 0.35 * (b + 1);
      for (let k = 0; k < n; k++) {
        const back = dir === null || rand() < 0.12, g = rand() + rand() + rand() - 1.5;
        const a = back ? rand() * TAU : dir + g * 0.62, far = ev.r * (0.35 + rand() * 0.5) + force * (0.15 + 2.1 * rand() ** 1.7) * (back && dir !== null ? 0.4 : 1);
        const d = fly(rl, ev.x, ev.y, a, far), size = (0.012 + 0.05 * rand() ** 4) * (0.8 + ev.p * 0.7);
        // Plus la goutte va loin, plus elle arrive rasante : elle s'étire dans sa direction.
        const stretch = 1 + Math.min(2.2, far * 1.0) * (0.4 + rand() * 0.8);
        const at = b * 0.55 + d / (5 + force * 5) + rand() * 0.08, x = ev.x + Math.cos(a) * d, y = ev.y + Math.sin(a) * d;
        drop(x, y, size, size * stretch, a, at, ev.x, ev.y);
        // Les grosses gouttes éclatent en gouttelettes, vers l'avant.
        if (size > 0.03) for (let j = 0, q = 2 + Math.floor(rand() * 4); j < q; j++) { const e = a + (rand() - 0.5) * 1.3, u = fly(rl, x, y, e, size * (stretch + 0.6 + rand() * 2.5)); drop(x + Math.cos(e) * u, y + Math.sin(e) * u, size * (0.12 + rand() * 0.2), size * (0.16 + rand() * 0.3), e, at + 0.03); }
      }
    }
    return out;
  }
  // Le long d'un déplacement.
  let s = 0;
  const len = [0];
  for (let k = 1; k < ev.pts.length; k++) len.push((s += Math.hypot(ev.pts[k][0] - ev.pts[k - 1][0], ev.pts[k][1] - ev.pts[k - 1][1])));
  if (!s) return out;
  const v = ev.v || 6;
  const at = (d) => { let k = 1; while (k < len.length - 1 && len[k] < d) k++; const [ax, ay] = ev.pts[k - 1], [bx, by] = ev.pts[k], L = len[k] - len[k - 1] || 1, t = (d - len[k - 1]) / L; return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, a: Math.atan2(by - ay, bx - ax) }; };
  if (ev.k === "step" || ev.k === "walk") {
    // Empreintes qui s'effacent pas après pas.
    const stride = Math.max(0.28, ev.r * 0.85), foot = Math.min(0.17, ev.r * 0.36);
    const walk = ev.k === "walk";
    for (let d = stride * 0.5, n = 0; d < s && n < (walk ? 60 : 18); d += stride * (0.92 + rand() * 0.16), n++) {
      const q = at(d), side = n % 2 ? 1 : -1, o = foot * 0.75 * side, k = walk ? 0.75 + rand() * 0.25 : ev.p * 0.87 ** n;
      if (k < 0.06) break;
      mark({ type: walk ? MARK.PRINT : MARK.BOOT, x: q.x - Math.sin(q.a) * o, y: q.y + Math.cos(q.a) * o, w: foot * 0.42 * side, l: foot, a: q.a + side * 0.12 + (rand() - 0.5) * 0.12, at: d / v, k });
    }
    return out;
  }
  if (ev.drag) {
    // Corps traîné : une bande étalée, qui pâlit. La graine dit aussi si le morceau commence (+2) ou finit (+4) la traînée.
    const w = ev.r * 0.62, L = 0.5;
    for (let d = 0; d < s; d += L) { const q = at(Math.min(s, d + L / 2)); mark({ type: MARK.SMEAR, x: q.x, y: q.y, w, l: L * 0.62, a: q.a, at: d / v, k: Math.max(0.2, 0.95 - d / (3 + ev.p * 6)), seed: ((ev.s ?? 1) % 97) / 98 + (d ? 0 : 2) + (d + L < s ? 0 : 4), u: d }); }
  }
  // Gouttes tombées en marchant, rondes, un peu étirées vers l'avant.
  for (let d = rand() * 0.3; d < s; d += (0.1 + rand() * 0.55) / (0.35 + ev.p * 1.5)) {
    const q = at(d), o = (rand() + rand() - 1) * ev.r * 0.7, size = 0.016 + 0.036 * rand() ** 2 * (0.6 + ev.p), x = q.x - Math.sin(q.a) * o, y = q.y + Math.cos(q.a) * o;
    drop(x, y, size, size * (1.05 + rand() * 0.35), q.a, d / v + 0.1);
    if (rand() < 0.4) { const e = rand() * TAU, u = size * (1.5 + rand() * 2); drop(x + Math.cos(e) * u, y + Math.sin(e) * u, size * 0.25, size * 0.3, e, d / v + 0.13); }
  }
  return out;
}
