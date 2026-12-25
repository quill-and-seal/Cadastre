/**
 * Relief d'un dessin SVG : lit les formes qui portent une hauteur (depth.js) et les pose sur une
 * carte de profondeur, à leur place et dans l'ordre où elles sont dessinées.
 * Pur : un petit lecteur de SVG suffit, les dessins viennent tous du module.
 */
const IDENTITY = [1, 0, 0, 1, 0, 0];
const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const numbers = (s) => (s?.match(/-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/gi) ?? []).map(Number);

/** Matrice d'un attribut transform. */
export function matrixOf(transform) {
  let m = IDENTITY;
  for (const [, kind, args] of (transform ?? "").matchAll(/(\w+)\(([^)]*)\)/g)) {
    const [a = 0, b, c = 0] = numbers(args);
    if (kind === "translate") m = mul(m, [1, 0, 0, 1, a, b ?? 0]);
    else if (kind === "scale") m = mul(m, [a, 0, 0, b ?? a, 0, 0]);
    else if (kind === "rotate") { const r = (a * Math.PI) / 180, x = b ?? 0; m = mul(mul(m, [1, 0, 0, 1, x, c]), mul([Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0], [1, 0, 0, 1, -x, -c])); }
  }
  return m;
}

/** Morceaux d'un tracé : [{ pts, closed }]. Les courbes sont coupées en segments ; un arc devient une corde. */
export function pathPoints(d) {
  const out = [];
  let cur = null, x = 0, y = 0, sx = 0, sy = 0;
  const to = (u, v) => { if (!cur) out.push((cur = { pts: [[x, y]], closed: false })); cur.pts.push([(x = u), (y = v)]); };
  for (const [, cmd, args] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const n = numbers(args), rel = cmd === cmd.toLowerCase(), c = cmd.toUpperCase();
    if (c === "Z") { if (cur) cur.closed = true; cur = null; x = sx; y = sy; continue; }
    const size = { M: 2, L: 2, H: 1, V: 1, Q: 4, C: 6, A: 7 }[c];
    for (let k = 0; k + size <= n.length; k += size) {
      const ox = rel ? x : 0, oy = rel ? y : 0, p = n.slice(k, k + size);
      if (c === "M" && !k) { x = sx = p[0] + ox; y = sy = p[1] + oy; out.push((cur = { pts: [[x, y]], closed: false })); }
      else if (c === "M" || c === "L") to(p[0] + ox, p[1] + oy);
      else if (c === "H") to(p[0] + ox, y);
      else if (c === "V") to(x, p[0] + oy);
      else if (c === "A") to(p[5] + ox, p[6] + oy);
      else {
        const x0 = x, y0 = y, q = p.map((v, i) => v + (i % 2 ? oy : ox)), N = c === "Q" ? 5 : 8;
        for (let i = 1; i <= N; i++) {
          const t = i / N, s = 1 - t;
          if (c === "Q") to(s * s * x0 + 2 * s * t * q[0] + t * t * q[2], s * s * y0 + 2 * s * t * q[1] + t * t * q[3]);
          else to(s ** 3 * x0 + 3 * s * s * t * q[0] + 3 * s * t * t * q[2] + t ** 3 * q[4], s ** 3 * y0 + 3 * s * s * t * q[1] + 3 * s * t * t * q[3] + t ** 3 * q[5]);
        }
      }
    }
  }
  return out;
}

const attr = (s, name) => s.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`))?.[1];

/** Formes d'un SVG qui ont une hauteur : [{ parts, stroke (demi-largeur, 0 : pleine), z, edge, add, m }]. */
export function depthShapes(svg, at = IDENTITY) {
  const out = [], stack = [at];
  for (const [, close, tag, a, self] of svg.matchAll(/<(\/?)(g|rect|circle|ellipse|path)\b([^>]*?)(\/?)>/g)) {
    if (tag === "g") { if (close) stack.pop(); else if (!self) stack.push(mul(stack.at(-1), matrixOf(attr(a, "transform")))); continue; }
    const z = close ? null : attr(a, "data-z");
    if (!z) continue;
    const m = mul(stack.at(-1), matrixOf(attr(a, "transform"))), k = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])), v = (name) => Number(attr(a, name) ?? 0);
    let parts;
    if (tag === "rect") { const x = v("x"), y = v("y"), w = v("width"), h = v("height"); parts = [{ pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], closed: true }]; }
    else if (tag === "path") parts = pathPoints(attr(a, "d") ?? "");
    else { const rx = v(tag === "circle" ? "r" : "rx"), ry = tag === "circle" ? rx : v("ry"); parts = [{ pts: Array.from({ length: 20 }, (_, i) => [v("cx") + Math.cos(i * Math.PI / 10) * rx, v("cy") + Math.sin(i * Math.PI / 10) * ry]), closed: true }]; }
    for (const p of parts) p.pts = p.pts.map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
    const add = z[0] === "+", [top, edge] = (add ? z.slice(1) : z).split("~").map(Number), hollow = attr(a, "fill") === "none" || (tag === "path" && !attr(a, "fill"));
    out.push({ parts, stroke: hollow ? (v("stroke-width") * k) / 2 : 0, z: top * k, edge: (edge ?? top) * k, add, m: attr(a, "data-m") ?? "" });
  }
  return out;
}

const segDist = (x, y, a, b) => { const u = b[0] - a[0], v = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v || 1))); return Math.hypot(x - a[0] - u * t, y - a[1] - v * t); };

/**
 * Pose un dessin sur un relief.
 * @param {object} rl  relief (relief.js)
 * @param {{at?:number[], base?:number|Float32Array, mats?:Record<string, number>}} [o]
 *   base : hauteur du sol sous le dessin, la même partout ou point par point
 */
export function stampSVG(rl, svg, { at = IDENTITY, base = 0, mats = {} } = {}) {
  const { W, H, R, h, m } = rl, ground = typeof base === "number" ? () => base : (i) => base[i];
  for (const s of depthShapes(svg, at)) {
    const mat = mats[s.m], add = s.add ? new Map() : null;
    // t : 0 au bord, 1 au plus loin du bord.
    const put = (i, t) => {
      const v = s.z === s.edge ? s.z : s.edge + (s.z - s.edge) * Math.sqrt(1 - (1 - t) ** 2);
      if (add) { if (Math.abs(v) > Math.abs(add.get(i) ?? 0)) add.set(i, v); return; }
      const b = ground(i) + v;
      if (s.z < 0 ? b < h[i] : b >= h[i]) { h[i] = b; if (mat !== undefined) m[i] = mat; }
    };
    for (const { pts, closed } of s.parts) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      const r = s.stroke ? Math.max(s.stroke, 0.5 / R) : 0;
      if (x1 + r < 0 || y1 + r < 0 || x0 - r > rl.width || y0 - r > rl.height) continue;
      if (r) {
        const line = closed ? [...pts, pts[0]] : pts, thin = add ? s.stroke / r : 1;
        for (let k = 0; k + 1 < line.length || (k === 0 && line.length === 1); k++) {
          const a = line[k], b = line[k + 1] ?? a;
          for (let y = Math.max(0, Math.ceil((Math.min(a[1], b[1]) - r) * R - 0.5)); y < H && (y + 0.5) / R <= Math.max(a[1], b[1]) + r; y++)
            for (let x = Math.max(0, Math.ceil((Math.min(a[0], b[0]) - r) * R - 0.5)); x < W && (x + 0.5) / R <= Math.max(a[0], b[0]) + r; x++) {
              const d = segDist((x + 0.5) / R, (y + 0.5) / R, a, b);
              if (d < r) put(y * W + x, (1 - d / r) * thin);
            }
        }
        continue;
      }
      // Forme pleine, ligne par ligne (règle non nulle).
      const cells = [], n = pts.length;
      for (let y = Math.max(0, Math.ceil(y0 * R - 0.5)); y < H && (y + 0.5) / R < y1; y++) {
        const Y = (y + 0.5) / R, cuts = [];
        for (let k = 0; k < n; k++) { const a = pts[k], b = pts[(k + 1) % n]; if (a[1] <= Y !== b[1] <= Y) cuts.push([a[0] + ((b[0] - a[0]) * (Y - a[1])) / (b[1] - a[1]), a[1] < b[1] ? 1 : -1]); }
        cuts.sort((a, b) => a[0] - b[0]);
        for (let k = 0, w = 0; k + 1 < cuts.length; k++) if ((w += cuts[k][1])) for (let x = Math.max(0, Math.ceil(cuts[k][0] * R - 0.5)); x < W && (x + 0.5) / R < cuts[k + 1][0]; x++) cells.push(y * W + x);
      }
      if (s.z === s.edge) { for (const i of cells) put(i, 1); continue; }
      const far = cells.map((i) => { const x = ((i % W) + 0.5) / R, y = (Math.floor(i / W) + 0.5) / R; let d = Infinity; for (let k = 0; k < n; k++) d = Math.min(d, segDist(x, y, pts[k], pts[(k + 1) % n])); return d; });
      const most = far.reduce((a, b) => Math.max(a, b), 1e-6);
      cells.forEach((i, k) => put(i, far[k] / most));
    }
    if (add) for (const [i, v] of add) h[i] += v;
  }
  return rl;
}
