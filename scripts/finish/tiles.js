/** Motifs des sols construits, dessinés pièce par pièce et qui se raccordent : pavés, dalles, plancher. */
import { f, rng, pick, shade, noise, path, line, crack, plank } from "./ink.js";

const TAU = Math.PI * 2;
/** Bruit qui se raccorde sur `size` cases. */
const loop = (x, y, size, s) => { const a = (x / size) * TAU, b = (y / size) * TAU; return noise(4 + Math.cos(a) * 1.7 + Math.cos(b) * 1.1, 4 + Math.sin(a) * 1.7 + Math.sin(b) * 1.1, s); };

/**
 * Assises : rangées de pierres inégales dont les bords ondulent. Les pierres sont regroupées par
 * teinte (un tracé par teinte), leur lumière et leurs joints aussi.
 */
function courses({ size, rows, len, wave, gap, tones, round, seed, chips, tufts, z }) {
  const r = rng(seed), h = size / rows, groups = new Map();
  let light = "", dark = "", marks = "", moss = "";
  const edge = (k, x) => k * h + wave * (Math.sin((x / size) * TAU * 2 + (k % rows) * 1.9) + 0.6 * Math.sin((x / size) * TAU * 5 + (k % rows) * 4.1));
  for (let k = 0; k < rows; k++) {
    const cuts = [];
    let sum = 0; while (sum < size - len[0] * 0.5) { const l = len[0] + r() * (len[1] - len[0]); cuts.push(l); sum += l; }
    let x = r() * size;
    for (const l0 of cuts) {
      const l = (l0 * size) / sum, a = x + gap, b = x + l - gap, m = (a + b) / 2, j = () => (r() - 0.5) * gap * 1.6;
      x += l;
      let p = [[a, edge(k, a) + gap + j()], [m, edge(k, m) + gap + j()], [b, edge(k, b) + gap + j()], [b + j(), (edge(k, b) + edge(k + 1, b)) / 2], [b, edge(k + 1, b) - gap + j()], [m, edge(k + 1, m) - gap + j()], [a, edge(k + 1, a) - gap + j()], [a + j(), (edge(k, a) + edge(k + 1, a)) / 2]];
      const cx = m, cy = (p[1][1] + p[5][1]) / 2;
      if (round) p = p.map(([u, v], i) => (i % 2 ? [u, v] : [cx + (u - cx) * (1 - round * 0.5), cy + (v - cy) * (1 - round * 0.5)]));
      const c = shade(pick(tones, r), Math.round(((loop(cx, cy, size, seed) - 0.5) * 0.42 + (r() - 0.5) * 0.14) * 16) / 16);
      const q = r(), a1 = r() * TAU;
      // Une pierre à cheval sur un bord du motif est redessinée de l'autre côté.
      for (const ox of [0, -size, size]) for (const oy of [0, -size, size]) {
        const s = p.map(([u, v]) => [u + ox, v + oy]);
        if (s.every(([u]) => u < -0.03) || s.every(([u]) => u > size + 0.03) || s.every(([, v]) => v < -0.03) || s.every(([, v]) => v > size + 0.03)) continue;
        groups.set(c, (groups.get(c) ?? "") + path(s));
        const e = s.map(([u, v]) => [cx + ox + (u - cx - ox) * 0.9, cy + oy + (v - cy - oy) * 0.84]);
        light += path([e[7], e[0], e[1], e[2]], false); dark += path([e[3], e[4], e[5], e[6]], false);
        if (q < chips) marks += crack(s[1][0], s[1][1], Math.PI / 2 + (a1 - 3) * 0.2, h * 0.9, rng(seed + k * 97 + Math.round(cx * 31)), 0.022, 1);
        else if (q > 1 - tufts) { const t = rng(k * 131 + Math.round(cx * 57)); for (let i = 0; i < 16; i++) { const w = t() * TAU, d = 0.025 + t() * 0.07; moss += `M${f(s[0][0] + (t() - 0.5) * 0.12)} ${f(s[0][1])}l${f(Math.cos(w) * d)} ${f(Math.sin(w) * d)}`; } }
      }
    }
  }
  return [...groups].map(([c, d]) => `<path data-z="${z}" d="${d}" fill="${c}"/>`).join("") + line(dark, "#2a1a14", 0.032, 0.36) + line(light, "#fff1d2", 0.026, 0.36) + marks + (moss ? line(moss, "#2c3a1e", 0.036) + line(moss, "#6b7a42", 0.016) : "");
}

export const COBBLE = ["#ab9778", "#a28e70", "#b5a182", "#998467", "#ad9c80", "#9d9080"];
export const cobbleTile = (size) => courses({ size, rows: Math.round(size / 0.4), len: [0.36, 0.72], wave: 0.035, gap: 0.016, tones: COBBLE, round: 0.24, seed: 5, chips: 0.05, tufts: 0.045, z: "0~-0.018" });
export const flagTile = (size) => courses({ size, rows: Math.round(size / 0.82), len: [0.8, 1.6], wave: 0.004, gap: 0.013, tones: ["#918a7c", "#89816f", "#9a9282", "#7f7869", "#938775"], round: 0, seed: 9, chips: 0.14, tufts: 0, z: 0 });

/** Plancher : lames de longueurs inégales, fil, nœuds et clous. */
export function plankTile(w, h) {
  const r = rng(21), step = 0.25;
  let out = "";
  for (let y = 0; y < h - 0.01; y += step) for (let x = r() * w, e = x + w; x < e - 0.01;) {
    let l = 1.6 + r() * 1.8; if (e - x - l < 0.9) l = e - x;
    const s = Math.floor(r() * 1e9), tone = pick(["#8a6644", "#805c3b", "#94704c", "#775636", "#8d6d4d"], r);
    for (const o of [0, -w]) if (x + o < w && x + o + l > 0) out += plank(x + o + 0.006, x + o + l - 0.006, y + 0.004, y + step - 0.004, rng(s), { tone, z: 0 });
    x += l;
  }
  return out;
}

/** Usure : grandes taches sombres et claires, sur un motif plus grand que celui des sols, pour casser leur répétition. */
export const WEAR = 23;
export function wearPattern(id) {
  const n = (k, freq, seed, c, gain, t) => `<filter id="${id}-f${k}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" x="0" y="0" width="${WEAR}" height="${WEAR}" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="4" seed="${seed}" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 ${c[0]} 0 0 0 0 ${c[1]} 0 0 0 0 ${c[2]} ${gain} 0 0 0 ${t}"/></filter>`;
  return `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${WEAR}" height="${WEAR}">${n(1, 0.13, 31, [0.16, 0.1, 0.08], 4, -2.1)}${n(2, 0.174, 47, [0.98, 0.87, 0.66], 4, -2.3)}<rect width="${WEAR}" height="${WEAR}" filter="url(#${id}-f1)" opacity="0.34"/><rect width="${WEAR}" height="${WEAR}" filter="url(#${id}-f2)" opacity="0.2"/></pattern>`;
}
