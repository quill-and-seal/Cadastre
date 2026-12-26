/** Ouvrages dessinés sur un mur (wall.style) : muraille à créneaux, tour, palissade, puits, fontaine. */
import { INK, f, rng, pick, shade, noise, path, smooth, hand, blob, box, shape, line, disc, crack, rubble, plank, cast, at } from "./ink.js";
import { along, paving } from "./floor.js";
import { tower } from "./roof.js";

const STONE = ["#b7a484", "#a89576", "#c1ae8d", "#9f8d70"];
const hub = (pts) => { const n = pts.length, x = pts.reduce((s, p) => s + p[0], 0) / n, y = pts.reduce((s, p) => s + p[1], 0) / n; return [x, y, pts.reduce((s, p) => s + Math.hypot(p[0] - x, p[1] - y), 0) / n]; };

/** Muraille vue de dessus : chemin de ronde pavé, parapet bas dedans, merlons dehors (out : côté gauche 1, droit -1). */
export const RAMPART = 1.7;
function rampart(pts, seed, out, hurt) {
  const { P, L } = along(pts), r = rng(seed), w = RAMPART / 2, N = Math.max(2, Math.ceil(L * 1.5)), side = (d) => Array.from({ length: N + 1 }, (_, k) => P((L * k) / N, d));
  const band = path([...side(-w), ...side(w).reverse()]), breaks = [];
  if (hurt) for (let s = 4 + r() * 12; s < L - 3; s += 16 + r() * 22) breaks.push(s);
  const lost = (s) => breaks.some((b) => Math.abs(b - s) < 1.1);
  let svg = cast(band, 2.4, 0, 0.42) + `<path data-z="2.2" data-m="stone" d="${band}" fill="#5d5147" stroke="${INK}" stroke-width="0.07" stroke-linejoin="round"/>`
    + paving({ guide: pts, from: -w + 0.3, to: w - 0.3, course: 0.36, len: [0.4, 0.8], tones: ["#a69577", "#9b8a6d", "#b0a083"], seed }, [-1e4, -1e4, 1e4, 1e4]).replaceAll('data-z="0"', 'data-z="2.2"').replaceAll('data-z="-0.03"', 'data-z="2.17"');
  let shadow = "", stones = "";
  for (const [d0, d1, l, tall] of [[-w, -w + 0.3, 0.62, out < 0], [w - 0.3, w, 0.62, out > 0]]) {
    const n = Math.max(1, Math.round(L / l)), st = L / n;
    for (let k = 0; k < n; k++) {
      const s0 = k * st, s1 = s0 + st, m = (s0 + s1) / 2;
      if (lost(m)) continue;
      const merlon = tall && k % 4 < 2, e = merlon ? 0.05 : 0, a = merlon ? (d0 < 0 ? d0 - 0.07 : d0) : d0, b = merlon ? (d0 < 0 ? d1 : d1 + 0.07) : d1;
      const p = hand([P(s0 + 0.012 - e * 0.2, a), P(s1 - 0.012 + e * 0.2, a), P(s1 - 0.012, b), P(s0 + 0.012, b)], r, 0.012, 0.3), c = P(m, (a + b) / 2);
      if (merlon) shadow += cast(path(p), 0.42, 0, 0.42);
      stones += shape(path(p), shade(pick(STONE, r), (noise(c[0] * 0.5, c[1] * 0.5, 9) - 0.5) * 0.35 + (merlon ? 0.12 : -0.08)), merlon ? 0.04 : 0.028, ` data-z="${merlon ? 2.95 : tall ? 2.5 : 2.4}" data-m="stone"`)
        + line(path(p.map(([x, y]) => [c[0] + (x - c[0]) * 0.86, c[1] + (y - c[1]) * 0.8])), "#fff3d6", 0.02, merlon ? 0.4 : 0.2);
      if (r() < 0.08) stones += crack(p[0][0], p[0][1], r() * 6.28, 0.4, r, 0.03, 1);
    }
  }
  svg += shadow + stones;
  for (const s of breaks) { const [x, y] = P(s, out * w * 0.6), [u, v] = P(s, out * w * 1.5); svg += `<path d="${smooth(blob(x, y, 0.75, r, 0.3, 11))}" fill="#3a2c22" stroke="${INK}" stroke-width="0.04"/>` + rubble(x, y, 0.8, 22, r, STONE) + rubble(u, v, 1.1, 26, r, STONE); }
  return svg;
}

/** Palissade : rondins taillés en pointe, serrés, tenus par une lisse. */
function palisade(pts, seed, out, hurt) {
  const { P, L } = along(pts), r = rng(seed), rail = path(Array.from({ length: Math.ceil(L * 2) + 1 }, (_, k) => P(Math.min(L, k / 2), -out * 0.24)), false), n = Math.max(1, Math.round(L / 0.3));
  let logs = "", tips = "", rings = "", sh = "";
  for (let k = 0; k < n; k++) {
    if (hurt && noise(k * 0.13, 1, seed) > 0.74) continue;
    const [x, y] = P(((k + 0.5) * L) / n, (r() - 0.5) * 0.07), q = 0.155 + r() * 0.035, b = blob(x, y, q, r, 0.09, 8), t = blob(x - 0.02, y - 0.02, q * 0.62, r, 0.1, 7);
    logs += smooth(b); tips += smooth(t); rings += `M${f(x - q * 0.5)} ${f(y)}L${f(x + q * 0.45)} ${f(y - 0.02)}M${f(x)} ${f(y - q * 0.5)}L${f(x + 0.01)} ${f(y + q * 0.5)}`; sh += smooth(blob(x + 0.5, y + 0.62, q * 1.1, r, 0.05, 7));
  }
  const line0 = path(Array.from({ length: Math.ceil(L * 2) + 1 }, (_, k) => P(Math.min(L, k / 2), 0)), false);
  return `<path data-cast="1" d="${line0}" transform="translate(0.42 0.52)" fill="none" stroke="#0d0a18" stroke-opacity="0.38" stroke-width="0.95"/>` + line(rail, INK, 0.2) + line(rail, "#76583c", 0.13)
    + `<path data-z="2" data-m="wood" d="${logs}" fill="#6b4e33" stroke="${INK}" stroke-width="0.036"/><path d="${tips}" fill="#a98258"/>` + line(rings, "#4a321f", 0.016, 0.8);
}

/** Puits : margelle de pierres, eau noire, treuil et seau. */
function well(pts, seed, out, hurt) {
  const [x, y, q] = hub(pts), r = rng(seed), R = q + 0.12, n = Math.round(R * 14);
  let svg = cast(smooth(blob(0, 0, R, r, 0.01, 20)), 0.5, 0, 0.42) + disc(0, 0, R, "#5d5147", 0.05, ` data-z="0.55" data-m="stone"`) + disc(0, 0, R * 0.66, "#0c1216", 0.05, ` data-z="-1.2" data-m="stone"`) + `<path d="M${f(-R * 0.45)} ${f(R * 0.12)}Q0 ${f(R * 0.5)} ${f(R * 0.45)} ${f(R * 0.1)}Q0 ${f(R * 0.28)} ${f(-R * 0.45)} ${f(R * 0.12)}Z" fill="#5d8790" fill-opacity="0.6"/>`;
  for (let k = 0; k < n; k++) { const a = (k / n) * 6.283, b = ((k + 1) / n) * 6.283 - 0.03, p = [[a, R * 0.68], [b, R * 0.68], [b, R], [(a + b) / 2, R * 1.03], [a, R]].map(([t, e]) => [Math.cos(t) * e, Math.sin(t) * e]); svg += shape(path(p), shade(pick(STONE, r), (r() - 0.5) * 0.25), 0.026, ` data-z="0.6" data-m="stone"`); }
  // Portique : deux poteaux, le treuil, sa corde et le seau posé sur la margelle.
  const a = Math.floor(r() * 6) * 30, beam = (e) => at(0, 0, 0, cast(path(box(-R * 1.2, -0.07, R * 2.4, 0.14)), 1.2, a, 0.36) + plank(-R * 1.22, e ? R * 0.2 : R * 1.22, -0.085, 0.085, r, { tone: "#7a5a3b", ends: [0, e], z: 1.6 }));
  svg += at(0, 0, a, beam(hurt ? 1 : 0) + disc(-R * 1.15, 0, 0.12, "#94714b", 0.035, ` data-z="1.7" data-m="wood"`) + (hurt ? "" : disc(R * 1.15, 0, 0.12, "#94714b", 0.035, ` data-z="1.7" data-m="wood"`)) + line("M-0.16 -0.09V0.09M-0.09 -0.09V0.09M-0.02 -0.09V0.09M0.05 -0.09V0.09M0.12 -0.09V0.09", "#c9b184", 0.045) + line("M0.05 0.1Q0.2 0.3 0.1 0.45", "#c9b184", 0.03))
    + at(R * 0.8, R * 0.62, 0, disc(0.05, 0.07, 0.17, "#0d0a18", 0, ` fill-opacity="0.4"`) + disc(0, 0, 0.17, "#76583c", 0.035, ` data-z="0.8" data-m="wood"`) + disc(0, 0, 0.115, "#35545c", 0.02) + line("M-0.17 0Q0 -0.2 0.17 0", "#4a484f", 0.025));
  return at(x, y, 0, svg);
}

/** Fontaine : bassin, vasque centrale, eau qui déborde. */
function fountain(pts, seed, out, hurt) {
  const [x, y, q] = hub(pts), r = rng(seed), R = q + 0.15, n = Math.round(R * 9);
  let svg = cast(smooth(blob(0, 0, R, r, 0.005, 24)), 0.5, 0, 0.42) + disc(0, 0, R, "#5d5147", 0.055, ` data-z="0.5" data-m="stone"`) + disc(0, 0, R * 0.8, hurt ? "#4d3b2c" : "#2f6470", 0.05, ` data-z="0.25" data-m="stone"`);
  if (!hurt) { svg += disc(0, 0, R * 0.62, "#3f8290") + disc(-R * 0.05, -R * 0.05, R * 0.44, "#57a0aa"); let w = ""; for (let k = 0; k < 26; k++) { const a = r() * 6.28, d = R * (0.4 + r() * 0.36), l = 0.12 + r() * 0.25; w += `M${f(Math.cos(a) * d)} ${f(Math.sin(a) * d)}A${f(d)} ${f(d)} 0 0 1 ${f(Math.cos(a + l) * d)} ${f(Math.sin(a + l) * d)}`; } svg += line(w, "#d9f2ef", 0.03, 0.65); }
  for (let k = 0; k < n; k++) { if (hurt && k > n * 0.1 && k < n * 0.28) continue; const a = (k / n) * 6.283, b = ((k + 1) / n) * 6.283 - 0.015, p = [[a, R * 0.81], [(a + b) / 2, R * 0.8], [b, R * 0.81], [b, R * 1.01], [(a + b) / 2, R * 1.03], [a, R * 1.01]].map(([t, e]) => [Math.cos(t) * e, Math.sin(t) * e]); svg += shape(path(p), shade(pick(STONE, r), (r() - 0.5) * 0.22 + 0.06), 0.032, ` data-z="0.62" data-m="stone"`); }
  svg += cast(smooth(blob(0, 0, R * 0.3, r, 0.01, 16)), 0.8, 0, 0.42) + disc(0, 0, R * 0.32, "#b7a484", 0.045, ` data-z="1.1" data-m="stone"`) + disc(0, 0, R * 0.24, hurt ? "#4d3b2c" : "#6fb4bb", 0.03) + disc(0, 0, R * 0.1, "#c8b694", 0.035, ` data-z="1.7" data-m="stone"`) + disc(-0.02, -0.02, R * 0.045, "#efe2c4");
  if (hurt) { const a = 1.2; svg += rubble(Math.cos(a) * R, Math.sin(a) * R, 0.7, 26, r, STONE); for (let k = 0; k < 4; k++) svg += crack(0, 0, r() * 6.28, R * 0.7, r, 0.05, 2); }
  return at(x, y, 0, svg);
}

/** Mur de maison en pans de bois : sablière en longues poutres, un poteau à chaque angle et au bord des portes. */
function timber(pts, seed, out, hurt) {
  const r = rng(seed), W = 0.15, d = path(pts, false), T = ["#76553a", "#6a4c33", "#815f41"];
  let svg = `<path data-cast="1" d="${d}" transform="translate(0.14 0.17)" fill="none" stroke="#0d0a18" stroke-opacity="0.45" stroke-width="0.34" stroke-linejoin="round"/>`, posts = "";
  for (let k = 0; k + 1 < pts.length; k++) {
    const [ax, ay] = pts[k], dx = pts[k + 1][0] - ax, dy = pts[k + 1][1] - ay, L = Math.hypot(dx, dy);
    if (L < 0.02) continue;
    const n = Math.max(1, Math.round(L / 2.4)), a = (Math.atan2(dy, dx) * 180) / Math.PI;
    let beam = "";
    for (let i = 0; i < n; i++) beam += plank((i * L) / n - 0.02, ((i + 1) * L) / n + 0.02, -W, W, r, { tone: pick(T, r), nails: true, z: 1.9, burn: hurt && hurt < 3 ? r() * 0.7 : 0 });
    svg += at(ax, ay, a, beam);
  }
  // Poteaux d'équerre avec leurs murs ; à un angle, entre les deux.
  const dir = (k) => (Math.atan2(pts[k + 1][1] - pts[k][1], pts[k + 1][0] - pts[k][0]) * 180) / Math.PI, last = pts.length - 1, loop = Math.hypot(pts[0][0] - pts[last][0], pts[0][1] - pts[last][1]) < 0.02;
  pts.forEach(([x, y], k) => {
    if (k && Math.hypot(x - pts[k - 1][0], y - pts[k - 1][1]) <= 0.6) return;
    if (loop && k === last) return;
    const a = k ? dir(k - 1) : loop ? dir(last - 1) : dir(0), d = (k < last ? dir(k) : a) - a, turn = a + (d - 90 * Math.round(d / 90)) / 2;
    // Reflet du côté de la lumière (nord-ouest), quel que soit l'angle du poteau.
    const lit = turn - 90 * Math.round(turn / 90);
    posts += at(x, y, lit, shape(path(hand(box(-0.2, -0.2, 0.4, 0.4), r, 0.012, 0.2)), "#94714b", 0.04, ` data-z="2" data-m="wood"`) + line("M-0.14 0.12V-0.14H0.12", "#ffe9c0", 0.022, 0.5) + disc(0, 0, 0.03, INK));
  });
  return svg + posts;
}

const round = (pts, seed, out, hurt) => { const [x, y, q] = hub(pts); return tower({ x, y, r: q + 0.15, hurt, seed }); };
export const WORKS = { timber, rampart, palisade, tower: round, well, fountain };
/** Murets bas : on ne les traverse pas, mais on voit par-dessus. */
export const LOW_WORKS = ["well", "fountain"];

/** Dehors d'un mur fermé : côté gauche (1) ou droit (-1) de son tracé. */
export const outerSide = (pts) => (pts.reduce((s, [x, y], k) => { const q = pts[(k + 1) % pts.length]; return s + x * q[1] - q[0] * y; }, 0) > 0 ? 1 : -1);
