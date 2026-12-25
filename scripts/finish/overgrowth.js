/** Abandon : mousse, herbes folles et lierre, brèches éboulées, couleurs passées. Pour l'état « ruine ». */
import { INK, rng, pick, mix, noise, path, smooth, blob, line, rubble, plank, at } from "./ink.js";
import { along } from "./floor.js";

/** Au centième de case : des milliers de feuilles, à garder légères. */
const f = (n) => Math.round(n * 100) / 100;
const GREEN = { moss: ["#5d6b33", "#6f7d3c", "#4d5b2c"], leaf: ["#3f6a2c", "#527f36", "#2f5426", "#6a9142"] };
const DRY = { moss: ["#94824a", "#a8945a", "#7f6f40"], leaf: ["#8c7c3e", "#a3924c", "#74683a", "#b7a55e"] };
const STONE = ["#8b8375", "#7c7467", "#99907f", "#857a6a", "#6f6a58"];

/** Feuilles regroupées par teinte : un seul tracé par couleur, l'encre dessous. */
function foliage(leaves, tones) {
  const by = new Map();
  for (const [x, y, a, s, c] of leaves) {
    const u = Math.cos(a) * s, v = Math.sin(a) * s, d = `M${f(x)} ${f(y)}q${f(u * 0.3 - v * 0.62)} ${f(v * 0.3 + u * 0.62)} ${f(u)} ${f(v)}q${f(-u * 0.7 + v * 0.62)} ${f(-v * 0.7 - u * 0.62)} ${f(-u)} ${f(-v)}Z`;
    by.set(c, (by.get(c) ?? "") + d);
  }
  const list = [...by].sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]));
  if (!list.length) return "";
  return `<path d="${list.map((o) => o[1]).join("")}" fill="${INK}" stroke="${INK}" stroke-width="0.045" stroke-linejoin="round"/>` + list.map(([c, d]) => `<path d="${d}" fill="${tones[c]}"/>`).join("");
}
/** Les feuilles sombres dessous, les claires dessus. */
const ORDER = [2, 0, 1, 3];
/** Touffe de lierre : des feuilles serrées, plus claires vers la lumière. */
function clump(x, y, q, r, n, out) {
  for (let k = 0; k < n; k++) { const a = r() * 6.28, d = q * Math.sqrt(r()), lit = -(Math.cos(a) + Math.sin(a)) * (d / q) + (r() - 0.5); out.push([x + Math.cos(a) * d, y + Math.sin(a) * d, r() * 6.28, 0.09 + r() * 0.09, lit > 0.75 ? 3 : lit > 0.1 ? 1 : lit > -0.6 ? 0 : 2]); }
}

/** Lierre qui court le long d'un tracé, par longues touffes ; much : part couverte (0 à 1). */
export function ivy(pts, seed, { much = 0.45, half = 0.2, dry = false } = {}) {
  const { P, L } = along(pts), r = rng(seed), tones = (dry ? DRY : GREEN).leaf, leaves = [];
  let stem = "";
  for (let s = 0.1; s < L; s += 0.2) {
    const q = noise(s * 0.42, seed % 97, 3) + (much - 0.5);
    if (q < 0.5) continue;
    const g = Math.min(1, (q - 0.5) * 4), [x, y] = P(s, (r() - 0.5) * half * 1.5);
    clump(x, y, half * (0.6 + g * 0.75), r, Math.round(3 + g * 5), leaves);
    if (r() < 0.12) { const [u, v] = P(s, (r() < 0.5 ? -1 : 1) * (half * 1.4 + r() * 0.5)); stem += smooth([[x, y], [(x + u) / 2 + (r() - 0.5) * 0.2, (y + v) / 2 + (r() - 0.5) * 0.2], [u, v]], false); clump(u, v, 0.13, r, 4, leaves); }
  }
  return (stem ? line(stem, "#3a2c1c", 0.035) : "") + foliage(leaves, tones);
}

/** Tache de mousse et d'herbes au sol, au bord rongé ; elle laisse voir les pavés ou les planches. */
export function moss({ x, y, r: R, seed = 1, dry = false, leaves: many = 1 }) {
  const r = rng(seed), tones = dry ? DRY : GREEN, soft = ["", "", ""], leaves = [];
  let blades = "", dark = "";
  for (let k = 0, n = Math.round(16 + R * R * 26); k < n; k++) {
    const a = r() * 6.28, d = R * Math.pow(r(), 0.62), e = 1 - d / R, u = x + Math.cos(a) * d, v = y + Math.sin(a) * d;
    if (noise(u * 1.3, v * 1.3, seed % 31) + e * 0.6 < 0.48) continue;
    soft[Math.floor(r() * 3)] += smooth(blob(u, v, 0.07 + r() * 0.2 * (0.5 + e), r, 0.4, 7, 0.85));
    if (r() < 0.6) for (let i = 0; i < 4; i++) { const t = -1.57 + (r() - 0.5) * 2, l = 0.1 + r() * 0.14, d2 = `M${f(u + (i - 1.5) * 0.03)} ${f(v)}l${f(Math.cos(t) * l)} ${f(Math.sin(t) * l)}`; if (i % 2) dark += d2; else blades += d2; }
    if (many && r() < 0.1 * many) clump(u, v, 0.13, r, 5, leaves);
  }
  return soft.map((d, k) => (d ? `<path d="${d}" fill="${tones.moss[k]}" fill-opacity="${k ? 0.62 : 0.8}"/>` : "")).join("") + line(dark, tones.leaf[2], 0.03) + line(blades, tones.leaf[3], 0.024) + foliage(leaves, tones.leaf);
}

/** Mousse d'un toit ou d'un meuble : taches épaisses, sans brins. */
export function patches(list, r, dry = false) {
  const tones = (dry ? DRY : GREEN).moss, d = ["", "", ""];
  for (const [x, y, q] of list) for (let k = 0; k < 5; k++) { const a = r() * 6.28, e = q * 0.75 * r(); d[k % 3] += smooth(blob(x + Math.cos(a) * e, y + Math.sin(a) * e, q * (0.35 + r() * 0.35), r, 0.4, 8, 0.8)); }
  return d.map((p, k) => (p ? `<path d="${p}" fill="${tones[k]}" fill-opacity="0.72"/>` : "")).join("");
}

/** Couleurs passées par des années dehors : chaque teinte tire vers un gris vert. */
export const fade = (svg, k = 0.3) => svg.replace(/(fill|stroke)="(#[0-9a-f]{6})"/gi, (m, a, c) => (c.toLowerCase() === INK ? m : `${a}="${mix(c, "#6d6c58", k)}"`));

/** Objet abandonné : décoloré, moussu, un peu de lierre dessus. */
export function abandoned(svg, { w, h }, seed) {
  const r = rng(seed + 71), n = Math.round(2 + w * h * 1.3), spot = () => { const a = r() * 6.28, d = Math.sqrt(r()) * 0.34; return [w * (0.5 + Math.cos(a) * d), h * (0.5 + Math.sin(a) * d)]; }, leaves = [];
  const q = Math.min(0.24, Math.min(w, h) * 0.2);
  if (r() < 0.55) for (let k = 0; k < 1 + Math.min(3, w * h * 0.4); k++) { const [x, y] = spot(); clump(x, y, q * 1.1, r, 9, leaves); }
  return fade(svg) + patches(Array.from({ length: n }, () => [...spot(), q * (0.4 + r() * 0.6)]), r) + foliage(leaves, GREEN.leaf);
}

/** Brèche d'un mur écroulé, entre a et b : éboulis, ou bois rompu pour un pan de bois ou une palissade. */
export function breach(a, b, { style = "", seed = 1 } = {}) {
  const r = rng(seed), L = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]), wood = style === "timber" || style === "palisade", big = style === "rampart" ? 2.6 : 1;
  let out = "";
  const P = (s, d) => [a[0] + Math.cos(ang) * s - Math.sin(ang) * d, a[1] + Math.sin(ang) * s + Math.cos(ang) * d];
  // Le tas est haut contre les murs restés debout, et s'étale au milieu.
  for (const [s, q, n] of [[0.1, 0.3, 11], [L - 0.1, 0.3, 11], [L * 0.35, 0.42, 9], [L * 0.7, 0.42, 9]]) { const [x, y] = P(s, (r() - 0.5) * 0.5 * big); out += rubble(x, y, q * (big > 1 ? 1.9 : 1), Math.round(n * (wood ? 0.5 : 1) * (big > 1 ? 2 : 1)), r, STONE); }
  if (wood) for (let k = 0; k < 3; k++) { const [x, y] = P(L * (0.15 + 0.35 * k), (r() - 0.5) * 0.6), l = 0.35 + r() * 0.45; out += at(x, y, (ang * 180) / Math.PI + (r() - 0.5) * 120, plank(-l, l, -0.08, 0.08, r, { tone: pick(["#6b5a45", "#5d4e3c", "#776650"], r), ends: [1, r() < 0.5 ? 1 : 0], z: "+0.15" })); }
  const [mx, my] = P(L / 2, 0);
  return out + patches([[mx, my, 0.2 * big], [...P(L * 0.12, 0.2), 0.16]], r);
}
