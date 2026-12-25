/**
 * Charte du dessin : une encre, une lumière (nord-ouest), des formes tracées à la main.
 * Tout ce qui est dans finish/ et harbor-props.js passe par ces briques.
 */
import { mulberry32 } from "../catalog.js";
import { CAST } from "../depth.js";

export const INK = "#1f130d";
/** Direction des ombres portées : décalage par case de hauteur. */
export const SUN = [0.62, 0.78];
export const f = (n) => Math.round(n * 1000) / 1000;
export const rng = (seed) => mulberry32((seed >>> 0) * 2654435761 + 17);
export const pick = (list, r) => list[Math.floor(r() * list.length)];

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
export const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return hex(A.map((v, i) => v + (B[i] - v) * t)); };
/** k > 0 : vers la lumière chaude ; k < 0 : vers l'ombre froide. */
export const shade = (c, k) => (k >= 0 ? mix(c, "#fff0d0", k) : mix(c, "#150f1c", -k));

/** Bruit doux, entre 0 et 1. */
export function noise(x, y, s = 0) {
  const h = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b;
}

export const path = (pts, close = true) => pts.map(([x, y], k) => `${k ? "L" : "M"}${f(x)} ${f(y)}`).join("") + (close ? "Z" : "");
/** Contour lissé qui passe entre les points. */
export function smooth(pts, close = true) {
  const n = pts.length, m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  if (!close) {
    let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
    for (let k = 1; k < n - 1; k++) { const q = m(pts[k], pts[k + 1]); d += `Q${f(pts[k][0])} ${f(pts[k][1])} ${f(q[0])} ${f(q[1])}`; }
    return d + `L${f(pts[n - 1][0])} ${f(pts[n - 1][1])}`;
  }
  const s = m(pts[n - 1], pts[0]);
  let d = `M${f(s[0])} ${f(s[1])}`;
  pts.forEach((p, k) => { const q = m(p, pts[(k + 1) % n]); d += `Q${f(p[0])} ${f(p[1])} ${f(q[0])} ${f(q[1])}`; });
  return d + "Z";
}
export const blob = (x, y, q, r, rough = 0.2, n = 14, sy = 1) => Array.from({ length: n }, (_, k) => {
  const a = (k / n) * 6.2832, d = q * (1 - rough + r() * rough * 2);
  return [x + Math.cos(a) * d, y + Math.sin(a) * d * sy];
});
/** Ligne droite tremblée. */
export function wobble(a, b, r, amt = 0.015, step = 0.35) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / step)), nx = -(b[1] - a[1]) / (L || 1), ny = (b[0] - a[0]) / (L || 1);
  return Array.from({ length: n + 1 }, (_, k) => { const t = k / n, w = k && k < n ? (r() - 0.5) * 2 * amt : 0; return [a[0] + (b[0] - a[0]) * t + nx * w, a[1] + (b[1] - a[1]) * t + ny * w]; });
}
/** Polygone aux côtés tremblés. */
export const hand = (pts, r, amt = 0.015, step = 0.35) => pts.flatMap((p, k) => wobble(p, pts[(k + 1) % pts.length], r, amt, step).slice(0, -1));

export const shape = (d, fill, sw = 0.035, extra = "") => `<path d="${d}" fill="${fill}"${sw ? ` stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"` : ""}${extra}/>`;
export const line = (d, color = INK, w = 0.03, o = 1) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${o < 1 ? ` stroke-opacity="${f(o)}"` : ""}/>`;
export const disc = (x, y, q, fill, sw = 0, extra = "") => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(q)}" fill="${fill}"${sw ? ` stroke="${INK}" stroke-width="${sw}"` : ""}${extra}/>`;
export const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
export const at = (x, y, a, svg, k = 1) => `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(a)})${k !== 1 ? ` scale(${f(k)})` : ""}">${svg}</g>`;

/** Tracé absolu (M, L, H, V, Q, Z) → points ; null pour un tracé plus riche. */
function outline(d) {
  if (/[^MLHVQZ\d\s.,-]/.test(d) || d.lastIndexOf("M") > 0) return null;
  const pts = [];
  let x = 0, y = 0;
  for (const [, c, args] of d.matchAll(/([MLHVQ])([^MLHVQZ]*)/g)) {
    const n = args.match(/-?[\d.]+/g).map(Number);
    if (c === "H") for (const v of n) pts.push([x = v, y]);
    else if (c === "V") for (const v of n) pts.push([x, y = v]);
    else if (c === "Q") for (let k = 0; k + 3 < n.length; k += 4) { const [a, b, u, v] = n.slice(k, k + 4); for (const t of [0.34, 0.67, 1]) pts.push([(1 - t) ** 2 * x + 2 * t * (1 - t) * a + t * t * u, (1 - t) ** 2 * y + 2 * t * (1 - t) * b + t * t * v]); x = u; y = v; }
    else for (let k = 0; k + 1 < n.length; k += 2) pts.push([x = n[k], y = n[k + 1]]);
  }
  return pts;
}
const positive = (p) => (p.reduce((s, a, k) => { const b = p[(k + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) < 0 ? [...p].reverse() : p);

/** Rotation de l'objet en cours de dessin : ses ombres restent du même côté, quelle que soit sa pose. */
let turn = 0;
export const turned = (a, draw) => { const old = turn; turn = a || 0; try { return draw(); } finally { turn = old; } };

/** Ombre portée d'un volume de hauteur h : la silhouette balayée dans la direction du soleil. rot : rotation du repère (degrés). */
export function cast(d, h, rot = 0, o = 0.4, step = 0.12) {
  const a = (-(rot + turn) * Math.PI) / 180, sx = SUN[0] * Math.cos(a) - SUN[1] * Math.sin(a), sy = SUN[0] * Math.sin(a) + SUN[1] * Math.cos(a), n = Math.max(2, Math.ceil(h / step)), pts = outline(d);
  // Balayage exact : la silhouette d'arrivée et un quadrilatère par côté.
  if (pts && pts.length > 2) {
    const to = ([x, y]) => [x + sx * h, y + sy * h];
    return `<path d="${path(positive(pts.map(to)))}${pts.map((p, k) => { const q = pts[(k + 1) % pts.length]; return path(positive([p, q, to(q), to(p)])); }).join("")}" ${CAST} fill="#0d0a18" fill-opacity="${o}"/>`;
  }
  let out = "";
  for (let k = 1; k <= n; k++) out += `<path d="${d}" ${CAST} fill="#0d0a18" transform="translate(${f((sx * h * k) / n)} ${f((sy * h * k) / n)})"/>`;
  return `<g opacity="${o}">${out}</g>`;
}

const WOOD = ["#8d6a47", "#97734e", "#82603f", "#a07b54", "#7a5a3b"];
export const woodTone = (r) => pick(WOOD, r);
/** Bout de planche arraché, de bas en haut ou de haut en bas (dir : sens des échardes le long de x). */
function jag(x, y0, y1, dir, r) {
  const n = 5, out = [];
  for (let k = 0; k <= n; k++) out.push([x + dir * (k % 2 ? 0.05 + r() * 0.2 : -r() * 0.1), y0 + ((y1 - y0) * k) / n]);
  return out;
}
/** Planche le long de x, avec fil, nœuds, clous et lumière. ends : [gauche cassée, droite cassée] ; burn : 0 à 1. */
export function plank(x0, x1, y0, y1, r, { tone = woodTone(r), ends = [0, 0], burn = 0, nails = true, z = 0.06 } = {}) {
  const L = x1 - x0, h = y1 - y0;
  if (L < 0.06) return "";
  const c = mix(shade(tone, (r() - 0.5) * 0.16), "#17110f", burn);
  const pts = [...(ends[0] ? jag(x0, y1, y0, -1, r) : [[x0, y1], [x0, y0]]), ...wobble([x0, y0], [x1, y0], r, 0.008, 0.6).slice(1, -1), ...(ends[1] ? jag(x1, y0, y1, 1, r) : [[x1, y0], [x1, y1]]), ...wobble([x1, y1], [x0, y1], r, 0.008, 0.6).slice(1, -1)];
  let g = "", out = shape(path(pts), c, 0.026, ` data-z="${z}" data-m="wood"`);
  for (let k = 0; k < 2 + h * 6; k++) { const y = y0 + h * (0.18 + r() * 0.64), a = x0 + r() * L * 0.6, b = Math.min(x1 - 0.03, a + 0.15 + r() * L * 0.5); g += `M${f(a)} ${f(y)}Q${f((a + b) / 2)} ${f(y + (r() - 0.5) * 0.04)} ${f(b)} ${f(y)}`; }
  out += line(g, shade(c, -0.5), 0.012, 0.55);
  if (r() < 0.16 && L > 0.6) { const x = x0 + L * (0.2 + r() * 0.6), y = y0 + h * 0.5; out += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="0.05" ry="0.028" fill="${shade(c, -0.45)}"/>` + line(`M${f(x - 0.12)} ${f(y)}q0.12 -0.07 0.24 0q-0.12 0.07 -0.24 0`, shade(c, -0.45), 0.01, 0.7); }
  out += line(`M${f(x0 + 0.03)} ${f(y0 + 0.026)}H${f(x1 - 0.03)}`, "#ffe9c0", 0.018, 0.3 * (1 - burn)) + line(`M${f(x0 + 0.03)} ${f(y1 - 0.024)}H${f(x1 - 0.03)}`, "#150c10", 0.022, 0.3);
  if (nails) for (const [x, e] of [[x0 + 0.09, ends[0]], [x1 - 0.09, ends[1]]]) if (!e) out += disc(x, y0 + h * 0.3, 0.014, INK) + disc(x, y0 + h * 0.7, 0.014, INK);
  return out;
}

/** Fissure qui se ramifie. */
export function crack(x, y, a, L, r, w = 0.05, depth = 2) {
  let out = "", d = `M${f(x)} ${f(y)}`, n = Math.max(3, Math.round(L / 0.2));
  const left = [], right = [];
  for (let k = 0; k <= n; k++) {
    const q = (w / 2) * (1 - k / n), nx = -Math.sin(a), ny = Math.cos(a);
    left.push([x + nx * q, y + ny * q]); right.unshift([x - nx * q, y - ny * q]);
    if (depth && k > 0 && k < n && r() < 0.16) out += crack(x, y, a + (r() < 0.5 ? -1 : 1) * (0.6 + r() * 0.6), L * (1 - k / n) * (0.35 + r() * 0.35), r, w * 0.6, depth - 1);
    a += (k % 2 ? 1 : -1) * r() * 0.75; x += (Math.cos(a) * L) / n; y += (Math.sin(a) * L) / n;
  }
  return `<path data-z="+-0.03" d="${path([...left, ...right])}" fill="${INK}" stroke="${INK}" stroke-width="0.012" stroke-linejoin="round"/>` + out;
}

/** Éclats de pierre posés au sol. */
export function rubble(x, y, q, n, r, tones) {
  let sh = "", out = "";
  for (let k = 0; k < n; k++) {
    const a = r() * 6.28, d = q * Math.sqrt(r()), s = 0.04 + r() * r() * 0.17, cx = x + Math.cos(a) * d, cy = y + Math.sin(a) * d, m = 5 + Math.floor(r() * 3), c = pick(tones, r);
    const p = Array.from({ length: m }, (_, i) => { const t = (i / m) * 6.28 + r() * 0.5, e = s * (0.7 + r() * 0.5); return [cx + Math.cos(t) * e, cy + Math.sin(t) * e * 0.85]; });
    sh += path(p.map(([u, v]) => [u + s * 0.4, v + s * 0.5]));
    out += shape(path(p), c, 0.022, ` data-z="+${f(s)}" data-m="stone"`) + shape(path(p.map(([u, v]) => [cx + (u - cx) * 0.55 - s * 0.2, cy + (v - cy) * 0.55 - s * 0.22])), shade(c, 0.3), 0);
  }
  return `<path d="${sh}" ${CAST} fill="#0d0a18" fill-opacity="0.45"/>` + out;
}
