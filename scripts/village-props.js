/** Objets de village et de rue, à taille réelle (en cases), en deux états : intact et abîmé (make(graine, true)). */
import { INK, f, rng, pick, shade, path, smooth, blob, hand, box, shape, line, disc, at, cast, turned, plank, rubble } from "./finish/ink.js";

const z = (h, m = "wood") => ` data-z="${h}" data-m="${m}"`;
const STONE = ["#b7a484", "#a89576", "#c1ae8d"];

/** Tas de bois : bûches vues par le bout et de côté, rangées contre un mur. */
function woodpile(seed, hurt) {
  const r = rng(seed);
  let out = cast(path(box(0.08, 0.1, 1.84, 0.62)), 0.5) + shape(path(box(0.08, 0.1, 1.84, 0.62)), "#33241a", 0.04, z(0.45));
  for (let v = 0; v < 2; v++) for (let u = 0.1; u < 1.8; u += 0.17) if (!hurt || r() < 0.75) out += at(u + 0.085, 0.13 + v * 0.29 + r() * 0.03, 90, plank(0, 0.27, -0.075, 0.075, r, { nails: false, tone: pick(["#7d5e40", "#8b6a49", "#6b4f36"], r), z: 0.5 }) + `<ellipse cx="0.27" cy="0" rx="0.03" ry="0.07" fill="#d1ab77" stroke="${INK}" stroke-width="0.016"/>`);
  for (let k = 0; k < (hurt ? 9 : 3); k++) out += at(0.2 + r() * 1.6, 0.86 + r() * (hurt ? 0.6 : 0.12), r() * 360, plank(-0.14, 0.14, -0.05, 0.05, r, { nails: false, z: "+0.1" }));
  return out;
}
/** Meule de foin autour de sa perche. */
function hay(seed, hurt) {
  const r = rng(seed), ring = (q, n = 26) => smooth(blob(1, 1, q, r, 0.07, n));
  let out = cast(ring(0.82), 0.9, 0, 0.42) + shape(ring(0.84), hurt ? "#4a3a22" : "#8f7236", 0.04, z("1.3~0.4", "cloth")), tones = hurt ? ["#2a2018", "#3d3020", "#594526"] : ["#a98a45", "#c2a358", "#d6bb72", "#94783c"];
  for (const [t, c] of tones.entries()) { let d = ""; for (let k = 0; k < 130; k++) { const a = r() * 6.28, q = 0.1 + Math.sqrt(r()) * 0.72, l = 0.14 + r() * 0.14; d += `M${f(1 + Math.cos(a) * q)} ${f(1 + Math.sin(a) * q)}L${f(1 + Math.cos(a + (r() - 0.5) * 0.25) * (q + l))} ${f(1 + Math.sin(a + (r() - 0.5) * 0.25) * (q + l))}`; } out += line(d, shade(c, t * 0.03), 0.032); }
  return out + line(ring(0.5), INK, 0.02, 0.25) + disc(1, 1, 0.075, "#7a5a3b", 0.03, z(1.8));
}
function bench(seed, hurt) {
  const r = rng(seed);
  let out = cast(path(box(0.05, 0.08, 1.5, 0.34)), 0.3) + shape(path(box(0.2, 0.05, 0.1, 0.4)), "#4d3726", 0.028) + shape(path(box(1.3, 0.05, 0.1, 0.4)), "#4d3726", 0.028);
  for (let k = 0; k < 2; k++) out += plank(0.05, hurt && k ? 0.9 : 1.55, 0.09 + k * 0.17, 0.25 + k * 0.17, r, { z: 0.35, ends: [0, hurt && k ? 1 : 0] });
  return out;
}
function trough(seed, hurt) {
  const r = rng(seed);
  return cast(path(box(0.08, 0.08, 1.64, 0.6)), 0.35) + shape(path(hand(box(0.08, 0.08, 1.64, 0.6), r, 0.012)), "#7a5f43", 0.045, z(0.4)) + line("M0.12 0.64V0.12H1.68", "#ffe9c0", 0.022, 0.4) + shape(path(box(0.19, 0.18, 1.42, 0.4)), hurt ? "#2b1d14" : "#3c6b74", 0.03, z(0.3))
    + (hurt ? line("M0.9 0.1L1.0 0.36L0.92 0.66", INK, 0.05) : `<path d="M0.26 0.24H1.2L1.0 0.32H0.3Z" fill="#b5dcda" fill-opacity="0.5"/>` + line("M0.5 0.42Q0.8 0.36 1.1 0.44", "#d9f2ef", 0.02, 0.6));
}
/** Corde à linge : deux poteaux, des draps et des chemises vus de dessus. */
function laundry(seed, hurt) {
  const r = rng(seed), C = ["#e2dac6", "#c9d3d4", "#b98a7a", "#d8c69a", "#8fa0a6", "#efe8d8"];
  let out = line("M0.15 0.5Q1.6 0.56 3.05 0.5", INK, 0.045) + line("M0.15 0.5Q1.6 0.56 3.05 0.5", "#cdb98f", 0.022);
  for (let x = 0.35; x < 2.7;) { const w = 0.34 + r() * 0.42, c = pick(C, r); if (!hurt || r() < 0.55) { const d = `M${f(x)} 0.44Q${f(x + w / 2)} 0.38 ${f(x + w)} 0.45L${f(x + w - 0.02)} ${f(0.62 + r() * 0.07)}Q${f(x + w * 0.7)} 0.54 ${f(x + w / 2)} ${f(0.66 + r() * 0.05)}Q${f(x + w * 0.25)} 0.56 ${f(x + 0.02)} ${f(0.63 + r() * 0.05)}Z`; out += cast(d, 0.9, 0, 0.3) + shape(d, hurt ? shade(c, -0.35) : c, 0.03, z(1.2, "cloth")) + line(`M${f(x + w * 0.35)} 0.45L${f(x + w * 0.4)} 0.6M${f(x + w * 0.7)} 0.45L${f(x + w * 0.66)} 0.58`, INK, 0.016, 0.45); } x += w + 0.08; }
  for (const x of [0.12, 3.08]) out += cast(path(box(x - 0.05, 0.45, 0.1, 0.1)), 1.1, 0, 0.36) + disc(x, 0.5, 0.085, "#8d6a47", 0.035, z(1.3)) + disc(x - 0.02, 0.48, 0.035, "#caa878");
  return out;
}
/** Clôture : deux poteaux et deux lisses ; se pose bout à bout, tous les deux cases. */
function fence(seed, hurt) {
  const r = rng(seed);
  let out = cast(path(box(0, 0.15, 2, 0.1)), 0.5, 0, 0.34);
  out += plank(0, hurt ? 1.1 : 2, 0.12, 0.2, r, { z: 0.6, nails: false, ends: [0, hurt ? 1 : 0] }) + plank(hurt ? 0.4 : 0, 2, 0.21, 0.28, r, { z: 0.45, nails: false, ends: [hurt ? 1 : 0, 0] });
  for (const x of [0.02, 1, 1.98]) out += disc(x, 0.2, 0.085, shade(pick(["#8d6a47", "#7d5e40"], r), -0.1), 0.034, z(0.75)) + disc(x - 0.015, 0.185, 0.04, "#c09a6b");
  return out;
}
function anvil(seed) {
  const r = rng(seed);
  return cast(smooth(blob(0.5, 0.5, 0.34, r, 0.03)), 0.4) + disc(0.5, 0.5, 0.35, "#7a5a3b", 0.045, z(0.4)) + line("M0.3 0.45a0.2 0.2 0 1 1 0.05 0.2M0.42 0.5a0.09 0.09 0 1 1 0.03 0.08", INK, 0.018, 0.6)
    + cast("M0.14 0.44L0.34 0.38H0.86V0.62H0.34Z", 0.2) + shape("M0.12 0.5L0.34 0.38H0.88V0.62H0.34Z", "#5b5961", 0.036, z(0.75, "metal")) + line("M0.2 0.48L0.36 0.41H0.85", "#d9d8e0", 0.028, 0.7) + at(0.66, 0.66, 28, shape(path(box(-0.02, -0.04, 0.5, 0.06)), "#94714b", 0.022) + shape(path(box(-0.09, -0.1, 0.14, 0.19)), "#3f3d42", 0.026));
}
/** Enseigne pendue à sa potence : chope, enclume, pain ou clé. */
function sign(seed, hurt) {
  const r = rng(seed), c = pick(["#7c3230", "#3d6266", "#8a6a2e", "#4f5f38"], r);
  return at(0.12, 0.35, 0, plank(-0.05, 1.0, -0.045, 0.045, r, { tone: "#54402e", z: 2, ends: [0, hurt ? 1 : 0] })) + (hurt ? "" : cast(path(box(0.3, 0.28, 0.66, 0.14)), 1.2, 0, 0.34) + shape(path(box(0.3, 0.26, 0.66, 0.17)), c, 0.04, z(1.9)) + line("M0.36 0.31H0.9", "#f0dca8", 0.03, 0.8)) + disc(0.08, 0.35, 0.07, "#3f3d42", 0.03);
}
function hens(seed, hurt) {
  const r = rng(seed);
  let out = "", seeds = "";
  for (let k = 0; k < 40; k++) seeds += `M${f(0.3 + r() * 1.4)} ${f(0.3 + r() * 1.4)}h0.012`;
  if (!hurt) for (let k = 0; k < 4; k++) { const c = pick(["#a5562b", "#e6dcc8", "#4b3a30", "#c98a45"], r), d = "M-0.17 0Q-0.12 -0.11 0.04 -0.1Q0.15 -0.07 0.2 0Q0.15 0.07 0.04 0.1Q-0.12 0.11 -0.17 0Z"; out += at(0.3 + r() * 1.4, 0.3 + r() * 1.4, r() * 360, shape("M-0.12 -0.05L-0.3 -0.07L-0.26 0L-0.3 0.07L-0.12 0.05Z", shade(c, -0.3), 0.022) + shape(d, c, 0.026, z(0.2, "cloth")) + line("M-0.08 -0.05Q0.02 -0.02 0.08 -0.05M-0.08 0.05Q0.02 0.02 0.08 0.05", INK, 0.014, 0.6) + disc(0.2, 0, 0.05, c, 0.022) + shape("M0.24 -0.02L0.31 0L0.24 0.02Z", "#e0a53a", 0.012) + line("M0.17 0H0.22", "#c23a2c", 0.03)); }
  else for (let k = 0; k < 26; k++) out += at(0.2 + r() * 1.6, 0.2 + r() * 1.6, r() * 360, `<path d="M-0.06 0Q0 -0.035 0.07 0Q0 0.03 -0.06 0Z" fill="#e6dcc8" stroke="${INK}" stroke-width="0.01"/>`);
  return line(seeds, "#d8bd78", 0.025) + out;
}
function grave(seed, hurt) {
  const r = rng(seed), c = shade(pick(["#a49b8c", "#8f887b", "#b0a694"], r), (r() - 0.5) * 0.15), stone = path(hand(box(0.12, 0.08, 0.56, 0.17), r, 0.012));
  return `<path d="${smooth(blob(0.4, 0.85, 0.36, r, 0.08, 12, 1.65))}" fill="#6b5238" fill-opacity="0.55"/>` + (hurt ? at(0.1, 0.2, 14, shape(path(hand(box(0, 0, 0.56, 0.5), r, 0.012)), c, 0.036, z(0.12, "stone"))) + rubble(0.4, 0.2, 0.3, 8, r, STONE) : cast(stone, 0.5, 0, 0.42) + shape(stone, c, 0.038, z(0.6, "stone")) + line("M0.15 0.11H0.65", "#fff3d6", 0.02, 0.5)) + line(`M0.2 0.3l0.04 -0.08M0.3 0.3l0 -0.09M0.55 0.31l0.03 -0.08`, "#5f7038", 0.025);
}

/** Aire d'un objet en deux états ; `a` : rotation, pour que son ombre reste du bon côté. */
const make = (draw) => (seed, hurt, a) => turned(a, () => draw(seed, hurt));
export const VILLAGE_PROPS = [["vwoodpile", 2, 1, woodpile], ["vhay", 2, 2, hay], ["vbench", 1.6, 0.5, bench], ["vtrough", 1.8, 0.8, trough], ["vlaundry", 3.2, 1, laundry], ["vfence", 2, 0.4, fence], ["vanvil", 1, 1, anvil], ["vsign", 1.1, 0.7, sign], ["vhens", 2, 2, hens], ["vgrave", 0.8, 1.6, grave]]
  .map(([id, w, h, draw]) => ({ id, w, h, harbor: true, make: make(draw) }));
