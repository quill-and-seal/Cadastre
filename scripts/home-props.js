/**
 * Mobilier et objets d'intérieur, à taille réelle (en cases), en deux états : intact et abîmé.
 * Un meuble qui s'adosse au mur a son dos en haut du dessin. light : lueur au sol et lumière de la
 * scène ; flame : flammes, dessinées à part (hearth.js) pour laisser la place à Ember.
 */
import { INK, f, rng, pick, mix, shade, path, smooth, blob, hand, box, shape, line, disc, at, cast, turned, plank, crack, rubble } from "./finish/ink.js";
import { barrelTop, barrelSide, crateTop } from "./harbor-props.js";

const z = (h, m = "wood") => ` data-z="${h}" data-m="${m}"`;
const STONE = ["#a39a8b", "#8f877a", "#b1a797", "#7f786d"], IRON = "#3f3d42";
const DARK = ["#6d4a30", "#7a5436", "#644229"], WARM = ["#8d6240", "#99704a", "#825937"];
const COVERS = [["#8e2f33", "#c98f4a"], ["#3f6a5a", "#cdb98f"], ["#3c5478", "#c8b895"], ["#7a4a7a", "#d8c69a"], ["#a5702e", "#e2d2a4"]];
const BOOKS = ["#7c3230", "#3d6266", "#8a6a2e", "#4f5f38", "#5a3f63", "#2f4a6a", "#a08a5a"];
/** Abandonné depuis longtemps (hurt 2) : braises éteintes, rien de renversé qui soit encore frais. */
let cold = false;
const rect = (x, y, w, h) => path(box(x, y, w, h));

/* ---------- Petites choses posées sur les meubles ---------- */

const plate = (x, y, r, q = 0.11) => { const food = r(); return disc(x + 0.02, y + 0.03, q, "#0d0a18", 0, ` fill-opacity="0.35"`) + disc(x, y, q, "#d9d3c4", 0.02) + disc(x, y, q * 0.66, "#c3bcab", 0.01) + (food < 0.35 ? shape(smooth(blob(x, y, q * 0.45, r, 0.25, 8)), pick(["#a5673a", "#c48a42", "#8c4a2c"], r), 0.014) + disc(x - 0.015, y - 0.02, 0.012, "#ffe2ae") : food < 0.5 ? disc(x - 0.02, y, 0.025, "#8a5a34") + disc(x + 0.025, y + 0.02, 0.018, "#a5673a") : ""); };
const mug = (x, y, r, q = 0.062) => { const a = r() * 360; return at(x, y, a, disc(0.015, 0.025, q * 1.1, "#0d0a18", 0, ` fill-opacity="0.35"`) + line(`M${f(q * 0.8)} -0.03Q${f(q * 2)} 0 ${f(q * 0.8)} 0.03`, INK, 0.036) + line(`M${f(q * 0.8)} -0.03Q${f(q * 2)} 0 ${f(q * 0.8)} 0.03`, "#8a8078", 0.016) + disc(0, 0, q, "#76553a", 0.022, z("+0.1")) + disc(0, 0, q * 0.66, r() < 0.6 ? "#d9a441" : "#3a2418", 0.012) + (r() < 0.5 ? disc(-0.012, -0.012, q * 0.3, "#fff0cf", 0, ` fill-opacity="0.8"`) : "")); };
const bottle = (x, y, r, q = 0.05) => { const c = pick(["#4f6b3a", "#2f4f4a", "#6e3d2a", "#7a6a35"], r); return disc(x + 0.02, y + 0.03, q, "#0d0a18", 0, ` fill-opacity="0.4"`) + disc(x, y, q, c, 0.02, z("+0.16")) + disc(x, y, q * 0.42, "#c9a878", 0.012) + line(`M${f(x - q * 0.6)} ${f(y - q * 0.2)}Q${f(x - q * 0.5)} ${f(y - q * 0.6)} ${f(x - q * 0.1)} ${f(y - q * 0.7)}`, "#e6f2d8", 0.012, 0.8); };
const lying = (x, y, a, r) => at(x, y, a, cast("M-0.14 -0.045H0.06L0.09 -0.02H0.16V0.02H0.09L0.06 0.045H-0.14Z", 0.04, a, 0.35) + shape("M-0.14 -0.045H0.06L0.09 -0.02H0.16V0.02H0.09L0.06 0.045H-0.14Z", pick(["#4f6b3a", "#2f4f4a", "#6e3d2a"], r), 0.018) + line("M-0.11 -0.02H0.05", "#e6f2d8", 0.012, 0.7));
const knife = (x, y, a) => at(x, y, a, shape("M-0.12 -0.014H0.05Q0.12 -0.01 0.14 0.014H-0.12Z", "#c9ced4", 0.012) + shape(rect(-0.2, -0.016, 0.09, 0.032), "#4c2f22", 0.012));
const candle = (x, y, on = true, q = 0.045, lit = on && !cold) => disc(x + 0.02, y + 0.03, q * 1.6, "#0d0a18", 0, ` fill-opacity="0.35"`) + disc(x, y, q * 1.6, "#8f7238", 0.018, z("+0.03", "metal")) + disc(x, y, q, "#efe3c2", 0.014, z("+0.14")) + (lit ? disc(x, y, q * 0.62, "#ffb63c") + disc(x, y, q * 0.3, "#fff6cf") : disc(x, y, 0.01, INK));
const paper = (x, y, a, w, h, r, map = false) => { let ink = ""; if (map) { ink = line(`M${f(-w * 0.3)} ${f(-h * 0.2)}Q${f(-w * 0.1)} ${f(-h * 0.38)} ${f(w * 0.12)} ${f(-h * 0.18)}T${f(w * 0.3)} ${f(h * 0.12)}Q${f(w * 0.05)} ${f(h * 0.36)} ${f(-w * 0.2)} ${f(h * 0.2)}Z`, "#7a5a34", 0.012, 0.9) + line(`M${f(-w * 0.1)} ${f(-h * 0.05)}L${f(w * 0.1)} ${f(h * 0.1)}M${f(w * 0.1)} ${f(-h * 0.05)}L${f(-w * 0.02)} ${f(h * 0.14)}`, "#a13a2c", 0.014); } else { let d = ""; for (let k = 0; k < 5; k++) d += `M${f(-w * 0.36)} ${f(-h * 0.32 + k * h * 0.15)}H${f(w * (0.15 + r() * 0.22))}`; ink = line(d, "#6d5236", 0.01, 0.8); } return at(x, y, a, `<path d="${path(box(-w / 2 + 0.02, -h / 2 + 0.025, w, h))}" fill="#0d0a18" fill-opacity="0.3"/>` + shape(path(hand(box(-w / 2, -h / 2, w, h), r, 0.01, 0.1)), pick(["#e5d3a2", "#dcc793", "#ead9b0"], r), 0.016) + ink); };
const book = (x, y, a, r, k = 1) => { const c = pick(BOOKS, r); return at(x, y, a, `<path d="${rect(-0.09, -0.11, 0.22, 0.28)}" fill="#0d0a18" fill-opacity="0.3"/>` + shape(rect(-0.1, -0.13, 0.2, 0.26), c, 0.02, z("+0.05", "cloth")) + line("M-0.07 -0.12V0.12", shade(c, -0.45), 0.014) + line("M-0.02 -0.05H0.06M-0.02 0H0.06", "#e0c37a", 0.012, 0.8), k); };
const spill = (x, y, q, r, c = "#5a1116") => cold ? "" : `<path d="${smooth(blob(x, y, q, r, 0.4, 10, 0.8))}" fill="${c}" fill-opacity="0.75"/>`;

/** Plateau de planches (épaisses, au bord inégal) sur ses pieds. */
function boards(x, y, w, h, n, r, { tone = pick(WARM, r), up = 0.5, hurt = false } = {}) {
  let out = cast(rect(x, y, w, h), Math.min(0.45, up * 0.75), 0, 0.42) + shape(path(hand(box(x, y, w, h), r, 0.012)), shade(tone, -0.45), 0.05, z(up));
  const cut = hurt ? x + w * (0.35 + r() * 0.3) : 0;
  for (let k = 0; k < n; k++) {
    const y0 = y + (k * h) / n + 0.006, y1 = y + ((k + 1) * h) / n - 0.006, o = (r() - 0.5) * 0.05, one = (a, b, e) => plank(a, b, y0, y1, r, { tone: shade(tone, (r() - 0.5) * 0.12), nails: k % 2 === 0, ends: e, z: up });
    out += hurt && k >= n / 2 - 1 && k <= n / 2 ? one(x + o, cut - 0.08 - r() * 0.15, [0, 1]) + one(cut + 0.08 + r() * 0.15, x + w + o, [1, 0]) : one(x + o, x + w + o, [0, 0]);
  }
  return out;
}

/* ---------- Tables et sièges ---------- */

function setTable(x, y, w, h, r, hurt) {
  let out = "";
  const n = Math.max(2, Math.round(w / 0.6));
  for (let k = 0; k < n; k++) for (const s of [0, 1]) {
    const px = x + ((k + 0.5) * w) / n + (r() - 0.5) * 0.12, py = y + (s ? h - 0.17 : 0.17);
    if (r() < (hurt ? 0.35 : 0.72)) out += plate(px, py, r);
    if (r() < 0.6) out += mug(px + 0.19, py + (s ? -0.06 : 0.06), r);
    if (r() < 0.25) out += knife(px - 0.17, py, 80 + r() * 25);
  }
  const mid = r();
  out += mid < 0.35 ? paper(x + w * (0.35 + r() * 0.3), y + h / 2, (r() - 0.5) * 40, 0.46, 0.34, r, true) : mid < 0.7 ? shape(rect(x + w / 2 - 0.2, y + h / 2 - 0.1, 0.4, 0.2), "#6d4a30", 0.022) + disc(x + w / 2 - 0.08, y + h / 2, 0.07, "#c48a42", 0.02) + disc(x + w / 2 + 0.07, y + h / 2 + 0.01, 0.06, "#b07434", 0.02) : "";
  out += candle(x + w * (0.12 + r() * 0.1), y + h / 2, !hurt);
  if (hurt) out += spill(x + w * r(), y + h * 0.5, 0.2, r) + lying(x + w * 0.7, y + h * 0.45, r() * 360, r) + mug(x + w * 0.3, y + h + 0.15, r);
  return out;
}
const table = (seed, hurt) => { const r = rng(seed); return boards(0.1, 0.13, 1.8, 0.74, 4, r, { hurt }) + setTable(0.15, 0.13, 1.7, 0.74, r, hurt); };
const longTable = (seed, hurt) => { const r = rng(seed); return boards(0.08, 0.12, 3.24, 0.86, 4, r, { hurt }) + setTable(0.15, 0.12, 3.1, 0.86, r, hurt); };
function roundTable(seed, hurt) {
  const r = rng(seed), c = pick(WARM, r), id = `rt${seed}${hurt ? "h" : ""}`;
  let b = ""; for (let k = 0; k < 5; k++) b += plank(0.05, 1.35, 0.1 + k * 0.24, 0.333 + k * 0.24, r, { tone: shade(c, (r() - 0.5) * 0.15), nails: false, z: 0.5 });
  let out = cast(smooth(blob(0.7, 0.7, 0.6, r, 0.005, 18)), 0.4) + disc(0.7, 0.7, 0.61, shade(c, -0.4), 0.05, z(0.5)) + `<defs><clipPath id="${id}"><circle cx="0.7" cy="0.7" r="0.57"/></clipPath></defs><g clip-path="url(#${id})">${b}</g>`;
  if (hurt) out += crack(0.3, 0.35, 0.8, 0.9, r, 0.07, 1) + spill(0.8, 0.8, 0.2, r);
  for (let k = 0; k < 4; k++) { const a = k * 1.571 + r() * 0.4; if (r() < 0.8) out += plate(0.7 + Math.cos(a) * 0.36, 0.7 + Math.sin(a) * 0.36, r, 0.1); if (r() < 0.7) out += mug(0.7 + Math.cos(a + 0.55) * 0.38, 0.7 + Math.sin(a + 0.55) * 0.38, r); }
  return out + (hurt ? "" : candle(0.7, 0.7) + bottle(0.86, 0.6, r));
}
/** Chaise : assise de lattes, dossier en haut. Abîmée : renversée, un pied cassé. */
function chair(seed, hurt) {
  const r = rng(seed), c = pick(WARM, r), d = "M0.24 0.3H0.76L0.72 0.8H0.28Z", legs = [[0.27, 0.32], [0.73, 0.32], [0.3, 0.78], [0.7, 0.78]];
  let out = "";
  if (hurt) out += at(0.86, 0.72, r() * 90, plank(-0.2, 0.2, -0.03, 0.03, r, { ends: [1, 0], nails: false }));
  out += legs.map(([x, y]) => disc(x, y, 0.05, shade(c, -0.35), 0.026)).join("") + cast(d, 0.24, 0, 0.42) + shape(d, shade(c, -0.1), 0.04, z(0.3));
  for (let k = 0; k < 4; k++) if (!hurt || k !== 2) out += plank(0.27 + k * 0.004, 0.73 - k * 0.004, 0.36 + k * 0.105, 0.455 + k * 0.105, r, { tone: c, nails: false, z: 0.3 });
  const back = "M0.18 0.22Q0.5 0.06 0.82 0.22L0.8 0.34Q0.5 0.19 0.2 0.34Z";
  return out + cast(back, 0.45, 0, 0.36) + shape(back, shade(c, 0.12), 0.04, z(0.65)) + line("M0.22 0.23Q0.5 0.1 0.78 0.23", "#ffe9c0", 0.024, 0.55) + line("M0.34 0.17V0.26M0.5 0.13V0.23M0.66 0.17V0.26", INK, 0.018, 0.6);
}
function stool(seed, hurt) {
  const r = rng(seed), c = pick(WARM, r);
  return [0.4, 1.97, 3.54, 5.11].map((a) => at(0.35 + Math.cos(a) * 0.25, 0.35 + Math.sin(a) * 0.25, (a * 180) / Math.PI, shape(rect(-0.06, -0.035, 0.13, 0.07), shade(c, -0.3), 0.024))).join("") + cast(smooth(blob(0.35, 0.35, 0.24, r, 0.01, 12)), 0.28) + disc(0.35, 0.35, 0.25, c, 0.04, z(0.32)) + disc(0.35, 0.35, 0.2, shade(c, 0.12), 0.014) + at(0.35, 0.35, r() * 180, line("M-0.17 -0.07Q0 -0.03 0.17 -0.07M-0.19 0.02Q0 0.05 0.19 0.02M-0.15 0.11Q0 0.13 0.15 0.11", shade(c, -0.45), 0.014, 0.8) + (hurt ? crack(-0.2, 0, 0.2, 0.4, r, 0.05, 1) : "")) + line("M0.17 0.27Q0.23 0.15 0.35 0.14", "#ffe9c0", 0.024, 0.5);
}

/* ---------- Chambre ---------- */

function bed(seed, hurt) {
  const r = rng(seed), [a, b] = COVERS[seed % COVERS.length], wood = pick(DARK, r);
  let out = cast(rect(0.07, 0.06, 0.86, 1.88), 0.32) + shape(rect(0.07, 0.06, 0.86, 1.88), wood, 0.045, z(0.32)) + shape(path(hand(box(0.13, 0.14, 0.74, 1.72), r, 0.012)), "#d8ceb6", 0.025, z(0.36, "cloth"));
  const pillow = "M0.2 0.2Q0.5 0.13 0.8 0.2Q0.86 0.35 0.79 0.5Q0.5 0.57 0.21 0.5Q0.14 0.35 0.2 0.2Z";
  out += `<path d="M0.17 0.3Q0.5 0.6 0.86 0.52V0.62H0.17Z" fill="#0d0a18" fill-opacity="0.25"/>` + shape(pillow, "#efe8d6", 0.03, z("0.47~0.38", "cloth")) + line("M0.3 0.27Q0.42 0.33 0.5 0.31M0.64 0.44Q0.6 0.38 0.68 0.32M0.28 0.42Q0.36 0.42 0.4 0.46", "#9c917b", 0.016, 0.8);
  // Couverture : carreaux cousus, revers du drap, plis.
  const y0 = hurt ? 0.95 : 0.66, top = hurt ? `M0.1 ${y0 + 0.2}Q0.4 ${y0 - 0.15} 0.92 ${y0 + 0.1}` : `M0.1 ${y0}Q0.5 ${y0 + 0.05} 0.9 ${y0}`, cover = `${top}L0.92 1.84Q0.5 1.91 0.08 1.84Z`, id = `bd${seed}${hurt ? "h" : ""}`;
  let q = ""; const quilt = seed % 2; for (let u = 0; u < 4; u++) for (let v = 0; v < 6; v++) q += `<rect x="${f(0.08 + u * 0.21)}" y="${f(0.66 + v * 0.21)}" width="0.21" height="0.21" fill="${quilt ? ((u + v) % 2 ? a : (u * 3 + v) % 4 ? shade(a, 0.16) : b) : v % 3 === 0 ? b : a}"/>`;
  out += `<defs><clipPath id="${id}"><path d="${cover}"/></clipPath></defs>` + shape(cover, a, 0, z("0.42~0.37", "cloth")) + `<g clip-path="url(#${id})">${q}${line("M0.29 0.6V1.9M0.5 0.6V1.9M0.71 0.6V1.9M0.05 0.87H0.95M0.05 1.08H0.95M0.05 1.29H0.95M0.05 1.5H0.95M0.05 1.71H0.95", INK, 0.012, quilt ? 0.55 : 0.15)}<path d="M0.72 0.5H1V2H0.62Q0.8 1.3 0.72 0.5Z" fill="#0d0a18" fill-opacity="0.24"/>${line("M0.24 0.75Q0.32 1.2 0.2 1.75M0.55 0.8Q0.5 1.2 0.6 1.7", "#fff0d0", 0.035, 0.22)}${line("M0.4 0.8Q0.44 1.1 0.38 1.4M0.78 0.9Q0.72 1.3 0.8 1.7", INK, 0.018, 0.4)}</g>` + line(cover, INK, 0.032);
  if (!hurt) out += shape(`M0.1 0.6Q0.5 0.66 0.9 0.6V0.73Q0.5 0.79 0.1 0.73Z`, "#e6dcc4", 0.024) + line("M0.16 0.69Q0.5 0.74 0.84 0.69", "#a89c82", 0.012);
  else { for (let k = 0; k < 16; k++) out += disc(0.2 + r() * 0.9, 0.2 + r() * 0.7, 0.02 + r() * 0.02, "#f3eddd", 0.008); out += line("M0.3 0.25L0.55 0.45M0.4 0.22L0.6 0.38", INK, 0.028) + spill(0.5, 1.4, 0.2, r); }
  out += shape(path(hand(box(0.03, 0.0, 0.94, 0.12), r, 0.008)), shade(wood, 0.12), 0.04, z(0.75)) + line("M0.07 0.035H0.93", "#ffe9c0", 0.018, 0.45) + shape(rect(0.03, 1.88, 0.94, 0.1), shade(wood, 0.06), 0.036, z(0.5));
  return out + [[0.05, 0.06], [0.95, 0.06], [0.05, 1.93], [0.95, 1.93]].map(([x, y]) => disc(x, y, 0.065, shade(wood, 0.2), 0.03, z(0.8)) + disc(x - 0.015, y - 0.015, 0.024, "#d6a878")).join("");
}
function chest(seed, hurt) {
  const r = rng(seed), c = pick(DARK, r);
  let out = cast(rect(0.1, 0.2, 0.8, 0.56), 0.36);
  if (hurt) {
    out += shape(rect(0.1, 0.2, 0.8, 0.56), c, 0.045, z(0.4)) + shape(rect(0.16, 0.27, 0.68, 0.42), "#1b120e", 0.025, z(0.1));
    for (let k = 0; k < 12; k++) { const x = 0.15 + r() * 0.8, y = 0.45 + r() * 0.6; out += disc(x, y, 0.03, "#e0b545", 0.012) + disc(x - 0.008, y - 0.008, 0.01, "#fff0b8"); }
    return out + at(0.5, 0.05, 4, plank(-0.42, 0.42, -0.08, 0.02, r, { tone: c, z: 0.5 }) + plank(-0.42, 0.42, 0.03, 0.13, r, { tone: c, z: 0.5 })) + shape(smooth(blob(0.3, 0.75, 0.14, r, 0.3, 9)), "#8e2f33", 0.024);
  }
  out += shape(rect(0.1, 0.2, 0.8, 0.56), shade(c, -0.3), 0.045, z("0.44~0.32"));
  for (let k = 0; k < 4; k++) out += plank(0.11, 0.89, 0.21 + k * 0.137, 0.337 + k * 0.137, r, { tone: shade(c, 0.16 - Math.abs(k - 1) * 0.12), nails: false, z: 0.42 });
  for (const x of [0.2, 0.72]) out += shape(rect(x, 0.18, 0.08, 0.6), "#6b6972", 0.024, z("+0.012", "metal")) + line(`M${x + 0.02} 0.2V0.74`, "#c5c4cc", 0.012, 0.7) + [0.25, 0.48, 0.7].map((y) => disc(x + 0.04, y, 0.016, INK)).join("");
  return out + shape(rect(0.43, 0.63, 0.14, 0.17), "#c39a3f", 0.024, z("+0.02", "metal")) + disc(0.5, 0.7, 0.02, INK) + line("M0.5 0.71V0.76", INK, 0.018);
}
function wardrobe(seed, hurt) {
  const r = rng(seed), c = pick(DARK, r);
  let out = boards(0.05, 0.05, 1.3, 0.52, 3, r, { tone: c, up: 1.3 }) + shape(rect(0.02, 0.55, 1.36, 0.08), shade(c, 0.15), 0.034, z(1.32)) + line("M0.7 0.55V0.63", INK, 0.03) + disc(0.64, 0.655, 0.022, "#c39a3f", 0.012) + disc(0.76, 0.655, 0.022, "#c39a3f", 0.012);
  if (hurt) out += at(1.36, 0.6, 70, plank(0, 0.6, -0.04, 0.05, r, { tone: c, z: 1 })) + shape(smooth(blob(0.9, 0.95, 0.22, r, 0.3, 10)), "#5a3f63", 0.026) + shape(smooth(blob(0.6, 0.85, 0.16, r, 0.3, 10)), "#c9d3d4", 0.026);
  else out += shape(rect(0.15, 0.12, 0.34, 0.26), "#9b7b4a", 0.026, z("+0.15", "cloth")) + line("M0.15 0.2H0.49M0.15 0.3H0.49", INK, 0.012, 0.6) + (seed % 2 ? shape(smooth(blob(0.95, 0.28, 0.15, r, 0.12, 10)), "#c9b48f", 0.026, z("+0.12", "cloth")) : disc(0.95, 0.26, 0.11, "#7d6f5e", 0.026) + disc(0.95, 0.26, 0.06, "#2a1b13", 0.014));
  return out;
}
/** Tapis : bandes, losanges ou médaillon, franges aux deux bouts. */
function rug(seed, hurt) {
  const r = rng(seed), [a, b] = COVERS[seed % COVERS.length], c = shade(a, -0.35), o = path(hand(box(0.12, 0.08, 2.76, 1.84), r, 0.012));
  let fr = ""; for (let y = 0.1; y < 1.92; y += 0.06) fr += `M0.12 ${f(y)}L${f(0.02 + r() * 0.03)} ${f(y + (r() - 0.5) * 0.04)}M2.88 ${f(y)}L${f(2.95 + r() * 0.03)} ${f(y + (r() - 0.5) * 0.04)}`;
  let out = line(fr, INK, 0.036) + line(fr, "#d8c69a", 0.018) + shape(o, a, 0.035, z(0.02, "cloth")) + shape(rect(0.24, 0.2, 2.52, 1.6), "none", 0) + line(rect(0.24, 0.2, 2.52, 1.6), b, 0.05) + line(rect(0.34, 0.3, 2.32, 1.4), c, 0.03);
  const kind = seed % 3;
  if (kind === 0) { let d = "", e = ""; for (let k = 0; k < 5; k++) { const x = 0.64 + k * 0.43; d += `M${f(x)} 0.45L${f(x + 0.2)} 1L${f(x)} 1.55L${f(x - 0.2)} 1Z`; e += `M${f(x)} 0.75L${f(x + 0.09)} 1L${f(x)} 1.25L${f(x - 0.09)} 1Z`; } out += `<path d="${d}" fill="${c}"/><path d="${e}" fill="${b}"/>`; }
  else if (kind === 1) for (let k = 0; k < 8; k++) out += `<rect x="${f(0.44 + k * 0.27)}" y="0.36" width="${k % 2 ? 0.09 : 0.17}" height="1.28" fill="${k % 2 ? b : c}"/>`;
  else out += `<ellipse cx="1.5" cy="1" rx="0.75" ry="0.5" fill="${c}"/><ellipse cx="1.5" cy="1" rx="0.6" ry="0.38" fill="none" stroke="${b}" stroke-width="0.04"/><path d="M1.5 0.72L1.85 1L1.5 1.28L1.15 1Z" fill="${b}"/>` + [[0.5, 0.46], [2.5, 0.46], [0.5, 1.54], [2.5, 1.54]].map(([x, y]) => disc(x, y, 0.08, b)).join("");
  let w = ""; for (let y = 0.14; y < 1.9; y += 0.07) w += `M0.14 ${f(y)}H2.86`;
  out += line(w, "#150c10", 0.012, 0.22);
  if (hurt) out += line("M0.9 0.3L1.3 1.1M1.05 0.28L1.5 1.05M2.2 0.7L1.9 1.5", INK, 0.045) + spill(1.7, 1.2, 0.35, r) + shape("M2.88 1.92L2.3 1.92Q2.5 1.5 2.88 1.4Z", shade(b, -0.25), 0.03);
  return out;
}

/* ---------- Rangements ---------- */

function shelf(seed, hurt) {
  const r = rng(seed), c = pick(DARK, r), kind = seed % 3;
  let out = cast(rect(0.03, 0.03, 1.94, 0.44), 0.4, 0, 0.42) + shape(rect(0.03, 0.03, 1.94, 0.44), shade(c, -0.35), 0.045, z(1.2)) + shape(rect(0.09, 0.1, 1.82, 0.33), "#24160f", 0.02, z(1));
  if (kind === 0) for (let x = 0.12; x < 1.84;) { const w = 0.045 + r() * 0.05, h = 0.2 + r() * 0.09; if (!hurt || r() < 0.45) out += shape(rect(x, 0.42 - h, w, h), pick(BOOKS, r), 0.014, z(1.15, "cloth")) + line(`M${f(x + w / 2)} ${f(0.4 - h * 0.7)}V${f(0.38)}`, "#e0c37a", 0.01, 0.6); x += w + (r() < 0.08 ? 0.1 : 0.004); }
  else if (kind === 1) for (let x = 0.17; x < 1.85; x += 0.125) for (const y of [0.19, 0.33]) { if (!hurt || r() < 0.4) out += bottle(x + (r() - 0.5) * 0.03, y + (r() - 0.5) * 0.02, r, 0.045); }
  else for (let x = 0.24; x < 1.8; x += 0.27) { if (hurt && r() < 0.5) continue; const t = r(); out += t < 0.4 ? disc(x, 0.27, 0.11, "#9b7b5a", 0.026, z(1.15)) + disc(x, 0.27, 0.06, t < 0.2 ? "#d9c08a" : "#2a1b13", 0.012) : t < 0.7 ? shape(rect(x - 0.1, 0.16, 0.2, 0.22), "#8a6a42", 0.024, z(1.15)) + line(`M${f(x - 0.1)} 0.23h0.2M${f(x - 0.1)} 0.3h0.2`, INK, 0.012, 0.7) : plate(x, 0.27, r, 0.1); }
  out += line("M0.66 0.08V0.45M1.33 0.08V0.45", INK, 0.055) + line("M0.66 0.08V0.45M1.33 0.08V0.45", shade(c, 0.1), 0.028) + line("M0.06 0.06H1.93", "#ffe9c0", 0.022, 0.4);
  if (hurt) for (let k = 0; k < 7; k++) { const x = 0.2 + r() * 1.6, y = 0.65 + r() * 0.5; out += kind === 0 ? book(x, y, r() * 360, r, 0.8) : kind === 1 ? lying(x, y, r() * 360, r) : rubble(x, y, 0.1, 3, r, ["#9b7b5a", "#b08d68"]); }
  return out;
}
/** Comptoir : épais plateau, chopes, bouteilles, un chiffon. */
function bar(seed, hurt) {
  const r = rng(seed);
  let out = boards(0.05, 0.06, 3.9, 0.72, 3, r, { tone: pick(WARM, r), up: 0.7, hurt }) + line("M0.08 0.74H3.92", "#5e4028", 0.05, 0.7);
  for (let k = 0; k < 5; k++) if (!hurt || r() < 0.4) out += bottle(0.35 + k * 0.13 + r() * 0.03, 0.2 + (k % 2) * 0.1, r);
  for (let k = 0; k < 5; k++) if (r() < 0.75) out += mug(1.3 + k * 0.5 + (r() - 0.5) * 0.2, 0.45 + (r() - 0.5) * 0.26, r);
  out += plate(1.05, 0.5, r) + at(2.9, 0.28, 10, shape("M-0.17 -0.09Q0 -0.13 0.16 -0.08L0.18 0.1Q0.02 0.06 -0.16 0.11Z", "#c9d3d4", 0.022) + line("M-0.1 -0.05L-0.06 0.06M0.06 -0.07L0.09 0.05", "#6d7f86", 0.012)) + candle(3.6, 0.25, !hurt) + disc(2.1, 0.55, 0.018, "#e0b545", 0.008) + disc(2.17, 0.6, 0.018, "#e0b545", 0.008);
  if (hurt) out += spill(1.8, 0.45, 0.26, r) + spill(1.9, 0.95, 0.22, r) + lying(2.5, 1.0, 40, r) + lying(0.8, 0.95, 160, r);
  return out;
}
const kegs = (seed, hurt) => { const r = rng(seed); let out = cast(rect(0.05, 0.12, 2.3, 0.9), 0.4) + shape(rect(0.05, 0.12, 2.3, 0.1), "#5e4028", 0.034, z(0.2)) + shape(rect(0.05, 0.86, 2.3, 0.1), "#5e4028", 0.034, z(0.2)); for (let k = 0; k < 3; k++) out += barrelSide(0.45 + k * 0.75, 0.52, 90, r, 0.92) + (hurt && k === 1 ? "" : at(0.45 + k * 0.75, 0.99, 0, shape(rect(-0.03, -0.02, 0.06, 0.12), "#c39a3f", 0.018) + line("M-0.06 0.05H0.06", INK, 0.03))); return out + (hurt ? spill(1.2, 1.2, 0.3, r, "#8a5a22") : ""); };

/* ---------- Travail ---------- */

const TOOLS = [
  () => shape(rect(-0.02, -0.06, 0.04, 0.3), "#94714b", 0.018) + shape(rect(-0.09, -0.13, 0.18, 0.09), "#6b6972", 0.02),
  () => shape(rect(-0.025, 0.06, 0.05, 0.18), "#94714b", 0.018) + shape("M-0.03 0.06L-0.02 -0.18H0.02L0.03 0.06Z", "#b0b5bb", 0.016),
  () => line("M-0.05 -0.2Q0.07 -0.05 0.03 0.2M0.05 -0.2Q-0.07 -0.05 -0.03 0.2", INK, 0.046) + line("M-0.05 -0.2Q0.07 -0.05 0.03 0.2M0.05 -0.2Q-0.07 -0.05 -0.03 0.2", "#77706c", 0.022),
  () => shape("M-0.05 -0.2H0.07L0.03 0.1H-0.05Z", "#b0b5bb", 0.016) + shape(rect(-0.07, 0.1, 0.12, 0.11), "#94714b", 0.018)
];
function workbench(seed, hurt) {
  const r = rng(seed);
  let out = boards(0.05, 0.06, 1.9, 0.78, 3, r, { up: 0.55, hurt, tone: pick(DARK, r) });
  for (let k = 0; k < 5; k++) out += at(0.3 + k * 0.35, 0.44 + (r() - 0.5) * 0.22 + (hurt && k > 2 ? 0.7 : 0), (r() - 0.5) * (hurt ? 300 : 70), pick(TOOLS, r)(), 0.95);
  for (let k = 0; k < 14; k++) out += line(`M${f(0.2 + r() * 1.6)} ${f(0.15 + r() * 0.6)}q0.02 -0.03 0.05 0`, "#d9b98a", 0.014, 0.8);
  return out + shape(rect(1.62, 0.1, 0.26, 0.16), "#55535b", 0.026, z("+0.1", "metal")) + line("M1.75 0.06V0.32", "#a3a0a8", 0.03);
}
function desk(seed, hurt) {
  const r = rng(seed);
  let out = boards(0.05, 0.05, 1.5, 0.74, 3, r, { hurt, tone: pick(DARK, r) }) + paper(0.62, 0.4, -6, 0.34, 0.42, r) + paper(0.95, 0.42, 9, 0.32, 0.4, r, seed % 2 === 0) + book(0.24, 0.3, -12, r) + book(0.26, 0.29, 5, r, 0.85);
  out += disc(1.32, 0.22, 0.05, "#2b2a2f", 0.02) + line("M1.32 0.22Q1.4 0.36 1.5 0.38", "#e9e4d6", 0.03) + candle(1.36, 0.56, !hurt);
  if (hurt) for (let k = 0; k < 5; k++) out += paper(0.1 + r() * 1.5, 0.95 + r() * 0.5, r() * 360, 0.24, 0.3, r);
  return out;
}
const BLADES = [
  () => shape("M-0.035 -0.3L0 -0.38L0.035 -0.3V0.12H-0.035Z", "#b7bdc4", 0.02) + shape(rect(-0.1, 0.12, 0.2, 0.04), "#8f7238", 0.018) + shape(rect(-0.022, 0.16, 0.044, 0.14), "#4c2f22", 0.016),
  () => shape(rect(-0.022, -0.32, 0.044, 0.62), "#94714b", 0.018) + shape("M0.02 -0.32Q0.2 -0.3 0.17 -0.06Q0.1 -0.14 0.02 -0.14Z", "#a7adb5", 0.022),
  () => shape(rect(-0.018, -0.2, 0.036, 0.5), "#94714b", 0.016) + shape("M0 -0.42L0.06 -0.26L0 -0.18L-0.06 -0.26Z", "#b7bdc4", 0.02),
  () => disc(0, 0, 0.19, "#8e2f33", 0.03) + disc(0, 0, 0.19, "none", 0, ` stroke="#77706c" stroke-width="0.03"`) + disc(0, 0, 0.06, "#b0aeb8", 0.02)
];
function rack(seed, hurt) {
  const r = rng(seed);
  let out = cast(rect(0.05, 0.06, 1.7, 0.16), 0.6);
  for (let k = 0; k < 5; k++) if (!hurt || k % 2) out += at(0.26 + k * 0.32, 0.36, (r() - 0.5) * 8, cast(rect(-0.03, -0.25, 0.06, 0.5), 0.12, 0, 0.35) + BLADES[(seed + k) % 4]());
  out += plank(0.04, hurt ? 1.2 : 1.76, 0.06, 0.16, r, { tone: "#6d4a30", z: 0.9, ends: [0, hurt ? 1 : 0] }) + plank(0.04, 1.76, 0.5, 0.58, r, { tone: "#6d4a30", z: 0.4 });
  if (hurt) for (let k = 0; k < 3; k++) out += at(0.3 + r() * 1.3, 0.95, r() * 360, BLADES[k]());
  return out;
}

/* ---------- Feu, pierre ---------- */

/** Pierres taillées en arc : entre deux rayons, de l'angle a à l'angle b. */
function arch(x, y, q0, q1, a, b, n, r, h, sy = 1) {
  let out = "";
  for (let k = 0; k < n; k++) { const t0 = a + ((b - a) * k) / n + 0.015, t1 = a + ((b - a) * (k + 1)) / n - 0.015, p = [[t0, q0], [t1, q0], [t1, q1], [(t0 + t1) / 2, q1 * 1.02], [t0, q1]].map(([t, e]) => [x + Math.cos(t) * e, y + Math.sin(t) * e * sy]), c = shade(pick(STONE, r), (r() - 0.5) * 0.3); out += shape(path(p), c, 0.03, z(h, "stone")) + line(path(p.slice(2).concat([p[0]]), false), "#fff3d6", 0.016, 0.3); }
  return out;
}
const logs = (x, y, r, k = 1) => [18, -24, 4].map((a, i) => at(x + (i - 1) * 0.06, y + i * 0.05 - 0.04, a, shape(path(hand(box(-0.3, -0.055, 0.6, 0.11), r, 0.01)), mix("#4a3020", "#17110f", r() * 0.6), 0.026, z("+0.08")) + disc(0.3, 0, 0.05, "#a9794c", 0.02) + line("M-0.22 0.01H0.2", "#ff8a30", 0.02, 0.7), k)).join("");
const embers = (x, y, q, r) => { if (cold) return shape(smooth(blob(x, y, q, r, 0.18, 13, 0.7)), "#2b2522", 0.02) + `<path d="${smooth(blob(x, y, q * 0.7, r, 0.3, 12, 0.7))}" fill="#5c5650"/>`; let out = shape(smooth(blob(x, y, q, r, 0.18, 13, 0.7)), "#2a1510", 0.02) + `<path d="${smooth(blob(x, y, q * 0.75, r, 0.25, 12, 0.7))}" fill="#c4430f"/><path d="${smooth(blob(x, y, q * 0.45, r, 0.3, 10, 0.7))}" fill="#ff9a2c"/>`; for (let k = 0; k < 14; k++) { const a = r() * 6.28, d = q * Math.sqrt(r()) * 0.9; out += disc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7, 0.012 + r() * 0.02, pick(["#ffd060", "#ff7a1c", "#5a1a0c"], r)); } return out; };

/** Cheminée adossée : manteau de pierre en haut, foyer, âtre en demi-lune devant. */
function hearth(seed, hurt) {
  const r = rng(seed);
  let out = shape("M0.12 0.72H2.08V0.8A0.98 0.72 0 0 1 0.12 0.8Z", "#5d5147", 0.05, z(0.08, "stone")) + arch(1.1, 0.76, 0.56, 0.98, 0.02, Math.PI - 0.02, 11, r, 0.1, 0.78);
  out += cast(rect(0.08, 0.04, 2.04, 0.5), 0.45, 0, 0.36) + shape(rect(0.08, 0.04, 2.04, 0.74), "#4b423a", 0.05, z(1.6, "stone")) + shape("M0.46 0.8V0.32Q1.1 0.16 1.74 0.32V0.8Z", "#17100d", 0.035, z(0.06, "stone"));
  for (const [x0, x1, y0, n] of [[0.09, 2.11, 0.05, 5], [0.09, 0.46, 0.3, 1], [0.09, 0.46, 0.54, 1], [1.74, 2.11, 0.3, 1], [1.74, 2.11, 0.54, 1]]) for (let k = 0; k < n; k++) { const w = (x1 - x0) / n, p = hand(box(x0 + k * w + 0.012, y0 + 0.01, w - 0.024, 0.22), r, 0.012, 0.15); out += shape(path(p), shade(pick(STONE, r), (r() - 0.5) * 0.3), 0.03, z(1.6, "stone")) + line(`M${f(x0 + k * w + 0.04)} ${f(y0 + 0.04)}h${f(w - 0.09)}`, "#fff3d6", 0.018, 0.35); }
  if (hurt) out += rubble(0.5, 0.95, 0.5, 14, r, STONE) + at(1.5, 1.45, 30, logs(0, 0, r));
  return out + embers(1.1, 0.72, 0.42, r) + logs(1.1, 0.7, r, 1.05) + line("M0.62 0.86H1.58M0.72 0.8V0.92M1.1 0.8V0.92M1.48 0.8V0.92", IRON, 0.035);
}
/** Foyer de forge : cuve de pierre, braises vives, soufflet sur le côté. */
function forge(seed, hurt) {
  const r = rng(seed);
  let out = cast(smooth(blob(1.15, 1.05, 0.95, r, 0.01, 22)), 0.6) + disc(1.15, 1.05, 0.97, "#4b423a", 0.055, z(0.6, "stone")) + arch(1.15, 1.05, 0.62, 0.98, 0, 6.283, 17, r, 0.62) + arch(1.15, 1.05, 0.5, 0.63, 0.1, 6.383, 13, r, 0.6);
  out += disc(1.15, 1.05, 0.51, "#2a1510", 0.03, z(0.4, "stone")) + embers(1.15, 1.07, 0.48, r);
  for (let k = 0; k < 22; k++) { const a = r() * 6.28, d = 0.28 + r() * 0.2; out += shape(path(blob(1.15 + Math.cos(a) * d, 1.05 + Math.sin(a) * d, 0.045, r, 0.4, 5)), mix("#2b2a2f", "#e0501a", r() * (cold ? 0 : 0.6)), 0.012); }
  out += at(1.2, 0.98, -35, shape(rect(-0.05, -0.03, 0.75, 0.06), cold ? "#6b4a35" : "#ff9a2c", 0.02) + shape(rect(0.35, -0.03, 0.4, 0.06), "#77706c", 0.02));
  const b = "M0 -0.07L0.2 -0.24Q0.5 -0.3 0.62 0Q0.5 0.3 0.2 0.24L0 0.07Z";
  out += at(2.05, 1.2, 22, cast(b, 0.3, 22, 0.4) + shape(rect(-0.32, -0.04, 0.36, 0.08), IRON, 0.026) + shape(b, hurt ? "#3a2418" : "#7a4a2c", 0.04, z("0.6~0.4")) + line("M0.15 -0.18Q0.35 0 0.15 0.18M0.28 -0.22Q0.47 0 0.28 0.22", INK, 0.022, 0.8) + shape(rect(0.58, -0.035, 0.28, 0.07), "#94714b", 0.022));
  return out + (hurt ? rubble(0.5, 1.9, 0.5, 16, r, STONE) : "");
}
function cauldron(seed, hurt) {
  const r = rng(seed), soup = pick(["#8a5a22", "#6f7d34", "#93402a"], r);
  if (hurt) return spill(0.65, 0.75, 0.3, r, soup) + at(0.45, 0.4, 40, cast(smooth(blob(0, 0, 0.3, r, 0.02)), 0.2) + `<ellipse cx="0" cy="0" rx="0.34" ry="0.28" fill="#2b2a2f" stroke="${INK}" stroke-width="0.04"${z("0.4~0.1", "metal")}/><ellipse cx="0.16" cy="0" rx="0.14" ry="0.24" fill="#131216" stroke="#55535b" stroke-width="0.03"/>`);
  let out = cast(smooth(blob(0.5, 0.5, 0.36, r, 0.01)), 0.3) + [0.6, 2.7, 4.8].map((a) => disc(0.5 + Math.cos(a) * 0.36, 0.5 + Math.sin(a) * 0.36, 0.05, IRON, 0.02)).join("") + disc(0.5, 0.5, 0.36, "#2b2a2f", 0.045, z(0.45, "metal")) + disc(0.5, 0.5, 0.29, "#55535b", 0.02) + disc(0.5, 0.5, 0.26, soup, 0.025, z(0.35));
  for (let k = 0; k < 9; k++) { const a = r() * 6.28, d = r() * 0.2; out += disc(0.5 + Math.cos(a) * d, 0.5 + Math.sin(a) * d, 0.02 + r() * 0.025, pick(["#d9a441", "#c4683a", shade(soup, 0.25)], r), 0.008); }
  return out + line("M0.55 0.52L0.88 0.22", INK, 0.06) + line("M0.55 0.52L0.88 0.22", "#a07b54", 0.032) + line("M0.24 0.4Q0.3 0.26 0.44 0.22", "#c5c4cc", 0.025, 0.7);
}
function candelabra(seed, hurt) {
  if (hurt) return at(0.35, 0.35, seed % 360, line("M-0.3 0H0.3M0.15 -0.18V0.18M0.3 -0.12V0.12", INK, 0.07) + line("M-0.3 0H0.3M0.15 -0.18V0.18M0.3 -0.12V0.12", "#8f7238", 0.035));
  let out = cast(rect(0.31, 0.31, 0.08, 0.08), 0.9, 0, 0.36) + disc(0.35, 0.35, 0.12, "#6d5628", 0.03, z(0.06, "metal"));
  for (let k = 0; k < 5; k++) { const a = k * 1.257 - 0.3, x = 0.35 + Math.cos(a) * 0.23, y = 0.35 + Math.sin(a) * 0.23; out += line(`M0.35 0.35L${f(x)} ${f(y)}`, INK, 0.06) + line(`M0.35 0.35L${f(x)} ${f(y)}`, "#b4924a", 0.03) + candle(x, y, true, 0.036); }
  return out + candle(0.35, 0.35, true, 0.04);
}
function pillar(seed, hurt) {
  const r = rng(seed), c = pick(STONE, r);
  let out = cast(rect(0.1, 0.1, 0.8, 0.8), 0.65, 0, 0.4) + shape(path(hand(box(0.1, 0.1, 0.8, 0.8), r, 0.014)), shade(c, -0.22), 0.05, z(0.2, "stone")) + line("M0.15 0.84V0.15H0.84", "#fff3d6", 0.024, 0.45);
  if (hurt) return out + shape(path(blob(0.5, 0.5, 0.33, r, 0.18, 11)), shade(c, -0.05), 0.045, z(0.7, "stone")) + crack(0.35, 0.3, 0.8, 0.5, r, 0.04, 2) + rubble(0.55, 0.9, 0.7, 22, r, STONE);
  let fl = ""; for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.283; fl += `M${f(0.5 + Math.cos(a) * 0.27)} ${f(0.5 + Math.sin(a) * 0.27)}L${f(0.5 + Math.cos(a) * 0.34)} ${f(0.5 + Math.sin(a) * 0.34)}`; }
  return out + disc(0.5, 0.5, 0.36, c, 0.045, z(2.2, "stone")) + line(fl, INK, 0.026, 0.7) + disc(0.5, 0.5, 0.26, shade(c, 0.16), 0.02) + line("M0.31 0.42A0.21 0.21 0 0 1 0.46 0.3", "#fff8e6", 0.035, 0.7);
}
function stairs(seed, hurt) {
  const r = rng(seed);
  let out = shape(rect(0.03, 0.03, 0.94, 0.94), "#3f3830", 0.045, z(0.12, "stone"));
  for (let k = 0; k < 5; k++) { const y = 0.05 + k * 0.18, c = shade(pick(STONE, r), 0.2 - k * 0.11), cut = 0.35 + r() * 0.3; for (const [a, b] of [[0.05, cut], [cut + 0.015, 0.95]]) out += shape(path(hand(box(a, y, b - a, 0.165), r, 0.008, 0.2)), c, 0.02, z(f(0.6 - k * 0.1), "stone")); out += line(`M0.07 ${f(y + 0.03)}H0.93`, "#fff3d6", 0.018, 0.45) + `<rect x="0.05" y="${f(y + 0.15)}" width="0.9" height="0.05" fill="#0d0a18" fill-opacity="0.4"/>`; }
  return out + (hurt ? rubble(0.5, 0.6, 0.4, 12, r, STONE) : "");
}
function altar(seed, hurt) {
  const r = rng(seed), [a, b] = COVERS[seed % COVERS.length];
  let out = cast(rect(0.08, 0.1, 2.04, 0.8), 0.55) + shape(path(hand(box(0.08, 0.1, 2.04, 0.8), r, 0.012)), "#b1a797", 0.05, z(0.65, "stone")) + line("M0.13 0.86V0.15H2.07", "#fff8e6", 0.026, 0.55);
  if (hurt) return out + crack(0.9, 0.1, 1.4, 0.85, r, 0.09, 2) + spill(1.4, 0.5, 0.3, r) + candle(0.4, 0.4, false) + rubble(0.9, 1.0, 0.4, 14, r, STONE);
  out += shape("M0.62 0.08H1.58V0.98Q1.34 0.93 1.1 0.99Q0.86 0.93 0.62 0.98Z", a, 0.034, z("+0.01", "cloth")) + line("M0.7 0.09V0.94M1.5 0.09V0.94", b, 0.04) + line("M0.63 0.93Q1.1 0.88 1.57 0.93", b, 0.03);
  out += at(1.1, 0.5, 0, shape("M-0.22 -0.15Q-0.11 -0.2 0 -0.15Q0.11 -0.2 0.22 -0.15V0.15Q0.11 0.1 0 0.15Q-0.11 0.1 -0.22 0.15Z", "#ead9b0", 0.022, z("+0.05", "cloth")) + line("M0 -0.15V0.15M-0.18 -0.08H-0.04M-0.18 -0.02H-0.05M-0.18 0.04H-0.04M0.04 -0.08H0.18M0.04 -0.02H0.17M0.04 0.04H0.18", "#6d5236", 0.012));
  return out + candle(0.3, 0.34) + candle(0.42, 0.6) + candle(1.9, 0.34) + candle(1.78, 0.6) + disc(0.68, 0.32, 0.07, "#c39a3f", 0.022) + disc(0.68, 0.32, 0.04, "#5a1116", 0.01);
}
/** Statue vue de dessus : socle à degrés, figure drapée tenant une lance. */
function statue(seed, hurt) {
  const r = rng(seed), c = pick(["#b1a797", "#a39a8b", "#93a093"], r);
  let out = cast(rect(0.15, 0.15, 1.7, 1.7), 0.25, 0, 0.4) + shape(path(hand(box(0.12, 0.12, 1.76, 1.76), r, 0.014)), shade(c, -0.25), 0.055, z(0.15, "stone")) + line("M0.18 1.8V0.18H1.8", "#fff3d6", 0.028, 0.4) + shape(path(hand(box(0.36, 0.36, 1.28, 1.28), r, 0.012)), shade(c, -0.08), 0.045, z(0.5, "stone")) + line("M0.42 1.58V0.42H1.58", "#fff3d6", 0.026, 0.5) + shape(rect(0.74, 1.67, 0.52, 0.14), "#8f7238", 0.026) + line("M0.8 1.72H1.2M0.8 1.77H1.12", INK, 0.012, 0.7);
  if (hurt) return out + shape(path(blob(1, 1, 0.3, r, 0.3, 10)), c, 0.04, z(0.8, "stone")) + rubble(1.3, 1.6, 0.8, 26, r, STONE) + crack(0.4, 0.5, 0.7, 1.2, r, 0.05, 2) + disc(1.75, 1.5, 0.15, shade(c, 0.1), 0.035, z(0.25, "stone"));
  const cape = "M0.62 0.98Q0.6 0.72 0.84 0.66Q1 0.6 1.16 0.66Q1.4 0.72 1.38 0.98Q1.44 1.3 1.24 1.42Q1 1.5 0.76 1.42Q0.56 1.3 0.62 0.98Z";
  out += cast(cape, 1.1, 0, 0.42) + shape(cape, shade(c, 0.02), 0.045, z("1.5~0.7", "stone")) + line("M0.78 0.95Q0.7 1.2 0.8 1.38M0.92 1.05Q0.88 1.25 0.94 1.43M1.08 1.05Q1.13 1.25 1.06 1.43M1.22 0.95Q1.31 1.2 1.2 1.38", INK, 0.022, 0.65) + line("M0.68 0.95Q0.67 0.78 0.86 0.72", "#fff8e6", 0.04, 0.6);
  out += at(1.42, 0.86, 8, shape(rect(-0.03, -0.5, 0.06, 1), shade(c, 0.14), 0.024, z(1.8, "stone")) + shape("M0 -0.68L0.07 -0.5H-0.07Z", shade(c, 0.24), 0.024)) + shape("M1.2 0.82Q1.36 0.76 1.44 0.86Q1.4 0.96 1.22 0.94Z", c, 0.03) + shape("M0.6 0.86Q0.5 1 0.62 1.14Q0.78 1.1 0.8 0.96Z", shade(c, 0.05), 0.03);
  return out + disc(1, 0.86, 0.17, shade(c, 0.16), 0.04, z("2~1.7", "stone")) + line("M0.88 0.8Q0.93 0.72 1.02 0.72", "#fffaf0", 0.035, 0.8) + line("M1 0.7V1.02", INK, 0.018, 0.5);
}
const barrel = (seed, hurt) => barrelTop(0.5, 0.5, 0.4, rng(seed), hurt);
const crate = (seed, hurt) => crateTop(0.5, 0.5, 0.78, 0, rng(seed), 0.5, hurt);

/* ---------- Liste ---------- */

const make = (draw) => (seed, hurt, a) => { cold = hurt === 2; try { return turned(a, () => draw(seed, hurt)); } finally { cold = false; } };
const P = (id, w, h, draw, extra = {}) => ({ id, w, h, harbor: true, make: make(draw), ...extra });
/** Objets de base de la bibliothèque, redessinés : même nom et même taille qu'avant. */
export const BASE_PROPS = [P("barrel", 1, 1, barrel, { round: true }), P("crate", 1, 1, crate), P("chest", 1, 1, chest), P("table", 2, 1, table), P("chair", 1, 1, chair), P("bed", 1, 2, bed), P("pillar", 1, 1, pillar), P("stairs", 1, 1, stairs)];
export const HOME_PROPS = [
  P("ilongtable", 3.4, 1.1, longTable), P("iround", 1.4, 1.4, roundTable, { round: true }), P("istool", 0.7, 0.7, stool, { round: true }), P("ibar", 4, 0.85, bar), P("ikegs", 2.4, 1.15, kegs),
  P("ihearth", 2.2, 1.6, hearth, { light: { x: 1.1, y: 0.85, r: 3.6 }, flame: { x: 1.1, y: 0.68, r: 0.36 } }), P("icauldron", 1, 1, cauldron, { round: true }), P("icandles", 0.7, 0.7, candelabra, { round: true, light: { x: 0.35, y: 0.35, r: 2.2 } }),
  P("ishelf", 2, 0.5, shelf), P("iwardrobe", 1.4, 0.68, wardrobe), P("idesk", 1.6, 0.85, desk), P("irug", 3, 2, rug), P("iworkbench", 2, 0.9, workbench), P("irack", 1.8, 0.7, rack),
  P("iforge", 2.9, 2.1, forge, { light: { x: 1.15, y: 1.05, r: 4 }, flame: { x: 1.15, y: 1.05, r: 0.3 } }), P("ialtar", 2.2, 1.05, altar, { light: { x: 1.1, y: 0.5, r: 2 } }), P("istatue", 2, 2, statue)
];
