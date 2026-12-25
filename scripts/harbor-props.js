/**
 * Objets du port, à taille réelle (en cases). Chacun existe en deux états : intact et abîmé (make(graine, true)).
 * L'avant d'un bateau, d'un étal ou d'une grue est en haut de son dessin.
 */
import { INK, f, rng, pick, mix, shade, noise, path, smooth, blob, hand, box, shape, line, disc, at, cast, turned, plank, crack, woodTone } from "./finish/ink.js";
import { up } from "./depth.js";

const IRON = "#3f3d42";
const z = (h, m = "wood") => ` data-z="${h}" data-m="${m}"`;
const planks = (x, y, w, h, n, r, o = {}) => { let out = ""; for (let k = 0; k < n; k++) out += plank(x, x + w, y + (k * h) / n, y + ((k + 1) * h) / n - 0.008, r, o); return out; };

export function barrelTop(x, y, q, r, hurt = false) {
  const c = woodTone(r), a = r() * 180;
  let staves = ""; for (let k = -2; k <= 2; k++) { const u = (k * q * 0.62) / 2.4, h = Math.sqrt(Math.max(0, (q * 0.72) ** 2 - u * u)); staves += `M${f(u)} ${f(-h)}V${f(h)}`; }
  return cast(smooth(blob(x, y, q, r, 0.01, 14)), 0.45, 0, 0.42) + disc(x, y, q, shade(c, -0.25), 0.045, z(0.65)) + disc(x, y, q * 0.9, "none", 0, ` stroke="#6b6460" stroke-width="${f(q * 0.13)}"`) + disc(x, y, q * 0.8, shade(c, 0.05), 0.026)
    + at(x, y, a, line(staves, INK, 0.018, 0.8) + (hurt ? shape(path(blob(q * 0.1, 0, q * 0.42, r, 0.4, 9)), "#140d0b", 0.025) : disc(q * 0.42, 0, 0.035, INK)))
    + line(`M${f(x - q * 0.62)} ${f(y - q * 0.38)}A${f(q * 0.75)} ${f(q * 0.75)} 0 0 1 ${f(x - q * 0.05)} ${f(y - q * 0.74)}`, "#fff0cf", 0.035, 0.45);
}
export function barrelSide(x, y, a, r, k = 1) {
  const c = woodTone(r), d = "M-0.46 -0.26Q0 -0.42 0.46 -0.26V0.26Q0 0.42 -0.46 0.26Z";
  return at(x, y, a, cast(d, 0.3, a, 0.42) + shape(d, c, 0.042, z("0.6~0.1")) + `<path d="M-0.46 0.05Q0 0.12 0.46 0.05V0.26Q0 0.42 -0.46 0.26Z" fill="#1a0f12" fill-opacity="0.35"/>` + line("M-0.45 -0.13Q0 -0.21 0.45 -0.13M-0.46 0Q0 0 0.46 0M-0.45 0.13Q0 0.21 0.45 0.13", INK, 0.018, 0.75) + line("M-0.3 -0.3Q-0.26 0 -0.3 0.3M0.3 -0.3Q0.34 0 0.3 0.3", INK, 0.085) + line("M-0.3 -0.29Q-0.26 0 -0.3 0.29M0.3 -0.29Q0.34 0 0.3 0.29", "#77706c", 0.045) + line("M-0.2 -0.27Q0 -0.31 0.2 -0.27", "#fff0cf", 0.035, 0.45), k);
}
export function crateTop(x, y, s, a, r, h = 0.6, hurt = false) {
  const c = shade(woodTone(r), 0.05), q = s / 2, b = path(hand(box(-q, -q, s, s), r, 0.01));
  let out = cast(b, h * 0.75, a, 0.42) + shape(b, shade(c, -0.3), 0.045, z(h)) + planks(-q * 0.8, -q * 0.8, s * 0.8, s * 0.8, 4, r, { tone: c, nails: false, z: "+-0.02" });
  if (hurt) out += shape(path(blob(q * 0.15, 0, q * 0.55, r, 0.4, 10)), "#120c0b", 0.025);
  else out += at(0, 0, 45, plank(-q * 1.08, q * 1.08, -s * 0.075, s * 0.075, r, { tone: shade(c, 0.1), nails: false, z: "+0.02" }));
  for (const [t, u] of [[0, -1], [90, -1], [0, 1], [90, 1]]) out += at(0, 0, t, plank(-q, q, u * q * 0.98 - (u > 0 ? s * 0.15 : 0), u * q * 0.98 + (u > 0 ? 0 : s * 0.15), r, { tone: shade(c, 0.12), z: "+0.03" }));
  return at(x, y, a, out);
}
/** Corde lovée ou fil : trait encré, torons clairs. */
const rope = (d, w = 0.06, c = "#b89f74") => line(d, INK, w + 0.035) + line(d, c, w) + `<path d="${d}" fill="none" stroke="#6b5636" stroke-width="${f(w)}" stroke-dasharray="0.022 0.05"/>`;
const coil = (x, y, q, r) => { let d = `M${f(x + q)} ${f(y)}`; for (let k = 1; k < 70; k++) { const a = k * 0.36, e = q * (1 - k / 95) * (0.96 + r() * 0.07); d += `L${f(x + Math.cos(a) * e)} ${f(y + Math.sin(a) * e)}`; } return cast(smooth(blob(x, y, q, r, 0.03)), 0.1, 0, 0.4) + up("+0.1", rope(d + `m${f(q * 0.7)} 0`, 0.062), "cloth"); };

const fish = (x, y, a, L, r) => { const c = pick(["#8ea2a8", "#a8b4b0", "#748c98", "#b08d78"], r); return at(x, y, a, `<path d="M${-L / 2} 0Q0 ${f(-L * 0.24)} ${f(L * 0.32)} 0L${f(L * 0.5)} ${f(-L * 0.13)}L${f(L * 0.44)} 0L${f(L * 0.5)} ${f(L * 0.13)}L${f(L * 0.32)} 0Q0 ${f(L * 0.24)} ${-L / 2} 0Z" fill="${c}" stroke="${INK}" stroke-width="0.018"/>` + line(`M${f(-L * 0.34)} ${f(-L * 0.05)}Q0 ${f(-L * 0.12)} ${f(L * 0.2)} ${f(-L * 0.03)}`, "#f4fbf6", 0.018, 0.7) + disc(-L * 0.35, L * 0.015, 0.012, INK)); };
const PRODUCE = [["#c0492f", "#d4683a"], ["#d9a23a", "#e8bd55"], ["#6f9140", "#8eab52"], ["#8c3a58", "#a44d6c"], ["#c97a34", "#dc9448"]];

/** Bac de marchandise : fruits, poissons ou pains. */
function tray(x, y, w, h, kind, r, hurt) {
  let out = shape(path(box(x, y, w, h)), "#4a3322", 0.035) + shape(path(box(x + 0.045, y + 0.045, w - 0.09, h - 0.09)), "#2a1b13", 0);
  if (kind === 5) for (let v = y + 0.11; v < y + h - 0.05; v += 0.105) { if (!hurt || r() < 0.6) out += fish(x + w / 2 + (r() - 0.5) * 0.05, v, (r() - 0.5) * 14 + (r() < 0.5 ? 180 : 0), w * 0.8, r); }
  else for (let v = y + 0.12; v < y + h - 0.06; v += 0.115) for (let u = x + 0.12; u < x + w - 0.06; u += 0.125) { if (hurt && r() < 0.4) continue; const px = u + (r() - 0.5) * 0.03, py = v + (r() - 0.5) * 0.03; out += disc(px, py, 0.066, pick(PRODUCE[kind], r), 0.018) + disc(px - 0.02, py - 0.022, 0.016, "#fff3d2"); }
  return out;
}

const CLOTH = [["#8e2f33", "#c9b48f"], ["#b98a34", "#cdb98f"], ["#3f7373", "#c6b792"], ["#6d3550", "#c4ab88"], ["#506b3d", "#c9bb93"], ["#3c5478", "#c8b895"]];
/** Étal : comptoir garni devant, toile tendue derrière. Abîmé : toile trouée et brûlée, poteau tombé, fruits répandus. */
function stall(seed, hurt) {
  const r = rng(seed), [c0, c1] = CLOTH[seed % CLOTH.length], kind = seed % 6, W = 3, plain = seed % 2;
  let out = cast(path(box(0.15, 0.35, 2.7, 0.75)), 0.45) + shape(path(box(0.15, 0.35, 2.7, 0.75)), "#5f4430", 0.045, z(0.6)) + planks(0.17, 0.37, 2.66, 0.7, 3, r, { z: 0.6 });
  if (hurt !== 2) for (let k = 0; k < 4; k++) if (!hurt || r() < 0.75) out += tray(0.24 + k * 0.65, 0.42 + (r() - 0.5) * 0.05, 0.58, 0.6, kind === 5 ? 5 : (kind + k) % 5, r, hurt);
  out += shape(path(box(0.1, 1.2, 2.8, 1.5)), "#1d1412", 0) + crateTop(0.8, 1.9, 0.62, 8, r, 0.5) + barrelTop(2.2, 1.95, 0.33, r);
  // Toile : lés qui pendent entre les poteaux, bord avant festonné.
  const n = 9, top = 2.75, front = 0.98, wave = (t) => Math.sin(t * Math.PI * 3) * 0.045, X = (k) => 0.02 + (k * (W - 0.04)) / n, burnt = Array.from({ length: hurt ? 3 : 0 }, () => ({ x: 0.5 + r() * 2, y: 1.35 + r() * 1.0, r: 0.24 + r() * 0.36 }));
  let cloth = "", folds = "", all = "";
  for (let k = 0; k < n; k++) {
    const a = X(k), b = X(k + 1), m = (a + b) / 2, d = `M${f(a)} ${f(top + wave(k / n))}L${f(b)} ${f(top + wave((k + 1) / n))}L${f(b)} ${f(front)}Q${f(m)} ${f(front - 0.2)} ${f(a)} ${f(front)}Z`;
    all += d; cloth += shape(d, shade(plain ? c0 : k % 2 ? c1 : c0, (noise(k * 0.8, 1, seed) - 0.5) * 0.3), 0.022);
  }
  for (let k = 0; k < 9; k++) { const x = 0.15 + r() * 2.7, t = r(); folds += `M${f(x)} ${f(top - 0.03)}Q${f(x + (r() - 0.5) * 0.3)} ${f(1.9)} ${f(x + (r() - 0.5) * 0.35)} ${f(front + 0.15 + t * 0.6)}`; }
  const id = `st${seed}${hurt ? "h" : ""}`, holes = burnt.map((b) => blob(b.x, b.y, b.r, r, 0.42, 13));
  const mask = hurt ? `<mask id="${id}" maskUnits="userSpaceOnUse" x="-1" y="-1" width="6" height="6"><rect x="-1" y="-1" width="6" height="6" fill="#fff"/>${holes.map((h) => `<path d="${path(h)}" fill="#000"/>`).join("")}</mask>` : "";
  out += mask + `<g${hurt ? ` mask="url(#${id})"` : ""}><g transform="translate(0 0)">${cast(all, 0.5, 0, 0.34)}</g>${shape(all, c0, 0.05, z("1.5~1.3", "cloth"))}${cloth}${line(folds, INK, 0.028, 0.35)}<g transform="translate(-0.03 0)">${line(folds, "#fff2d6", 0.026, 0.3)}</g>`
    + `<path d="M0.02 ${top - 0.4}H${W - 0.02}V${top}H0.02Z" fill="#0d0a18" fill-opacity="0.22"/>${(hurt === 2 ? [] : burnt).map((b) => `<circle cx="${f(b.x)}" cy="${f(b.y)}" r="${f(b.r * 1.9)}" fill="url(#cad-g-dark)"/>`).join("")}</g>`;
  for (const h of holes) out += line(path(h), "#100a09", 0.06) + line(path(h), "#7b4a22", 0.014, 0.7);
  for (const [x, y] of [[0.05, 1.02], [2.95, 1.02], [0.05, 2.72], [2.95, 2.72]]) out += disc(x, y, 0.075, "#8d6a47", 0.035, z(1.6)) + disc(x - 0.015, y - 0.015, 0.03, "#caa878");
  if (hurt === 1 || hurt === true) { for (let k = 0; k < 24; k++) { const x = 0.1 + r() * 2.8, y = -0.55 + r() * 0.85, q = PRODUCE[kind % 5]; out += kind === 5 && r() < 0.6 ? fish(x, y, r() * 360, 0.36, r) : disc(x + 0.03, y + 0.04, 0.065, "#0d0a18", 0, ` fill-opacity="0.4"`) + disc(x, y, 0.066, pick(q, r), 0.018) + disc(x - 0.02, y - 0.02, 0.016, "#fff3d2"); } out += at(1.2, -0.05, 24, plank(-0.9, 0.7, -0.05, 0.05, r, { ends: [0, 1] })); }
  return out;
}

/** Demi-largeur d'une coque : pointue à l'avant (t = 0), pleine au milieu, tableau à l'arrière (t = 1). */
const beam = (t, stern) => Math.sin(Math.min(1, t * 1.55 + 0.02) * Math.PI * 0.5) ** 0.85 * (t > 0.55 ? 1 - (1 - stern) * ((t - 0.55) / 0.45) ** 2 : 1);
const hull = (L, B, stern, k = 1, n = 26) => { const s = (v) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [v * B * k * beam(t, stern), L * (0.5 + (t - 0.5) * (k + (1 - k) * 0.55))]; }); return [...s(1), ...s(-1).reverse()]; };
const strakes = (L, B, stern, ks, n = 18) => ks.flatMap((k) => [k, -k]).map((k) => path(Array.from({ length: n + 1 }, (_, i) => { const t = 0.05 + (i / n) * 0.92; return [B * k * beam(t, stern), L * t]; }), false)).join("");

function rowboat(seed, hurt) {
  const r = rng(seed), L = 4, B = 0.78, c = pick(["#8d6a47", "#7a5a3b", "#99744d"], r), st = 0.62, trim = pick(["#7c3230", "#3d6266", "#b08a3e", "#5c4630"], r);
  let out = `<g transform="translate(1 0.05)">` + cast(smooth(hull(L, B, st)), 0.35, 0, 0.45) + shape(path(hull(L, B, st)), shade(c, -0.35), 0.06, z(0.35)) + shape(path(hull(L, B, st, 0.95)), trim, 0.022) + shape(path(hull(L, B, st, 0.87)), shade(c, 0.12), 0.035) + shape(path(hull(L, B, st, 0.76)), shade(c, -0.22), 0.03, z("+-0.25"));
  out += line(strakes(L, B, st, [0.62, 0.46, 0.3, 0.14]), INK, 0.018, 0.75) + `<g transform="translate(-0.025 0)">${line(strakes(L, B, st, [0.62, 0.46, 0.3]), "#ffe9c0", 0.018, 0.18)}</g>`;
  out += `<path d="${path([...hull(L, B, st, 0.76).slice(27, 53), ...hull(L, B, st, 0.5).slice(27, 53).reverse()])}" fill="#0d0a18" fill-opacity="0.4"/>`;
  let ribs = ""; for (let t = 0.2; t < 0.95; t += 0.105) { const w = B * 0.74 * beam(t, st); ribs += `M${f(-w)} ${f(L * t)}Q0 ${f(L * t + 0.08)} ${f(w)} ${f(L * t)}`; }
  out += line(ribs, INK, 0.075) + line(ribs, shade(c, -0.05), 0.042);
  for (const t of [0.34, 0.56, 0.82]) { const w = B * 0.8 * beam(t, st), gone = hurt && t === 0.56; out += `<path d="${path(box(-w + 0.04, L * t - 0.05, w * 2, 0.36))}" fill="#0d0a18" fill-opacity="0.4"/>` + (gone ? plank(-w, -w * 0.25, L * t - 0.15, L * t + 0.15, r, { ends: [0, 1] }) : plank(-w, w, L * t - 0.15, L * t + 0.15, r, { z: "+0.12" })); }
  const oar = (x, y, a) => at(x, y, a, cast("M-0.03 -1.3H0.03V1.2H-0.03Z", 0.12, a, 0.35) + shape("M-0.035 -1.05L-0.03 1.15H0.03L0.035 -1.05L0.11 -1.2V-1.62Q0 -1.74 -0.11 -1.62V-1.2Z", "#a98558", 0.03, z(0.45)) + line("M0 -1.6V-1.2", INK, 0.014, 0.7));
  out += oar(-0.28, 2.1, hurt ? 24 : 5) + (hurt ? "" : oar(0.3, 2.15, -6));
  if (hurt) { out += shape(path(blob(0.26, 2.72, 0.26, r, 0.4, 10)), "#122029", 0.035); for (let k = 0; k < 4; k++) out += crack(0.26, 2.72, r() * 6.28, 0.5, r, 0.035, 1); }
  else out += coil(-0.05, 3.55, 0.2, r);
  return out + disc(0, 0.33, 0.05, IRON, 0.025) + line("M-0.62 1.9L-0.66 3.1", "#fff0cf", 0.03, 0.4) + "</g>";
}

/** Cogue marchande : pont bordé, écoutille, châteaux avant et arrière, mât et voile. */
function cog(seed, hurt) {
  const r = rng(seed), L = 12, B = 2.05, st = 0.72, c = "#8a6644";
  let out = `<g transform="translate(2.75 0.8)">` + cast(smooth(hull(L, B, st)), 1.1, 0, 0.48) + shape(path(hull(L, B, st)), "#4d3726", 0.075, z(1.1)) + line(path(hull(L, B, st, 0.975)), "#7c5c3e", 0.05) + shape(path(hull(L, B, st, 0.95)), "#6d3a32", 0.03) + shape(path(hull(L, B, st, 0.915)), shade(c, 0.12), 0.04) + shape(path(hull(L, B, st, 0.86)), shade(c, -0.05), 0.04, z("+-0.5"));
  // Pont : bordés découpés planche à planche.
  const id = `cog${seed}${hurt ? "h" : ""}`, hits = hurt ? [{ x: 0.75, y: 7.5, r: 0.85 }, { x: -0.85, y: 3.7, r: 0.6 }] : [];
  let deck = "";
  for (let k = -9; k < 9; k++) for (let y = 0.4 - r() * 1.6; y < L; ) { const e = Math.min(L, y + 1.5 + r() * 1.4), x = k * 0.205; let parts = [[y, e, 0, 0]]; for (const h of hits) { const dx = Math.abs(x + 0.1 - h.x) / h.r; if (dx < 1) { const q = h.r * Math.sqrt(1 - dx * dx) * (0.7 + r() * 0.5); parts = parts.flatMap(([a, b, l, m]) => (h.y + q < a || h.y - q > b ? [[a, b, l, m]] : [[a, h.y - q, l, 1], [h.y + q, b, 1, m]])); } } for (const [a, b, l, m] of parts) deck += plank(a, b, -(x + 0.2), -x, r, { ends: [l, m], tone: shade(c, 0.08), burn: l || m ? 0.5 : 0, z: "+0" }); y = e + 0.01; }
  out += `<defs><clipPath id="${id}"><path d="${path(hull(L, B, st, 0.86))}"/></clipPath></defs><g clip-path="url(#${id})"><path data-z="+-0.5" d="${path(hull(L, B, st, 0.86))}" fill="#15100f"/>${hits.map((h) => { let b = ""; for (let k = -2; k <= 2; k++) b += at(h.x, h.y + k * 0.36, 0, plank(-h.r * 1.2, h.r * 1.2, -0.06, 0.06, r, { tone: "#33241b", nails: false, z: "+0.05" })); return b; }).join("")}<g transform="rotate(90)">${deck}</g>`
    + `<path d="${path([...hull(L, B, st, 0.87).slice(27, 53), ...hull(L, B, st, 0.87).slice(27, 53).map(([x, y]) => [x + 0.42, y + 0.3]).reverse()])}" fill="#0d0a18" fill-opacity="0.42"/></g>`;
  // Membrures du pavois.
  for (let t = 0.12; t < 0.97; t += 0.056) for (const s of [-1, 1]) { const w = B * 0.9 * beam(t, st); out += at(s * w, L * (0.5 + (t - 0.5) * 0.96), 0, shape(path(box(-0.09, -0.06, 0.18, 0.12)), "#a07b54", 0.024, z("+0.05"))); }
  // Châteaux : planchers en travers, garde-corps.
  const castle = (t0, t1, h) => { const P = (t, k) => B * k * beam(t, st), n = 10, side = (s, k) => Array.from({ length: n + 1 }, (_, i) => { const t = t0 + ((t1 - t0) * i) / n; return [s * P(t, k), L * t]; }), poly = [...side(1, 1.03), ...side(-1, 1.03).reverse()], cid = `${id}${Math.round(t0 * 100)}`; let b = ""; for (let y = L * t0; y < L * t1; y += 0.27) b += plank(-B * 1.1, B * 1.1, y, Math.min(L * t1, y + 0.262), r, { tone: shade(c, 0.18), z: h }); return cast(path(poly), 0.5, 0, 0.45) + `<defs><clipPath id="${cid}"><path d="${path(poly)}"/></clipPath></defs><g clip-path="url(#${cid})">${b}</g>` + line(path(poly), INK, 0.2) + line(path(poly), "#a47f57", 0.13) + line(path(poly), INK, 0.012) + poly.filter((_, i) => i % 3 === 0).map(([x, y]) => disc(x, y, 0.09, "#c19a6b", 0.028)).join(""); };
  out += castle(0.72, 0.995, 1.8) + castle(0.05, 0.215, 1.6);
  // Barre, écoutille à caillebotis, treuil, marchandises.
  out += at(0, 11.35, 0, plank(-0.06, 0.06, -1.1, 0.4, r, { nails: false, z: 2 })) + disc(0, 11.7, 0.12, IRON, 0.03);
  const hy = 7.0; if (!hurt) { out += cast(path(box(-0.62, hy - 0.62, 1.24, 1.24)), 0.2) + shape(path(box(-0.62, hy - 0.62, 1.24, 1.24)), "#9d7850", 0.045, z("+0.15")) + shape(path(box(-0.5, hy - 0.5, 1, 1)), "#130d0c", 0.03); let g = ""; for (let k = 1; k < 5; k++) g += `M${f(-0.5 + k * 0.2)} ${hy - 0.5}v1M-0.5 ${f(hy - 0.5 + k * 0.2)}h1`; out += line(g, INK, 0.09) + line(g, "#8d6a47", 0.055); }
  out += barrelTop(-1.25, 6.9, 0.32, r, hurt) + barrelTop(-1.35, 7.6, 0.32, r) + crateTop(1.2, 6.2, 0.66, 6, r, 0.6, hurt) + coil(-1.0, 3.15, 0.3, r) + (hurt ? barrelSide(-0.3, 8.1, 60, r, 0.8) : crateTop(1.25, 5.45, 0.55, -9, r, 0.6)) + coil(0.95, 9.6, 0.26, r);
  // Beaupré, mât, haubans, voile carguée (ou brûlée).
  out += at(0, 0.3, 0, cast("M-0.09 -1.05H0.09V1.3H-0.09Z", 0.5, 0, 0.35) + shape("M-0.08 -1.05H0.08L0.12 1.3H-0.12Z", "#94714b", 0.04, z(1.7)));
  const my = 5.0;
  let sh = ""; for (const s of [-1, 1]) for (const u of [-0.7, -0.1, 0.5, 1.1]) sh += `M${f(s * 0.12)} ${my}L${f(s * B * 0.96)} ${f(my + u + 0.5)}`;
  if (!hurt) {
    out += rope(sh, 0.028);
    const sail = [...Array.from({ length: 15 }, (_, i) => [-2.6 + (i * 5.2) / 14, my - 0.42 + Math.sin(i * 1.9) * 0.05]), ...Array.from({ length: 15 }, (_, i) => [2.6 - (i * 5.2) / 14, my + 0.24 + Math.sin(i * 2.3) * 0.09])];
    out += cast(smooth(sail), 1.3, 0, 0.36) + shape(smooth(sail), "#d2c19b", 0.05, z("3~2.7", "cloth"));
    let fo = ""; for (let i = 0; i < 26; i++) { const x = -2.5 + i * 0.2; fo += `M${f(x)} ${f(my - 0.38)}q${f((r() - 0.5) * 0.15)} 0.3 ${f((r() - 0.5) * 0.12)} 0.55`; } out += line(fo, INK, 0.022, 0.5);
    for (let i = 0; i < 7; i++) out += rope(`M${f(-2.3 + i * 0.77)} ${f(my - 0.46)}q0.05 0.4 0 0.74`, 0.045);
    out += shape(path(box(-2.85, my - 0.52, 5.7, 0.17)), "#7a5a3b", 0.045, z(3.1));
    out += disc(0, my, 0.34, "#5f452f", 0.05, z(3.4)) + disc(0, my, 0.25, "#a07b54", 0.03) + disc(-0.05, my - 0.05, 0.12, "#c6a273");
  } else {
    out += rope(sh.split("M").filter((_, i) => i % 3 === 1).map((q) => "M" + q).join(""), 0.028);
    let sp = ""; for (let k = 0; k < 18; k++) { const a = (k / 18) * 6.28, q = k % 2 ? 0.14 + r() * 0.06 : 0.27 + r() * 0.12; sp += `${k ? "L" : "M"}${f(Math.cos(a) * q)} ${f(my + Math.sin(a) * q)}`; }
    out += disc(0, my, 0.34, "#4d3726", 0.05, z(1.6)) + shape(sp + "Z", "#c79f6a", 0.03);
    for (let k = 0; k < 16; k++) out += at((r() - 0.5) * 2, my + (r() - 0.5) * 2, r() * 360, plank(-0.14, 0.14 + r() * 0.15, -0.025, 0.025, r, { ends: [1, 1], nails: false }));
  }
  return out + "</g>";
}

/** Mât abattu avec sa vergue et sa voile en lambeaux. */
function fallenmast(seed) {
  const r = rng(seed), sail = [[0.5, 2.0], [1.6, 1.75], [3.0, 1.9], [4.4, 1.7], [5.5, 2.1], [5.35, 3.1], [5.7, 4.0], [4.8, 4.7], [4.3, 4.2], [3.7, 5.2], [3.2, 4.6], [2.5, 4.9], [2.2, 4.1], [1.4, 4.5], [1.0, 3.6], [0.35, 3.1]], id = `fm${seed}`;
  const holes = [[1.7, 3.0, 0.4], [4.2, 3.2, 0.55], [3.0, 3.9, 0.3], [4.9, 2.5, 0.22]].map(([x, y, q]) => ({ x, y, q, p: blob(x, y, q, r, 0.4, 13) }));
  let fo = ""; for (let k = 0; k < 13; k++) { const x = 0.8 + k * 0.38; fo += `M${f(x)} 1.95Q${f(x + (r() - 0.5) * 0.7)} 3 ${f(x + (r() - 0.5) * 0.9)} ${f(3.3 + r() * 1.1)}`; }
  let out = `<mask id="${id}" maskUnits="userSpaceOnUse" x="-1" y="-1" width="9" height="12"><rect x="-1" y="-1" width="9" height="12" fill="#fff"/>${holes.map((h) => `<path d="${path(h.p)}" fill="#000"/>`).join("")}</mask>`;
  out += `<g mask="url(#${id})">${cast(smooth(sail), 0.25, 0, 0.42)}${shape(smooth(sail), "#c9b78f", 0.05, z("0.3~0.05", "cloth"))}${line(fo, "#6f5c40", 0.09, 0.35)}${line(fo, INK, 0.026, 0.55)}<g transform="translate(-0.07 0)">${line(fo, "#fff3d2", 0.05, 0.45)}</g>${line("M0.7 2.6Q3 2.3 5.4 2.7M0.9 3.4Q3 3.2 5.5 3.6", "#8a7450", 0.02, 0.7)}${holes.map((h) => `<circle cx="${h.x}" cy="${h.y}" r="${h.q * 2}" fill="url(#cad-g-dark)"/>`).join("")}</g>`;
  for (const h of holes) out += line(path(h.p), "#120b09", 0.07) + line(path(h.p), "#8a5426", 0.016, 0.8);
  out += at(3, 1.95, 2, cast(path(box(-2.9, -0.09, 5.8, 0.18)), 0.3, 2, 0.4) + shape(path(hand(box(-2.9, -0.09, 5.8, 0.18), r, 0.01)), "#7a5a3b", 0.045, z(0.5)) + line("M-2.8 -0.04H2.8", "#ffe9c0", 0.025, 0.4));
  const mast = "M2.85 0.1L3.1 0.05L3.27 9.0L3.36 9.5L3.2 9.32L3.12 9.75L3.02 9.3L2.88 9.66L2.75 9.05Z";
  out += cast(mast, 0.35, 0, 0.42) + shape(mast, "#94714b", 0.05, z("0.55~0.2")) + line("M2.92 0.4L2.86 8.9", "#ffe9c0", 0.05, 0.4) + line("M3.05 0.8L3.1 5M3 4L3.08 8.9M3.13 6L3.17 8.7", INK, 0.018, 0.6) + `<path d="M3.0 0.4L3.1 0.05L3.27 9.0H3.1Z" fill="#1a0f12" fill-opacity="0.35"/>`;
  for (const y of [1.0, 1.95, 4.6, 7.0]) out += rope(`M2.78 ${y}q0.2 0.08 0.4 0M2.78 ${y + 0.07}q0.2 0.08 0.4 0`, 0.045);
  return out + rope("M3 0.7Q1.2 0.6 0.4 1.5T-0.2 2.9M3.1 0.7Q4.6 0.4 5.7 1.2T6.1 3.1", 0.04);
}

/** Grue de quai : cage d'écureuil, flèche, palan et charge. */
function crane(seed, hurt) {
  const r = rng(seed);
  let out = cast(path(box(0.7, 3, 2.6, 2.6)), 0.8) + shape(path(box(0.7, 3, 2.6, 2.6)), "#4d3726", 0.06, z(0.4)) + planks(0.76, 3.06, 2.48, 2.48, 9, r, { z: 0.45 });
  // Roue vue par la tranche : jantes et lattes.
  out += cast(path(box(2.35, 3.2, 0.75, 2.2)), 0.8) + shape(path(box(2.35, 3.2, 0.75, 2.2)), "#33241b", 0.04, z("2~1")); for (let k = 0; k < 13; k++) out += at(2.725, 3.26 + k * 0.17, 0, hurt && k > 7 && k < 11 ? "" : plank(-0.34, 0.34, 0, 0.12, r, { nails: false, tone: shade("#97734e", 0.15 - Math.abs(k - 6) * 0.06), z: 2 }));
  out += at(2.37, 4.3, 90, plank(-1.15, 1.15, -0.06, 0.06, r, { z: 2 })) + at(3.08, 4.3, 90, plank(-1.15, 1.15, -0.06, 0.06, r, { z: 2 }));
  out += plank(1.2, 2.9, 4.2, 4.42, r, { tone: "#7a5a3b", z: 1.7 }) + shape(path(box(1.35, 4.12, 0.45, 0.38)), "#b89f74", 0.035) + line("M1.42 4.12v0.38M1.5 4.12v0.38M1.58 4.12v0.38M1.66 4.12v0.38M1.74 4.12v0.38", "#6b5636", 0.02);
  // Flèche double, croisillons.
  const L = hurt ? 2.6 : 4.4;
  out += cast(path([[1.3, 4.3], [1.45, 4.3 - L], [1.7, 4.3 - L], [1.85, 4.3]]), 1.8, 0, 0.36);
  let x = ""; for (let k = 0; k < L / 0.55 - 1; k++) x += `M${f(1.32 + k * 0.02)} ${f(4.0 - k * 0.55)}L${f(1.82 - k * 0.02)} ${f(3.45 - k * 0.55)}M${f(1.82 - k * 0.02)} ${f(4.0 - k * 0.55)}L${f(1.32 + k * 0.02)} ${f(3.45 - k * 0.55)}`;
  out += line(x, INK, 0.09) + line(x, "#8d6a47", 0.05);
  for (const s of [0, 0.42]) out += at(1.33 + s, 4.45, -90, plank(0, L + 0.15, -0.08, 0.08, r, { tone: "#a07b54", ends: [0, hurt ? 1 : 0], z: 3 }));
  if (!hurt) out += shape(path(box(1.28, -0.12, 0.6, 0.24)), "#6b4e35", 0.04, z(3)) + disc(1.58, 0, 0.13, IRON, 0.035) + rope("M1.58 0V4.2", 0.04) + rope("M1.58 0L2.0 0.42", 0.04) + crateTop(2.05, 0.55, 0.75, 14, r, 1.6) + rope("M1.72 0.2L2.4 0.88M2.4 0.22L1.7 0.9", 0.045);
  else out += rope("M1.6 4.2Q1.4 2.6 2.1 1.9T1.7 0.6T2.5 0.2", 0.045);
  return out + disc(1.58, 4.3, 0.17, IRON, 0.04, z(3));
}

function net(seed, hurt) {
  const r = rng(seed), b = blob(1.5, 1, 0.98, r, 0.16, 15, 0.82).map(([x, y]) => [1.5 + (x - 1.5) * 1.35, y]), id = `nt${seed}`;
  let g = "", fl = ""; for (let k = -14; k < 26; k++) { const w = () => (r() - 0.5) * 0.08; g += `M${f(k * 0.17)} ${f(-0.1)}Q${f(k * 0.17 + 0.6 + w())} ${f(1 + w())} ${f(k * 0.17 + 1.15)} 2.1M${f(k * 0.17 + 1.15)} -0.1Q${f(k * 0.17 + 0.55 + w())} ${f(1 + w())} ${f(k * 0.17)} 2.1`; }
  b.forEach(([x, y], k) => { if (k % 2) fl += disc(x, y, 0.085, "#b5713c", 0.026, z(0.1)) + disc(x - 0.02, y - 0.025, 0.025, "#f0c08a"); });
  let out = `<defs><clipPath id="${id}"><path d="${smooth(b)}"/></clipPath></defs>` + cast(smooth(b), 0.12, 0, 0.35) + `<path data-z="0.06~0.02" data-m="cloth" d="${smooth(b)}" fill="#5e513a" fill-opacity="0.55"/><g clip-path="url(#${id})">${line(g, INK, 0.036, 0.75)}${line(g, "#c4b083", 0.018)}</g>` + rope(smooth(b), 0.045) + fl;
  for (let k = 0; k < (hurt ? 4 : 2); k++) out += fish(0.9 + r() * 1.3, 0.7 + r() * 0.7, r() * 360, 0.4, r);
  return out;
}

function basket(seed, hurt) {
  const r = rng(seed); let w = ""; for (let k = 0; k < 22; k++) { const a = (k / 22) * 6.28; w += `M${f(0.5 + Math.cos(a) * 0.31)} ${f(0.5 + Math.sin(a) * 0.31)}L${f(0.5 + Math.cos(a + 0.12) * 0.4)} ${f(0.5 + Math.sin(a + 0.12) * 0.4)}`; }
  let out = cast(smooth(blob(0.5, 0.5, 0.41, r, 0.01)), 0.3) + disc(0.5, 0.5, 0.41, "#b08d58", 0.045, z(0.4)) + line(w, INK, 0.026, 0.85) + disc(0.5, 0.5, 0.31, "#2a1c13", 0.03);
  for (let k = 0; k < 9; k++) { const a = r() * 6.28, d = r() * 0.14; out += seed % 2 ? fish(0.5 + Math.cos(a) * d, 0.5 + Math.sin(a) * d, r() * 360, 0.36, r) : disc(0.5 + Math.cos(k * 0.8) * 0.18 * (k ? 1 : 0), 0.5 + Math.sin(k * 0.8) * 0.18 * (k ? 1 : 0), 0.08, pick(PRODUCE[seed % 5], r), 0.02); }
  if (hurt) for (let k = 0; k < 6; k++) out += fish(0.5 + (r() - 0.3) * 1.5, 0.5 + (r() - 0.2) * 1.4, r() * 360, 0.36, r);
  return out;
}

function sacks(seed, hurt) {
  const r = rng(seed); let out = "";
  for (const [x, y, a] of [[0.5, 0.6, 20], [1.2, 0.5, -12], [0.9, 1.1, 70], [0.85, 0.72, 5]]) { const c = pick(["#b7a077", "#a99069", "#c2ad86"], r), d = "M-0.36 -0.2Q0 -0.32 0.32 -0.2Q0.44 0 0.32 0.21Q0 0.31 -0.36 0.2Q-0.44 0 -0.36 -0.2Z"; out += at(x, y, a, cast(d, 0.25, a, 0.42) + shape(d, c, 0.042, z("+0.35~0.1", "cloth")) + line("M-0.28 0.05Q0 0.14 0.26 0.04M-0.2 -0.1Q-0.05 -0.03 0.05 -0.12", INK, 0.018, 0.5) + `<path d="M-0.36 0.08Q0 0.18 0.36 0.06Q0.36 0.2 0.3 0.21Q0 0.3 -0.36 0.2Z" fill="#1a0f12" fill-opacity="0.25"/>` + shape("M0.32 -0.09L0.5 -0.15L0.47 0L0.5 0.14L0.32 0.09Z", shade(c, 0.1), 0.03) + line("M0.33 -0.1V0.1", "#5b4226", 0.045)); }
  if (hurt) { let g = ""; for (let k = 0; k < 90; k++) { const a = 0.6 + r() * 1.6, d = r() * 0.95; g += `M${f(1 + Math.cos(a) * d)} ${f(1.15 + Math.sin(a) * d)}h0.012`; } out = `<path d="${smooth(blob(1.0, 1.55, 0.42, r, 0.3))}" fill="#d9bf7e" fill-opacity="0.75"/>` + line(g, "#7d5f2c", 0.05) + line(g, "#ecd592", 0.032) + out; }
  return out;
}

function cart(seed, hurt) {
  const r = rng(seed), wheel = (x, y, a) => at(x, y, a, cast(path(box(-0.09, -0.5, 0.18, 1)), 0.4, a, 0.4) + shape(path(box(-0.09, -0.5, 0.18, 1)), "#5f452f", 0.04, z(0.9)) + line("M-0.09 -0.3H0.09M-0.09 0H0.09M-0.09 0.3H0.09", INK, 0.02) + line("M-0.05 -0.45V0.45", "#ffe9c0", 0.022, 0.4));
  const lying = (x, y) => { let s = ""; for (let k = 0; k < 8; k++) s += `M${x} ${y}L${f(x + Math.cos(k * 0.785) * 0.4)} ${f(y + Math.sin(k * 0.785) * 0.4)}`; return cast(smooth(blob(x, y, 0.5, r, 0)), 0.12, 0, 0.35) + line(s, INK, 0.095) + line(s, "#94714b", 0.05) + disc(x, y, 0.45, "none", 0, ` stroke="${INK}" stroke-width="0.17"`) + disc(x, y, 0.45, "none", 0, ` stroke="#7a5a3b" stroke-width="0.1"`) + disc(x, y, 0.12, "#5f452f", 0.035); };
  let out = at(0.45, 0.1, 90, plank(0, 1.6, -0.05, 0.05, r, { z: 0.6 })) + at(1.55, 0.1, 90, plank(0, 1.6, -0.05, 0.05, r, { ends: [hurt ? 1 : 0, 0], z: 0.6 }));
  out += wheel(0.16, 2.3, 0) + (hurt ? lying(2.45, 2.9) : wheel(1.84, 2.3, 0)) + cast(path(box(0.3, 1.4, 1.4, 1.75)), 0.55) + shape(path(box(0.3, 1.4, 1.4, 1.75)), "#5f452f", 0.05, z(0.6));
  for (let k = 0; k < 6; k++) if (!hurt || k !== 3) out += at(0.38 + k * 0.215, 1.45, 90, plank(0, 1.62, -0.205, -0.005, r, { z: 0.55, ends: [0, hurt && k === 4 ? 1 : 0] }));
  out += plank(0.26, 1.74, 1.34, 1.46, r, { z: 0.8 }) + plank(0.26, 1.74, 3.08, 3.2, r, { z: 0.8 });
  return out + (hurt ? barrelSide(1.3, 3.75, 35, r, 0.9) + barrelTop(0.72, 2.0, 0.3, r, true) : barrelTop(0.7, 1.9, 0.3, r) + barrelTop(1.32, 1.95, 0.3, r) + sacks(seed + 3).replace(/^/, `<g transform="translate(0.28 2.05) scale(0.72)">`) + "</g>");
}

const crates = (seed, hurt) => { const r = rng(seed); return crateTop(0.62, 0.6, 0.98, 4, r, 0.7) + crateTop(1.55, 0.72, 0.78, -11, r, 0.6, hurt) + crateTop(0.7, 1.6, 0.82, 9, r, 0.6) + (hurt ? barrelSide(1.65, 1.62, -30, r, 0.85) : barrelTop(1.55, 1.62, 0.37, r)) + crateTop(0.68, 0.68, 0.62, 24, r, 1.2); };
const barrels = (seed, hurt) => { const r = rng(seed); return barrelTop(0.48, 0.5, 0.4, r) + barrelTop(1.32, 0.45, 0.38, r, hurt) + (hurt ? barrelSide(1.1, 1.38, 18, r) : barrelTop(0.88, 1.2, 0.4, r)); };

function bollard(seed) {
  const r = rng(seed);
  return disc(0.5, 0.5, 0.31, "#7d6f5e", 0.035, z(0.08, "stone")) + cast(smooth(blob(0.5, 0.5, 0.2, r, 0.01)), 0.45) + disc(0.5, 0.5, 0.21, "#2b2a2f", 0.045, z(0.55, "metal")) + disc(0.5, 0.5, 0.145, "#55535b", 0.02) + `<path d="M0.4 0.47a0.12 0.12 0 0 1 0.1 -0.08" fill="none" stroke="#c5c4cc" stroke-width="0.035" stroke-linecap="round"/>` + rope(`M0.27 0.5A0.23 0.23 0 1 0 0.73 0.5A0.23 0.23 0 1 0 0.27 0.5`, 0.05);
}
function lamp(seed, hurt) {
  const r = rng(seed), body = (lit) => shape(path(box(-0.15, -0.15, 0.3, 0.3)), "#2b2a2f", 0.04, z(1.8, "metal")) + shape(path(box(-0.095, -0.095, 0.19, 0.19)), lit ? "#ffd678" : "#3d4348", 0.02) + (lit ? disc(0, 0, 0.055, "#fff6cf") : "") + line("M-0.15 -0.15L0.15 0.15M0.15 -0.15L-0.15 0.15", "#1b1a1e", 0.028);
  const base = disc(0.5, 0.5, 0.17, "#4a484f", 0.04, z(0.2, "metal"));
  if (!hurt) return base + cast("M0.45 0.45H0.55V0.55H0.45Z", 1.5, 0, 0.4, 0.05) + at(0.5, 0.5, 45, body(true));
  return base + at(0.5, 0.5, 30 + r() * 300, cast(path(box(0, -0.05, 1.5, 0.1)), 0.1, 0, 0.35) + shape(path(box(0.03, -0.05, 1.5, 0.1)), "#3f3d42", 0.035, z(0.15, "metal")) + line("M0.1 -0.02H1.45", "#a3a0a8", 0.02, 0.6) + at(1.68, 0, 8, body(false)) + Array.from({ length: 9 }, () => shape(path(blob(1.8 + (r() - 0.4) * 0.6, (r() - 0.5) * 0.7, 0.035, r, 0.5, 4)), "#bcd0cf", 0.012)).join(""));
}
function anchor() {
  const d = "M0.63 0.42H0.77V1.55Q1.1 1.5 1.18 1.12L1.02 1.18L1.24 0.86L1.38 1.24L1.27 1.18Q1.15 1.78 0.7 1.86Q0.25 1.78 0.13 1.18L0.02 1.24L0.16 0.86L0.38 1.18L0.22 1.12Q0.3 1.5 0.63 1.55Z";
  return cast(d, 0.12) + shape(d, "#4b4a51", 0.045, z("0.18~0.06", "metal")) + line("M0.67 0.5V1.6Q0.35 1.6 0.22 1.3", "#b0aeb8", 0.026, 0.7) + at(0.7, 0.55, 90, plank(-0.05, 0.08, -0.45, 0.45, rng(3), { nails: false, tone: "#7a5a3b", z: 0.2 })) + disc(0.7, 0.28, 0.12, "none", 0, ` stroke="${INK}" stroke-width="0.1"`) + disc(0.7, 0.28, 0.12, "none", 0, ` stroke="#6b6972" stroke-width="0.05"`) + rope("M0.7 0.18Q1.1 -0.1 1.35 0.25T0.95 0.6", 0.05);
}
function sword() { const b = "M0.17 0.1L0.25 -0.02L0.33 0.1V1.05H0.17Z"; return cast(b, 0.05, 0, 0.4) + shape(b, "#aeb4bb", 0.032, z(0.05, "metal")) + `<path d="M0.25 0V1.05H0.33V0.1Z" fill="#5f656f"/>` + shape("M0.02 1.03H0.48V1.13H0.02Z", "#8f7238", 0.03) + shape("M0.21 1.13H0.29V1.42H0.21Z", "#4c2f22", 0.028) + disc(0.25, 1.47, 0.055, "#b4924a", 0.026); }
function spear(seed, hurt) { const r = rng(seed); return at(0.25, 0.3, 90, plank(0.15, hurt ? 1.5 : 2.6, -0.03, 0.03, r, { nails: false, ends: [0, hurt ? 1 : 0], z: 0.05 })) + shape("M0.25 -0.05L0.35 0.28L0.29 0.5H0.21L0.15 0.28Z", "#a7adb5", 0.032, z(0.06, "metal")) + `<path d="M0.25 0V0.48H0.29L0.35 0.28Z" fill="#5f656f"/>`; }
function shield(seed, hurt) {
  const r = rng(seed), [a, b] = CLOTH[seed % CLOTH.length]; let out = cast(smooth(blob(0.5, 0.5, 0.42, r, 0.01)), 0.12) + disc(0.5, 0.5, 0.42, "#55535b", 0.045, z("0.16~0.05", "metal")) + disc(0.5, 0.5, 0.35, a, 0.025) + `<path d="M0.5 0.5V0.15A0.35 0.35 0 0 1 0.85 0.5ZM0.5 0.5V0.85A0.35 0.35 0 0 1 0.15 0.5Z" fill="${b}"/>` + line("M0.5 0.15V0.85M0.15 0.5H0.85", INK, 0.018, 0.7) + disc(0.5, 0.5, 0.1, "#8b8992", 0.03) + disc(0.47, 0.47, 0.03, "#e6e4ea");
  if (hurt) out += crack(0.62, 0.2, 1.2, 0.55, r, 0.05, 1) + line("M0.25 0.62L0.42 0.72M0.66 0.6L0.78 0.72", "#17100e", 0.025);
  return out;
}
function helmet(seed) { const r = rng(seed); return cast(smooth(blob(0.3, 0.3, 0.2, r, 0.02)), 0.14) + `<ellipse cx="0.3" cy="0.3" rx="0.24" ry="0.2" fill="#55565e" stroke="${INK}" stroke-width="0.035"${z("0.22~0.08", "metal")}/><ellipse cx="0.29" cy="0.28" rx="0.16" ry="0.13" fill="#868893" stroke="${INK}" stroke-width="0.018"/>` + line("M0.3 0.11V0.49", INK, 0.022, 0.7) + line("M0.2 0.23Q0.24 0.18 0.3 0.18", "#f0f0f4", 0.03, 0.8); }
function planter(seed, hurt) {
  const r = rng(seed); let out = cast(path(box(0.08, 0.1, 0.84, 2)), 0.35) + shape(path(hand(box(0.08, 0.1, 0.84, 2), r, 0.012)), "#a99677", 0.045, z(0.4, "stone")) + line("M0.13 2.05V0.15H0.87", "#fff3d6", 0.025, 0.5) + shape(path(box(0.22, 0.24, 0.56, 1.72)), "#33261a", 0.03);
  for (let k = 0; k < 70; k++) { const x = 0.24 + r() * 0.52, y = 0.28 + r() * 1.64, a = r() * 6.28, l = 0.07 + r() * 0.07, g = hurt ? mix(pick(["#4d6a34", "#5f7d3c", "#3e5a30"], r), "#2a2018", r() * 0.8) : pick(["#4d6a34", "#5f7d3c", "#3e5a30", "#7a9648"], r), P = (u, v) => `${f(x + Math.cos(a) * u - Math.sin(a) * v)} ${f(y + Math.sin(a) * u + Math.cos(a) * v)}`; out += `<path d="M${P(-l, 0)}Q${P(0, l * 0.75)} ${P(l, 0)}Q${P(0, -l * 0.75)} ${P(-l, 0)}Z" fill="${g}" stroke="#18200f" stroke-width="0.014"/>`; }
  if (!hurt) for (let k = 0; k < 9; k++) { const x = 0.28 + r() * 0.44, y = 0.32 + r() * 1.55; for (let i = 0; i < 5; i++) out += disc(x + Math.cos(i * 1.257) * 0.034, y + Math.sin(i * 1.257) * 0.034, 0.024, seed % 2 ? "#cf6d62" : "#e3c25e", 0.007); out += disc(x, y, 0.015, "#fff0b8"); }
  return out;
}
function doorstep(seed) { const r = rng(seed); let out = ""; for (const [q, c] of [[1.45, "#94815f"], [1.1, "#ab9674"], [0.76, "#bfab87"]]) { const d = path(Array.from({ length: 25 }, (_, k) => { const a = Math.PI * (1 + k / 24); return [1.5 + Math.cos(a) * q, 1.7 + Math.sin(a) * q * 0.95]; })); out += cast(d, 0.12, 0, 0.35) + shape(d, c, 0.042, z(f(0.45 - q * 0.25), "stone")); let j = ""; for (let k = 1; k < 7; k++) { const a = Math.PI + (k / 7) * Math.PI + (r() - 0.5) * 0.12; j += `M${f(1.5 + Math.cos(a) * q)} ${f(1.7 + Math.sin(a) * q * 0.95)}L${f(1.5 + Math.cos(a) * (q - 0.34))} ${f(1.7 + Math.sin(a) * (q - 0.34) * 0.95)}`; } out += line(j, INK, 0.02, 0.8); } return out; }
function debris(seed) { const r = rng(seed); let out = ""; for (let k = 0; k < 7; k++) { const L = 0.3 + r() * 0.75; out += at(1 + (r() - 0.5) * 1.5, 1 + (r() - 0.5) * 1.5, r() * 360, cast(path(box(-L / 2, -0.06, L, 0.12)), 0.08, 0, 0.3) + plank(-L / 2, L / 2, -0.06, 0.07, r, { ends: [r() < 0.6 ? 1 : 0, 1], burn: r() * 0.6 })); } return out; }
function ropecoil(seed) { return coil(0.5, 0.5, 0.4, rng(seed)); }

const P = (id, w, h, make, extra = {}) => ({ id, w, h, make: (seed, hurt, a) => turned(a, () => make(seed, hurt)), harbor: true, ...extra });
export const HARBOR_PROPS = [
  P("hstall", 3, 2.8, stall), P("hrowboat", 2, 4.1, rowboat), P("hcog", 5.5, 13, cog), P("hmast", 6, 10, fallenmast), P("hcrane", 4, 6, crane),
  P("hcrates", 2, 2.1, crates), P("hbarrels", 1.8, 1.8, barrels), P("hsacks", 1.7, 1.6, sacks), P("hbasket", 1, 1, basket, { round: true }), P("hnet", 3, 2, net), P("hcart", 2, 3.4, cart),
  P("hbollard", 1, 1, bollard, { round: true }), P("hlamp", 1, 1, lamp, { round: true }), P("hanchor", 1.4, 1.9, anchor), P("hsword", 0.5, 1.5, sword), P("hspear", 0.5, 3, spear), P("hshield", 1, 1, shield, { round: true }), P("hhelmet", 0.6, 0.6, helmet, { round: true }),
  P("hplanter", 1, 2.2, planter), P("hstep", 3, 1.7, doorstep), P("hdebris", 2, 2, debris), P("hrope", 1, 1, ropecoil, { round: true })
];
