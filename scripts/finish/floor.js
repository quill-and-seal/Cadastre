/** Sols posés pièce par pièce : pavés qui suivent une courbe, tabliers de planches, bordures de quai. */
import { INK, f, rng, pick, mix, shade, noise, path, smooth, hand, blob, shape, line, disc, crack, rubble, plank, cast, at, woodTone } from "./ink.js";

/** Repère le long d'une ligne : P(s, d) = point à la distance d du côté gauche de la ligne. */
export function along(pts) {
  const acc = [0];
  for (let k = 1; k < pts.length; k++) acc.push(acc[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
  const nrm = pts.map((_, k) => { const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / L, -(b[0] - a[0]) / L]; });
  const P = (s, d) => {
    let lo = 0, hi = acc.length - 2;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (acc[m] <= s) lo = m; else hi = m - 1; }
    const t = (s - acc[lo]) / (acc[lo + 1] - acc[lo]), mixv = (a, b) => a + (b - a) * t;
    return [mixv(pts[lo][0], pts[lo + 1][0]) + mixv(nrm[lo][0], nrm[lo + 1][0]) * d, mixv(pts[lo][1], pts[lo + 1][1]) + mixv(nrm[lo][1], nrm[lo + 1][1]) * d];
  };
  return { P, L: acc.at(-1) };
}

/**
 * Pavage : rangées parallèles à la ligne guide, pierres de longueurs inégales, usées par endroits.
 * Un impact (hits) arrache les pierres du centre, déplace et casse celles du bord.
 */
export function paving(o, view) {
  const { guide, from = 0, to = 10, course = 0.42, len = [0.55, 1.15], tones = ["#b59d7b", "#ac9372", "#bda686", "#a48b6b", "#b8a07c"], bed = "#4a392b", hits = [], seed = 1 } = o;
  const { P, L } = along(guide), r = rng(seed);
  let stones = "", light = "", dark = "", sh = "", marks = "";
  for (let d = from; d < to - 0.05;) {
    const c = course * (0.9 + r() * 0.2), d1 = Math.min(to, d + c);
    for (let s = -r() * len[1]; s < L;) {
      const s0 = Math.max(0, s), [ax, ay] = P(s0, d), [bx, by] = P(Math.min(L, s0 + 0.1), d), k = Math.max(0.15, Math.hypot(bx - ax, by - ay) / 0.1);
      const step = (len[0] + r() * (len[1] - len[0])) / k, s1 = Math.min(L, s + step), gs = 0.013 / k;
      s += step;
      const rs = [r(), r(), r(), r(), r(), r()];
      if (s1 - s0 < 0.12 / k || ax < view[0] - 2 || ax > view[2] + 2 || ay < view[1] - 2 || ay > view[3] + 2) continue;
      const j = (v) => (v - 0.5) * 0.022, g = 0.013;
      let p = [P(s0 + gs, d + g + j(rs[0])), P((s0 + s1) / 2, d + g), P(s1 - gs, d + g + j(rs[1])), P(s1 - gs, d1 - g + j(rs[2])), P((s0 + s1) / 2, d1 - g), P(s0 + gs, d1 - g + j(rs[3]))];
      let cx = p.reduce((a, q) => a + q[0], 0) / 6, cy = p.reduce((a, q) => a + q[1], 0) / 6, out = false, near = 0;
      for (const h of hits) {
        const dx = cx - h.x, dy = cy - h.y, q = Math.hypot(dx, dy) / h.r, e = q + (noise(cx * 2, cy * 2, 3) - 0.5) * 0.4;
        if (e < 0.72) { out = true; break; }
        if (e < 1.2) {
          const push = (1.2 - e) * 0.42 * h.r * (0.4 + r()), a = (r() - 0.5) * 1.3 * (1.3 - e), ca = Math.cos(a), sa = Math.sin(a), z = e < 1.02 ? 0.62 + r() * 0.3 : 0.97, ux = dx / (q * h.r), uy = dy / (q * h.r);
          p = p.map(([x, y]) => [cx + ((x - cx) * ca - (y - cy) * sa) * z + ux * push, cy + ((x - cx) * sa + (y - cy) * ca) * z + uy * push]);
          cx += ux * push; cy += uy * push; near = 1.2 - e;
          sh += path(p.map(([x, y]) => [x + 0.05, y + 0.06]));
        }
      }
      if (out) continue;
      const n = noise(cx * 0.35, cy * 0.35, seed) - 0.5, n2 = noise(cx * 1.1, cy * 1.1, seed + 5) - 0.5;
      const col = mix(shade(pick(tones, r), n * 0.42 + n2 * 0.2 + (rs[4] - 0.5) * 0.12), "#4a3524", near * 0.7);
      stones += `<path data-z="0" data-m="stone" d="${path(p)}" fill="${col}"/>`;
      // Arête éclairée au nord-ouest, creusée au sud-est.
      for (let i = 0; i < p.length; i++) {
        const a = p[i], b = p[(i + 1) % p.length], ny = (a[1] + b[1]) / 2 - cy, nx = (a[0] + b[0]) / 2 - cx, t = nx * 0.62 + ny * 0.78;
        const e = (q) => [q[0] + (cx - q[0]) * 0.05, q[1] + (cy - q[1]) * 0.09];
        const [u, v] = [e(a), e(b)], seg = `M${f(u[0])} ${f(u[1])}L${f(v[0])} ${f(v[1])}`;
        if (t < -0.05) light += seg; else if (t > 0.05) dark += seg;
      }
      if (rs[5] < 0.09) marks += crack(p[1][0], p[1][1], Math.atan2(cy - p[1][1], cx - p[1][0]), course * 1.1, r, 0.022, 1);
      else if (rs[5] < 0.3) for (let i = 0; i < 3; i++) marks += `<path d="${path(blob(cx + (r() - 0.5) * 0.4, cy + (r() - 0.5) * 0.2, 0.012 + r() * 0.022, r, 0.4, 5))}" fill="${INK}" fill-opacity="0.45"/>`;
      else if (rs[5] > 0.965) { let g = ""; for (let i = 0; i < 14; i++) { const a = r() * 6.28, l = 0.02 + r() * 0.055; g += `M${f(p[0][0])} ${f(p[0][1])}l${f(Math.cos(a) * l)} ${f(Math.sin(a) * l)}`; } marks += line(g, "#2c3a1e", 0.036) + line(g, "#65743f", 0.016); }
      else if (rs[5] < 0.36) marks += `<path d="${path(blob(p[2][0], p[2][1], 0.06 + r() * 0.05, r, 0.4, 7))}" fill="${bed}"/>`;
    }
    d = d1;
  }
  const A = Array.from({ length: 90 }, (_, k) => P((L * k) / 89, from)), B = Array.from({ length: 90 }, (_, k) => P((L * (89 - k)) / 89, to));
  return `<path data-z="-0.03" d="${path([...A, ...B])}" fill="${bed}"/>` + (sh ? `<path d="${sh}" fill="#0d0a18" fill-opacity="0.5"/>` : "") + stones
    + line(dark, "#2a1a14", 0.03, 0.32) + line(light, "#fff1d2", 0.024, 0.34) + marks;
}

/** Bordure de quai : grosses pierres taillées, et le mur qui descend dans l'eau (algues, assises). */
export function coping({ guide, width = 0.62, drop = 0.42, hits = [], seed = 3 }) {
  const { P, L } = along(guide), r = rng(seed), wall = [], N = Math.round(L * 3);
  for (let k = 0; k <= N; k++) wall.push(P((L * k) / N, 0.05));
  for (let k = N; k >= 0; k--) wall.push(P((L * k) / N, -drop));
  let out = shape(path(wall), "#5d5147", 0.045, ` data-z="-0.6" data-m="stone"`), rows = "", moss = "";
  for (let s = 0; s < L; s += 0.35 + r() * 0.4) { const u = r() < 0.5 ? 0 : drop / 2; const a = P(s, -u), b = P(s, -u - drop / 2); rows += `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}`; }
  rows += path(Array.from({ length: N + 1 }, (_, k) => P((L * k) / N, -drop / 2)), false);
  for (let s = 0; s < L; s += 0.22) if (noise(s * 0.6, 3, seed) > 0.35) { const [x, y] = P(s, -drop + 0.05); moss += path(blob(x, y, 0.07 + r() * 0.13, r, 0.35, 7)); }
  out += line(rows, INK, 0.022, 0.75) + `<path d="${moss}" fill="#44503a" fill-opacity="0.85"/>`;
  for (let s = 0; s < L;) {
    const s1 = Math.min(L, s + 0.95 + r() * 0.65), m = P((s + s1) / 2, width / 2), h = hits.find((q) => Math.hypot(q.x - m[0], q.y - m[1]) < q.r * 1.05);
    const g = 0.012, p = hand([P(s + g, 0), P((s + s1) / 2, -0.02), P(s1 - g, 0), P(s1 - g, width), P((s + s1) / 2, width), P(s + g, width)], r, 0.014, 0.25);
    s = s1;
    if (h && r() < 0.65) { out += rubble(m[0], m[1], 0.45, 9, r, ["#b3a083", "#9c8a70", "#c0ad8f"]); continue; }
    const c = shade("#c3b08f", (noise(m[0] * 0.5, m[1] * 0.5, 9) - 0.5) * 0.35 + (r() - 0.5) * 0.12);
    out += shape(path(p), c, 0.036, ` data-z="0.06" data-m="stone"`);
    const q = p.map(([x, y]) => [m[0] + (x - m[0]) * 0.93, m[1] + (y - m[1]) * 0.86]);
    out += line(path(q), "#fff3d6", 0.024, 0.35);
    if (r() < 0.3) out += crack(p[0][0], p[0][1], Math.atan2(m[1] - p[0][1], m[0] - p[0][0]), 0.6, r, 0.03, 1);
    if (r() < 0.5) out += `<path d="${path(blob(m[0] + (r() - 0.5) * 0.7, m[1] + (r() - 0.5) * 0.2, 0.02 + r() * 0.03, r, 0.4, 6))}" fill="${INK}" fill-opacity="0.4"/>`;
  }
  return out;
}

/** Tablier de planches sur pilotis : ponton, appontement. hits casse et noircit les planches. (x, y) : milieu du départ, a : direction (degrés). */
export function deck({ x, y, a, length, width, hits = [], seed = 1, step = 0.34, over = true }) {
  const r = rng(seed), t = (a * Math.PI) / 180, w = width / 2, loc = hits.map((h) => ({ u: (h.x - x) * Math.cos(t) + (h.y - y) * Math.sin(t), v: -(h.x - x) * Math.sin(t) + (h.y - y) * Math.cos(t), r: h.r }));
  const lost = (u, v) => loc.some((h) => Math.hypot(u - h.u, v - h.v) < h.r * 0.8);
  let under = "", top = "", posts = "", sh = "";
  for (const v of [-w * 0.62, w * 0.62]) for (let u = 0; u < length;) { const e = Math.min(length, u + 2.4); if (!lost((u + e) / 2, v)) under += plank(u, e, v - 0.1, v + 0.1, r, { tone: "#54402e", nails: false, z: -0.1 }); u = e; }
  // Chaque planche est dessinée debout (le long de v), dans un repère tourné d'un quart de tour.
  let boards = "";
  for (let u = 0.02; u < length - 0.1; u += step) {
    const c = u + step / 2, slip = (r() - 0.5) * 0.07;
    let parts = [[-w + slip - r() * 0.04, w + slip + r() * 0.04, 0, 0]], burn = 0;
    for (const h of loc) {
      const e = Math.abs(c - h.u) / h.r; burn = Math.max(burn, 1.5 - Math.hypot(c - h.u, Math.max(0, Math.abs(h.v) - w)) / h.r);
      if (e >= 1) continue;
      const half = h.r * Math.sqrt(1 - e * e) * (0.62 + r() * 0.62), lo = h.v - half, hi = h.v + half;
      parts = parts.flatMap(([p, q, el, er]) => (hi < p || lo > q ? [[p, q, el, er]] : [[p, lo, el, 1], [hi, q, 1, er]].filter(([m, n]) => n - m > 0.12)));
    }
    for (const [p, q, el, er] of parts) {
      boards += plank(p, q, -(u + step - 0.012), -(u + 0.012), r, { ends: [el, er], burn: el || er ? 0.35 + r() * 0.35 : Math.max(0, burn) * 0.35 * r(), z: 0.05 });
      sh += `M${f(u)} ${f(p)}H${f(u + step)}V${f(q)}H${f(u)}Z`;
    }
  }
  if (over) for (let u = 0.25; u <= length + 0.1; u += Math.max(1.6, (length - 0.5) / Math.max(1, Math.round((length - 0.5) / 2.3)))) for (const s of [-1, 1]) {
    if (lost(u, s * w)) continue;
    const q = 0.17 + r() * 0.03, py = s * (w + 0.09), c = woodTone(r);
    const ring = smooth(blob(u, py, q, r, 0.07, 10));
    posts += cast(ring, 0.55, a, 0.4) + shape(ring, shade(c, -0.35), 0.04, ` data-z="0.4" data-m="wood"`) + `<path d="${smooth(blob(u - 0.015, py - 0.015, q * 0.74, r, 0.06, 10))}" fill="${shade(c, 0.12)}"/>` + line(`M${f(u - q * 0.35)} ${f(py)}a${f(q * 0.35)} ${f(q * 0.35)} 0 1 1 ${f(q * 0.3)} ${f(q * 0.33)}M${f(u - 0.02)} ${f(py)}l${f(q * 0.6)} ${f(-q * 0.35)}`, shade(c, -0.5), 0.014, 0.8);
  }
  return at(x, y, a, (over ? cast(sh, 0.6, a, 0.36) : "") + under + `<g transform="rotate(90)">${boards}</g>` + posts);
}
