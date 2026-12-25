/** Toits vus de dessus, tuile par tuile : deux pans éclairés selon leur orientation, faîtage, lucarnes, cheminées, trous d'incendie. */
import { ivy, patches } from "./overgrowth.js";
import { INK, SUN, f, rng, pick, mix, shade, noise, path, smooth, hand, blob, box, shape, line, disc, crack, rubble, plank, cast, turned, at } from "./ink.js";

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

/** Chevrons rompus au-dessus d'un toit effondré : on voit la pièce entre eux. */
function rafters(o, r) {
  let out = "";
  const tone = () => pick(["#5d4e3c", "#6b5a45", "#4e4234"], r);
  for (let u = -o.r + 0.25; u < o.r; u += 0.55 + r() * 0.3) { const h = Math.sqrt(Math.max(0, (o.r * 1.1) ** 2 - u * u)), s = r() < 0.5 ? 1 : -1, l = r() < 0.2 ? 2 * h : h * (0.25 + r() * 0.6); out += at(o.x + u, o.y, 90 + (r() - 0.5) * 9, plank(s > 0 ? -h : h - l, s > 0 ? -h + l : h, -0.065, 0.065, r, { tone: tone(), ends: [s < 0, s > 0], nails: false, z: "+0.3" })); }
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

/* -------------------------------------------- */
/*  Toit posé sur les murs d'un bâtiment        */
/* -------------------------------------------- */

export const ROOF_STYLES = ["thatch", "tile", "shingle", "slate"];
const THATCH = { tones: ["#a88b52", "#b89a5e", "#98793f", "#c2a568", "#8b6f3c"], h: 0.62, ridge: "#8a6c3a" };
const q8 = (v) => Math.round(v * 14) / 14;

/** Contour agrandi de d, sommet par sommet (l'avant-toit). */
function outset(pts, d) {
  const n = pts.length;
  return pts.map((p, k) => {
    const a = pts[(k + n - 1) % n], b = pts[(k + 1) % n], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u) || 1, lv = Math.hypot(...v) || 1;
    const nx = u[1] / lu + v[1] / lv, ny = -u[0] / lu - v[0] / lv, L = Math.hypot(nx, ny) || 1, c = Math.max(0.55, L / 2);
    return [p[0] + ((nx / L) * d) / c, p[1] + ((ny / L) * d) / c];
  });
}
/** Demi-plan : garde le côté où côté(p) >= 0. */
const clipHalf = (pts, side) => pts.flatMap((p, k) => {
  const q = pts[(k + 1) % pts.length], a = side(p), b = side(q), out = a >= 0 ? [p] : [];
  if (a * b < 0) { const t = a / (a - b); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  return out;
});

/** Repère du toit : le faîte suit le grand côté du plus petit rectangle qui contient les murs. */
function roofFrame(pts) {
  let best = null;
  pts.forEach((p, k) => {
    const q = pts[(k + 1) % pts.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (L < 0.4) return;
    const c = (q[0] - p[0]) / L, s = (q[1] - p[1]) / L, U = pts.map(([x, y]) => x * c + y * s), V = pts.map(([x, y]) => -x * s + y * c);
    const u0 = Math.min(...U), u1 = Math.max(...U), v0 = Math.min(...V), v1 = Math.max(...V), area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area - 1e-6) best = { area, c, s, u0, u1, v0, v1 };
  });
  if (!best) return null;
  let { c, s, u0, u1, v0, v1 } = best;
  if (v1 - v0 > u1 - u0) [c, s, u0, u1, v0, v1] = [-s, c, v0, v1, -u1, -u0];
  const u = (u0 + u1) / 2, v = (v0 + v1) / 2;
  return { c, s, x: u * c - v * s, y: u * s + v * c, w: u1 - u0, d: v1 - v0, a: (Math.atan2(s, c) * 180) / Math.PI };
}

/**
 * Un pan quelconque : rangées de l'égout au faîte, coupées aux bords du pan. Les tuiles sont
 * regroupées par teinte, l'encre et les ombres par pan : un toit entier tient en quelques tracés.
 */
function pan(face, g, st, style, seed, world, holes) {
  const r = rng(seed), F = face.map(([u, v]) => [u * g[1] - v * g[0], u * g[0] + v * g[1]]), H = holes.map((o) => ({ ...o, x: o.x * g[1] - o.y * g[0], y: o.x * g[0] + o.y * g[1] }));
  const y0 = Math.min(...F.map((p) => p[1])), y1 = Math.max(...F.map((p) => p[1])), rows = Math.max(1, Math.round((y1 - y0) / st.h)), h = (y1 - y0) / rows;
  const span = (y) => { let a = Infinity, b = -Infinity; F.forEach((p, k) => { const q = F[(k + 1) % F.length]; if ((p[1] - y) * (q[1] - y) > 0 || p[1] === q[1]) return; const x = p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]); a = Math.min(a, x); b = Math.max(b, x); }); return a < b ? [a, b] : null; };
  const groups = new Map(), add = (c, d) => groups.set(c, (groups.get(c) ?? "") + d), k0 = lum(world) * 0.24, thatch = style === "thatch";
  const fate = (x, y) => { let burn = 0, gone = false; for (const o of H) { const e = Math.hypot(x - o.x, y - o.y) / o.r + (noise(x * 2.2, y * 2.2, seed) - 0.5) * 0.55; if (e < 0.9) gone = true; burn = Math.max(burn, (1.75 - e) * (o.old ? 0.3 : 1)); } return [gone, Math.round(Math.min(0.85, Math.max(0, burn) * 0.9) * 5) / 5]; };
  let ink = "", joints = "", sh = "", shine = "";
  for (let i = 0; i < rows; i++) {
    const lo = y1 - i * h, hi = lo - h, A = span(lo - 0.004), B = span(hi + 0.004);
    if (!A && !B) continue;
    const S0 = A ?? B, S1 = B ?? A, L = Math.min(S0[0], S1[0]), R = Math.max(S0[1], S1[1]), at0 = (x) => Math.max(S0[0], Math.min(S0[1], x)), at1 = (x) => Math.max(S1[0], Math.min(S1[1], x));
    if (thatch) {
      for (let x = L; x < R; x += 0.042) {
        const u = r(), y = lo - r() * h, l = 0.3 + r() * 0.4, lim = (yy) => span(Math.max(y0 + 0.004, Math.min(y1 - 0.004, yy))), a = lim(y), b = lim(y - l), X = x + (u - 0.5) * 0.05;
        if (!a || !b || X < a[0] || X > a[1] || X < b[0] || X > b[1]) continue;
        const [gone, burn] = fate(X, y - l / 2);
        if (gone) continue;
        const n = noise(X * 0.6 + seed, y * 0.6, 1) - 0.5;
        add(mix(shade(st.tones[Math.floor(r() * 5)], q8(k0 + n * 0.3 + (u - 0.5) * 0.16)), "#16100f", burn), `M${f(X)} ${f(Math.min(y1 + 0.03, y + 0.05))}l${f((r() - 0.5) * 0.07)} ${f(-Math.min(l, y - y0))}`);
      }
      // Bord de chaque couche de chaume, irrégulier.
      if (i) { let d = ""; for (let x = S0[0] + 0.05; x < S0[1]; x += 0.16) { if (fate(x, lo)[0]) { d += ""; continue; } d += `M${f(x)} ${f(lo + (r() - 0.5) * 0.09)}l0.13 ${f((r() - 0.5) * 0.06)}`; } sh += d; }
      continue;
    }
    const n = Math.max(1, Math.round((R - L) / st.w)), tw = (R - L) / n, off = i % 2 ? tw / 2 : 0;
    for (let j = 0; j <= n; j++) {
      const u0 = L + j * tw - off, u1 = u0 + tw, a = at0(u0), b = at0(u1), c = at1(u1), d = at1(u0), q = [r(), r(), r(), r()], cx = (a + b + c + d) / 4, cy = lo - h / 2;
      if (b - a < 0.03 && c - d < 0.03) continue;
      const [gone, burn] = fate(cx, cy);
      if (gone || (H.length && q[3] < 0.006)) continue;
      const nn = noise(cx * 0.5 + seed, cy * 0.5, 1) - 0.5, slip = (q[2] - 0.5) * 0.03;
      add(mix(shade(st.tones[Math.floor(q[0] * st.tones.length)], q8(k0 + nn * 0.3 + (q[1] - 0.5) * 0.13)), "#16100f", burn), `M${f(a)} ${f(lo)}L${f(b)} ${f(lo)}L${f(c)} ${f(hi)}L${f(d)} ${f(hi)}Z`);
      ink += st.round > 0.3 ? `M${f(a)} ${f(lo - 0.02)}Q${f((a + b) / 2)} ${f(lo + 0.07 + slip)} ${f(b)} ${f(lo - 0.02)}` : `M${f(a)} ${f(lo + slip * 0.6)}L${f(b)} ${f(lo + slip * 0.6)}`;
      if (u1 < R - 0.02) joints += `M${f(b)} ${f(lo)}L${f(c)} ${f(hi)}`;
      if (q[1] > 0.45 && b - a > 0.1 && !burn) shine += `M${f(a + 0.045)} ${f(lo - 0.05)}V${f(hi + h * 0.3)}`;
    }
    if (i) sh += `M${f(S0[0])} ${f(lo + 0.05)}H${f(S0[1])}`;
  }
  const body = [...groups].map(([c, d]) => (thatch ? line(d, c, 0.05) : `<path d="${d}" fill="${c}"/>`)).join("");
  const under = `<path d="${path(F)}" fill="${H.length ? "none" : mix(shade(st.tones[2], k0), INK, thatch ? 0.25 : 0.4)}"/>`;
  return `<g transform="rotate(${f((Math.atan2(-g[0], g[1]) * 180) / Math.PI)})">` + under + body + (thatch ? line(sh, "#3a2812", 0.05, 0.5) : line(sh, "#0d0a18", 0.07, 0.2) + line(shine, "#ffeccb", 0.024, 0.14 + Math.max(0, k0) * 0.7) + line(joints, INK, 0.016, 0.7) + line(ink, INK, 0.024, 0.95)) + "</g>";
}

const roofCache = new Map();
/**
 * Toit d'un bâtiment de n'importe quelle forme (convexe de préférence), posé sur le contour de ses murs.
 * @param {number[][]} walls  contour, en cases
 * @param {{style?:string, hurt?:0|1|2|3, seed?:number, eave?:number, smoke?:boolean}} o  hurt : 1 troué, 2 en feu, 3 effondré et envahi ; smoke : cheminée allumée
 * @returns {{shadow:string, svg:string, box:number[], fires:{x,y,r}[], smokes:{x,y,r}[]}}  positions sur la carte
 */
export function roofOver(walls, { style = "tile", hurt = 0, seed = 1, eave = 0.24, smoke = false } = {}) {
  const key = JSON.stringify([walls, style, hurt, seed, eave, smoke]);
  if (roofCache.has(key)) return roofCache.get(key);
  let pts = walls.filter((p, k) => { const q = walls[(k + 1) % walls.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.02; });
  if (pts.reduce((s, [x, y], k) => { const q = pts[(k + 1) % pts.length]; return s + x * q[1] - q[0] * y; }, 0) < 0) pts = pts.reverse();
  const T = pts.length > 2 && roofFrame(pts), none = { shadow: "", svg: "", box: [0, 0, 0, 0], fires: [], smokes: [] };
  if (!T) return none;
  const old = hurt === 3, base = style === "thatch" ? THATCH : STYLES[style] ?? STYLES.tile, st = old ? { ...base, tones: base.tones.map((c) => mix(c, "#6d6c58", 0.35)), ridge: mix(base.ridge, "#6d6c58", 0.35) } : base, r = rng(seed), ink = (p) => [(p[0] - T.x) * T.c + (p[1] - T.y) * T.s, -(p[0] - T.x) * T.s + (p[1] - T.y) * T.c], out0 = ([u, v]) => [T.x + u * T.c - v * T.s, T.y + u * T.s + v * T.c];
  const P = outset(pts.map(ink), eave), hd = T.d / 2 + eave, hw = T.w / 2 + eave, h = style === "thatch" ? 2 : 2.3, thatch = style === "thatch";
  const square = pts.length === 4 && P.every(([u, v]) => Math.abs(Math.abs(u) - hw) < 0.08 && Math.abs(Math.abs(v) - hd) < 0.08);
  const hip = square && T.w > T.d * 1.15 && r() < (thatch ? 0.75 : 0.35) ? hd * 0.85 : 0;
  // Trous : un ou deux, au milieu d'un pan.
  const holes = [];
  // Ruine : de grands trous froids, jusqu'à voir la pièce dessous.
  if (old) for (let k = 0, n = T.w > 4.5 ? 2 : 1; k < n; k++) holes.push({ x: (n > 1 ? (k ? 0.24 : -0.24) : (r() - 0.5) * 0.2) * T.w, y: (r() < 0.5 ? -1 : 1) * hd * (0.12 + r() * 0.35), r: Math.min(hd * 0.72, (T.w / n) * 0.38) * (0.7 + r() * 0.3), old: true });
  else if (hurt) for (let k = 0, n = hurt > 1 && T.w > 4.5 ? 2 : 1; k < n; k++) { const q = Math.min(1.35, hd * (0.42 + r() * 0.16)); holes.push({ x: (n > 1 ? (k ? 0.24 : -0.24) : (r() - 0.5) * 0.4) * T.w, y: (r() < 0.5 ? -1 : 1) * hd * (0.3 + r() * 0.15), r: q * (k ? 0.75 : 1), hot: hurt > 1 }); }
  const faces = hip
    ? [[[-hw, hd], [-hw + hip, 0], [hw - hip, 0], [hw, hd]], [[hw, -hd], [hw - hip, 0], [-hw + hip, 0], [-hw, -hd]], [[hw, hd], [hw - hip, 0], [hw, -hd]], [[-hw, -hd], [-hw + hip, 0], [-hw, hd]]].map((p, k) => [p, [[0, 1], [0, -1], [1, 0], [-1, 0]][k]])
    : [1, -1].map((s) => [clipHalf(P, (p) => s * p[1]), [0, s]]);
  const id = `rf${(seed >>> 0).toString(36)}${hurt}`, bent = pts.some((p, k) => { const n = pts.length, a = pts[(k + n - 1) % n], b = pts[(k + 1) % n]; return (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]) < -0.02; });
  // Fond du toit, percé : les trous laissent voir la maison.
  const sunken = old ? `<path data-z="${h}" data-m="wood" fill-rule="evenodd" d="${path(P)}${holes.map((o) => smooth(blob(o.x, o.y, o.r * 1.12, rng(seed + 5), 0.12, 11))).join("")}" fill="#1a1110"/>` : "";
  const edge = path(P), svg = turned(0, () => {
    let out = "", body = old ? sunken : `<path data-z="${h}" data-m="wood" d="${edge}" fill="${hurt ? "#1a1110" : shade(st.tones[2], -0.4)}"/>`;
    for (const o of holes) body += old ? rafters(o, r) : innards(o, r, o.hot);
    faces.forEach(([p, g], k) => { if (p.length > 2) body += pan(p, g, st, style, seed + k * 9, T.a + (Math.atan2(g[1], g[0]) * 180) / Math.PI, holes); });
    out += bent || old ? `<clipPath id="${id}"><path d="${edge}"/></clipPath><g clip-path="url(#${id})">${body}</g>` : body;
    // Contour, planches de rive sur les pignons.
    out += line(edge, INK, 0.08);
    const dark = old ? 0.35 : 1, near = (x, y) => Math.max(0, ...holes.map((o) => 1.7 - Math.hypot(x - o.x, y - o.y) / o.r));
    if (!hip) P.forEach((p, k) => {
      const q = P[(k + 1) % P.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), a = Math.atan2(q[1] - p[1], q[0] - p[0]);
      if (Math.abs(Math.sin(a)) < 0.6 || L < 0.5) return;
      out += at((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (a * 180) / Math.PI, plank(-L / 2, L / 2, thatch ? 0 : -0.02, 0.15, r, { tone: thatch ? "#7d6238" : "#76583c", z: h, nails: !thatch }));
    });
    // Faîte et arêtes.
    const at0 = P.flatMap((p, k) => { const q = P[(k + 1) % P.length]; return p[1] * q[1] < 0 ? [p[0] + ((q[0] - p[0]) * p[1]) / (p[1] - q[1])] : p[1] === 0 ? [p[0]] : []; });
    const ends = hip ? [-hw + hip, hw - hip] : [Math.min(...at0), Math.max(...at0)];
    const ridge = (p, q) => {
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(L / (thatch ? 0.5 : 0.4))), ang = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI;
      for (let k = 0; k < n; k++) {
        const s = (k + 0.5) / n, x = p[0] + (q[0] - p[0]) * s, y = p[1] + (q[1] - p[1]) * s, b = near(x, y), l = L / n;
        if (b > 0.75 || (hurt && r() < 0.05)) continue;
        const tone = mix(shade(st.ridge, 0.08 + (r() - 0.5) * 0.2), "#17100f", b * dark);
        // Chaume : boudin de paille tressée, lié en croix.
        out += at(x, y, ang, thatch
          ? shape(path(hand(box(-l / 2 - 0.02, -0.22, l + 0.04, 0.44), r, 0.02)), tone, 0.03) + line(`M${f(-l / 2)} -0.2L${f(l / 2)} 0.2M${f(-l / 2)} 0.2L${f(l / 2)} -0.2`, "#4a3516", 0.03, 0.8) + line(`M${f(-l / 2)} -0.13H${f(l / 2)}`, "#fff0c8", 0.03, 0.3)
          : shape(path(hand(box(-l / 2 - 0.03, -0.12, l + 0.05, 0.24), r, 0.013)), tone, 0.026) + line(`M${f(-l / 2 + 0.04)} -0.055h${f(l - 0.08)}`, "#ffefd0", 0.032, 0.3));
      }
    };
    if (hip && !thatch) for (const s of [-1, 1]) for (const v of [-1, 1]) ridge([s * hw, v * hd], [s * (hw - hip), 0]);
    if (ends[1] - ends[0] > 0.3) ridge([ends[0], 0], [ends[1], 0]);
    if (old) {
      // La mousse gagne par les égouts et le nord, le lierre grimpe par les bords.
      const spots = [], n = P.length;
      for (let k = 0; k < T.w * T.d * 0.9; k++) { const u = (r() * 2 - 1) * hw * 0.94, v = (r() * 2 - 1) * hd * 0.94, q = Math.abs(v) / hd + (v < 0 ? 0.25 : 0); if (near(u, v) > 0.6 || r() > 0.25 + q * 0.6) continue; spots.push([u, v, 0.12 + r() * 0.3]); }
      out += `<g clip-path="url(#${id})">${patches(spots, r)}</g>`;
      P.forEach((p, k) => { if (r() < 0.75) { const q = P[(k + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, a = r() * 0.4, b = 0.6 + r() * 0.4, g = (t) => [p[0] + (q[0] - p[0]) * t - ((p[1] - q[1]) / L) * -0.18, p[1] + (q[1] - p[1]) * t - ((q[0] - p[0]) / L) * -0.18]; out += ivy([g(a), g((a + b) / 2), g(b)], (seed + k * 31) % 99991, { much: 0.62, half: 0.24 }); } });
    }
    // Mousse au nord et près de l'égout, sur le bois et le chaume surtout.
    if (hurt < 2 && style !== "slate") { let m = ""; for (let k = 0; k < T.w * (style === "tile" ? 1.2 : 3); k++) { const s = r() < 0.7 ? -1 : 1, u = (r() - 0.5) * T.w * 0.92, v = s * hd * (0.45 + r() * 0.42); if (near(u, v) || (hip && Math.abs(u) > hw - hip)) continue; m += path(blob(u, v, 0.05 + r() * r() * 0.17, r, 0.4, 8, 0.7)); } if (!bent && square) out += `<path d="${m}" fill="#5f6b35" fill-opacity="0.5"/>`; }
    return out;
  });
  // Cheminée près du faîte, loin des trous.
  let top = "";
  const smokes = [];
  if (T.w > 3.2 && T.d > 2.6 && hurt !== 2) {
    const u = (r() < 0.5 ? -1 : 1) * T.w * 0.27, v = -hd * 0.34, ok = !holes.some((o) => Math.hypot(o.x - u, o.y - v) < o.r + 0.5);
    if (ok) { top = turned(T.a, () => chimney(u, v, r, 0.3)); if (smoke) { const [x, y] = out0([u, v]); smokes.push({ x, y, r: 0.24 }); } }
  }
  const box4 = pts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]), m = eave + 0.35;
  const res = { shadow: at(T.x, T.y, T.a, cast(edge, h, T.a, 0.42)), svg: at(T.x, T.y, T.a, svg + top), box: [box4[0] - m, box4[1] - m, box4[2] + m, box4[3] + m], fires: holes.filter((o) => o.hot).map((o) => { const [x, y] = out0([o.x, o.y]); return { x, y, r: o.r }; }), smokes };
  if (roofCache.size > 1500) roofCache.clear();
  roofCache.set(key, res);
  return res;
}
