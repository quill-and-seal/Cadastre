/** Toits vus de dessus, tuile par tuile : deux pans éclairés selon leur orientation, faîtage, lucarnes, cheminées, trous d'incendie. */
import { INK, SUN, f, rng, pick, mix, shade, noise, path, smooth, hand, blob, box, shape, line, disc, crack, rubble, plank, cast, at } from "./ink.js";

const STYLES = {
  tile: { tones: ["#a4583c", "#b2654a", "#96503a", "#bb7350", "#8a4836", "#ad6044"], w: 0.27, h: 0.3, round: 0.5, ridge: "#a95f43" },
  slate: { tones: ["#5f6b76", "#6b7680", "#55606c", "#75808a", "#4e5965", "#6a6f7d"], w: 0.34, h: 0.32, round: 0.12, ridge: "#59636d" },
  shingle: { tones: ["#8b6b4b", "#7d5f42", "#977655", "#6f543b", "#a08160", "#846548"], w: 0.24, h: 0.42, round: 0.06, ridge: "#6d5239" }
};
const lum = (deg) => { const a = (deg * Math.PI) / 180; return -(Math.cos(a) * SUN[0] + Math.sin(a) * SUN[1]); };

/** Un pan : rangées de tuiles de l'égout (y = 0) vers le faîte (y = -d), le long de x. */
function slope(w, d, st, r, seed, dir, holes, hip = 0) {
  const k = lum(dir) * 0.24, rows = Math.max(2, Math.round(d / st.h)), h = d / rows;
  let out = "", soot = "";
  for (let i = 0; i < rows; i++) {
    const y = -i * h, x0 = -w / 2 + (hip * i) / rows, x1 = w / 2 - (hip * i) / rows, n = Math.max(1, Math.round((x1 - x0) / st.w)), tw = (x1 - x0) / n, off = i % 2 ? tw / 2 : 0;
    let band = "";
    for (let j = 0; j <= n; j++) {
      const a = Math.max(x0, x0 + j * tw - off), b = Math.min(x1, x0 + (j + 1) * tw - off), cx = (a + b) / 2, cy = y - h / 2;
      const q = [r(), r(), r(), r()];
      if (b - a < 0.04) continue;
      let burn = 0, gone = holes.length > 0 && q[3] < 0.004;
      for (const o of holes) { const e = Math.hypot(cx - o.x, cy - o.y) / o.r + (noise(cx * 2.2, cy * 2.2, seed) - 0.5) * 0.55; if (e < 0.9) gone = true; burn = Math.max(burn, 1.75 - e); }
      if (gone) continue;
      const n1 = noise(cx * 0.5 + seed, cy * 0.5, 1) - 0.5;
      const c = mix(shade(pick(st.tones, () => q[0]), k + n1 * 0.3 + (q[1] - 0.5) * 0.12), "#16100f", Math.min(0.85, Math.max(0, burn) * 0.9));
      const t = (q[2] - 0.5) * 0.035, e = st.round * Math.min(b - a, h) * 0.7, top = y - h * 1.12, bot = y + 0.035 + t;
      band += `<path d="M${f(a)} ${f(top)}H${f(b)}V${f(bot - e)}Q${f(b)} ${f(bot)} ${f(cx)} ${f(bot)}Q${f(a)} ${f(bot)} ${f(a)} ${f(bot - e)}Z" fill="${c}" stroke="${INK}" stroke-width="0.02"/>`;
      if (q[1] > 0.35) band += `<path d="M${f(a + 0.035)} ${f(top + h * 0.35)}V${f(bot - e - 0.02)}" stroke="#ffeccb" stroke-opacity="${f(0.12 + Math.max(0, k) * 0.7)}" stroke-width="0.022"/>`;
    }
    out += band;
    if (i) soot += `M${f(x0)} ${f(y + 0.02)}H${f(x1)}`;
  }
  return out + line(soot, "#0d0a18", 0.05, 0.13);
}

/** Charpente visible par un trou : pénombre, solives, chevrons calcinés. */
function innards(o, r, hot) {
  const n = 11, rim = blob(o.x, o.y, o.r * 1.12, r, 0.12, n);
  let out = `<path data-z="+-1.4" d="${smooth(rim)}" fill="#120c0d"/><path d="${smooth(rim.map(([x, y]) => [o.x + (x - o.x) * 0.72 + 0.1, o.y + (y - o.y) * 0.72 + 0.12]))}" fill="${hot ? "#51200f" : "#2a1c17"}"/>`;
  if (hot) out += `<path d="${smooth(blob(o.x + 0.05, o.y + 0.1, o.r * 0.5, r, 0.25))}" fill="#b0420f" fill-opacity="0.75"/><path d="${smooth(blob(o.x + 0.05, o.y + 0.1, o.r * 0.3, r, 0.25))}" fill="#f08a22" fill-opacity="0.7"/>`;
  const half = (v) => Math.sqrt(Math.max(0, (o.r * 1.05) ** 2 - v * v));
  for (let u = -o.r + 0.2; u < o.r; u += 0.52) { const h = half(u), cut = r(); out += `<g transform="translate(${f(o.x + u)} ${f(o.y)}) rotate(${f(90 + (r() - 0.5) * 8)})">${plank(cut < 0.35 ? -h : -h, cut < 0.35 ? -h * (0.2 + r() * 0.3) : cut > 0.75 ? h * (0.1 + r() * 0.4) : h, -0.065, 0.065, r, { tone: "#2f211a", ends: [0, cut < 0.35 || cut > 0.75], nails: false, z: "+0.3" })}</g>`; }
  for (let v = -o.r + 0.35; v < o.r; v += 0.75) { const h = half(v); out += `<g transform="translate(${f(o.x)} ${f(o.y + v)}) rotate(${f((r() - 0.5) * 7)})">${plank(-h, h * (r() < 0.5 ? 1 : -0.1), -0.05, 0.05, r, { tone: "#3a291f", ends: [0, 1], nails: false, z: "+0.4" })}</g>`; }
  return out;
}

export function chimney(x, y, r, s = 0.42) {
  let out = cast(path(box(x - s, y - s, s * 2, s * 2)), 0.9, 0, 0.42) + shape(path(hand(box(x - s, y - s, s * 2, s * 2), r, 0.02)), "#8b7a6a", 0.045, ` data-z="+0.8" data-m="stone"`), j = "";
  for (let k = 0; k < 4; k++) { const t = -s + (k * s) / 2 + r() * 0.1; j += `M${f(x + t)} ${f(y - s)}v${f(s * 0.36)}M${f(x + t + 0.05)} ${f(y + s)}v${f(-s * 0.36)}M${f(x - s)} ${f(y + t)}h${f(s * 0.36)}M${f(x + s)} ${f(y + t)}h${f(-s * 0.36)}`; }
  return out + line(j, INK, 0.018, 0.8) + shape(path(box(x - s * 0.62, y - s * 0.62, s * 1.24, s * 1.24)), "#0e0a0b", 0.035) + line(`M${f(x - s + 0.04)} ${f(y + s - 0.04)}V${f(y - s + 0.04)}H${f(x + s - 0.04)}`, "#fff0d0", 0.025, 0.4);
}

/** Lucarne sur le pan sud (dir = 1) ou nord (-1). */
function dormer(x, dir, big, r, a, y = 1.5) {
  const st = { ...big, w: big.w * 0.75, h: big.h * 0.6 };
  const w = 0.62, d = 1.15;
  const side = (s) => `<g transform="rotate(${s * 90})">${slope(d, w * 0.8, st, r, 4, a + (s > 0 ? 180 : 0) + (dir < 0 ? 180 : 0), [])}</g>`;
  return `<g transform="translate(${f(x)} ${f(y * dir)}) scale(1 ${dir})">` + cast(path(box(-w, -d / 2, w * 2, d)), 0.55, dir > 0 ? a : -a, 0.4)
    + `<g transform="translate(${f(-w * 0.8)} 0)">${side(1)}</g><g transform="translate(${f(w * 0.8)} 0)">${side(-1)}</g>`
    + line(`M0 ${-d / 2}V${d / 2 + 0.04}`, INK, 0.13) + line(`M0 ${-d / 2}V${d / 2 + 0.03}`, st.ridge, 0.08) + line(`M${-w * 0.8} ${d / 2 + 0.05}H${w * 0.8}`, INK, 0.1) + line(`M${-w * 0.8} ${d / 2 + 0.04}H${w * 0.8}`, "#8d6a47", 0.055) + "</g>";
}

/**
 * Toit à deux pans (ou quatre : hip) centré en (x, y), faîte le long de w, tourné de a degrés.
 * holes : trous { x, y, r, hot } dans le repère du toit.
 */
export function roof({ x, y, a = 0, w, d, style = "tile", hip = 0, holes = [], dormers = [], chimneys = [], h = 2.2, seed = 1 }) {
  const st = STYLES[style], r = rng(seed), hd = d / 2, loc = (s) => holes.map((o) => ({ ...o, x: s * o.x, y: s * o.y - hd }));
  let out = cast(path(box(-w / 2, -hd, w, d)), h, a, 0.42) + `<path data-z="${h}" data-m="wood" d="${path(box(-w / 2, -hd, w, d))}" fill="#1a1110" stroke="${INK}" stroke-width="0.09"/>`;
  for (const o of holes) out += innards(o, r, o.hot);
  if (hip) for (const s of [-1, 1]) out += `<g transform="translate(${f((s * w) / 2)} 0) rotate(${-90 * s})">${slope(d, hip, st, r, seed + s, s > 0 ? a : a + 180, holes.map((o) => ({ ...o, x: -s * o.y, y: s * o.x - w / 2 })), hd)}</g>`;
  out += `<g transform="translate(0 ${hd})">${slope(w, hd, st, r, seed, a + 90, loc(1), hip)}</g><g transform="translate(0 ${-hd}) rotate(180)">${slope(w, hd, st, r, seed + 9, a - 90, loc(-1), hip)}</g>`;
  // Faîtage et arêtes : tuiles posées en ligne.
  const ridge = (p, q) => {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.round(L / 0.42), ang = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI;
    let g = "";
    for (let k = 0; k < n; k++) {
      const s = ((k + 0.5) * L) / n, px = p[0] + ((q[0] - p[0]) * s) / L, py = p[1] + ((q[1] - p[1]) * s) / L, near = Math.max(0, ...holes.map((o) => 1.7 - Math.hypot(px - o.x, py - o.y) / o.r));
      if (near > 0.75 || r() < 0.02) continue;
      g += at(px, py, ang, shape(path(hand(box(-L / n / 2 - 0.03, -0.13, L / n + 0.05, 0.26), r, 0.015)), mix(shade(st.ridge, 0.1 + (r() - 0.5) * 0.2), "#17100f", near), 0.028) + line(`M${f(-L / n / 2 + 0.04)} -0.06h${f(L / n - 0.08)}`, "#ffefd0", 0.035, 0.3));
    }
    return g;
  };
  if (hip) for (const s of [-1, 1]) for (const v of [-1, 1]) out += ridge([(s * w) / 2, v * hd], [s * (w / 2 - hip), 0]);
  out += ridge([-w / 2 + hip, 0], [w / 2 - hip, 0]);
  if (!hip) for (const s of [-1, 1]) for (const v of [-1, 1]) out += at((s * w) / 2 - s * 0.06, (v * hd) / 2, 90, plank(-hd / 2 - 0.05, hd / 2, -0.09, 0.09, r, { tone: "#76583c", z: h }));
  for (const q of dormers) out += dormer(q.x, q.dir ?? 1, st, r, a, q.y ?? hd * 0.52);
  for (const q of chimneys) out += chimney(q.x, q.y, r, q.s);
  // Tuiles tombées et fissures au bord des trous.
  for (const o of holes) for (let k = 0; k < 16; k++) { const t = r() * 6.28, e = o.r * (1 + r() * 0.55); out += at(o.x + Math.cos(t) * e, o.y + Math.sin(t) * e, r() * 360, shape(path(box(-0.1, -0.08, 0.15 + r() * 0.08, 0.15)), mix(pick(st.tones, r), "#17100f", 0.3 + r() * 0.3), 0.022)); }
  return at(x, y, a, out);
}

/** Tour ronde de pierre : assises en couronne, créneaux, plancher de guet, brasero. */
export function tower({ x, y, r: R = 1.7, hurt = false, seed = 5 }) {
  const r = rng(seed), circle = (q) => smooth(blob(0, 0, q, r, 0.008, 40));
  let out = cast(circle(R), 2.2, 0, 0.42) + shape(circle(R), "#6a5c50", 0.06, ` data-z="2.2" data-m="stone"`);
  const n = Math.round(R * 11);
  for (const [q0, q1, m, gap] of [[R * 0.7, R * 0.99, n, 0], [R * 0.76, R * 1.05, Math.round(n / 2) * 2, 1]]) for (let k = 0; k < m; k++) {
    if (gap && k % 2) continue;
    if (hurt && gap && k > m * 0.05 && k < m * 0.27) continue;
    const g = 0.012, a = (k / m) * 6.2832 + g, b = ((k + 1) / m) * 6.2832 - g, c = (a + b) / 2, P = (t, q) => [Math.cos(t) * q, Math.sin(t) * q];
    const p = [P(a, q0), P(c, q0), P(b, q0), P(b, q1), P(c, q1), P(a, q1)], tone = shade(pick(["#b7a484", "#a89576", "#c1ae8d"], r), (r() - 0.5) * 0.15 + (gap ? 0.08 : -0.12));
    if (gap) out += cast(path(p), 0.28, 0, 0.45);
    out += shape(path(p), tone, 0.032, ` data-z="${gap ? 2.7 : 2.25}" data-m="stone"`) + line(path(p.map(([u, v]) => { const m2 = P(c, (q0 + q1) / 2); return [m2[0] + (u - m2[0]) * 0.86, m2[1] + (v - m2[1]) * 0.86]; })), "#fff3d6", 0.02, 0.25);
  }
  const q = R * 0.7;
  out += shape(circle(q), "#33251d", 0.05, ` data-z="1.9" data-m="wood"`);
  for (let v = -q; v < q - 0.05; v += 0.27) { const m = Math.max(Math.abs(v), Math.abs(v + 0.27)), h = Math.sqrt(Math.max(0, q * q - m * m)); if (h > 0.15) out += plank(-h, h, v, v + 0.26, r, { z: 1.9, ends: hurt && v > 0 && r() < 0.3 ? [0, 1] : [0, 0] }); }
  out += `<path d="M${f(-q * 0.98)} 0A${f(q * 0.98)} ${f(q * 0.98)} 0 0 1 ${f(q * 0.7)} ${f(-q * 0.68)}A${f(q * 1.15)} ${f(q * 1.15)} 0 0 0 ${f(-q * 0.98)} 0Z" fill="#0d0a18" fill-opacity="0.45"/>`;
  out += shape(path(box(-q * 0.62, -0.05, 0.6, 0.6)), "#5d432c", 0.035) + line(`M${f(-q * 0.62 + 0.2)} -0.03v0.56M${f(-q * 0.62 + 0.4)} -0.03v0.56`, INK, 0.02) + disc(-q * 0.62 + 0.5, 0.25, 0.04, "#25211f");
  if (hurt) { out += rubble(R * 0.7, R * 0.62, 0.55, 26, r, ["#b7a484", "#a08d70", "#8f7e65"]); for (let k = 0; k < 4; k++) out += crack(R * 0.6, R * 0.5, r() * 6.28, 0.9, r, 0.05, 2); }
  return at(x, y, 0, out);
}
