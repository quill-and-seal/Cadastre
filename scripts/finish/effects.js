/** Traces et effets : impacts, sang, suie, feu, fumée, et l'éclairage final de la carte. */
import { INK, f, rng, pick, mix, noise, path, smooth, blob, shape, line, disc, crack, rubble } from "./ink.js";
import { PAINT } from "./sea.js";

export function impact({ x, y, r: R, seed = 1, wood = false }) {
  const r = rng(seed);
  let out = "";
  for (let k = 0, n = 9; k < n; k++) out += crack(x + Math.cos((k / n) * 6.28) * R * 0.7, y + Math.sin((k / n) * 6.28) * R * 0.7, (k / n) * 6.28 + (r() - 0.5) * 0.5, R * (0.7 + r() * 0.9), r, 0.055, 2);
  const s = r() * 1e6, ring = (q, ox = 0, oy = 0) => smooth(blob(x + ox, y + oy, R * q, rng(s), 0.17, 15));
  out += `<path data-z="-0.35~0" data-m="earth" d="${ring(0.86)}" fill="#5a432c" stroke="${INK}" stroke-width="0.03"/><path d="${ring(0.7, 0.04, 0.05)}" fill="#80623f"/><path d="${ring(0.6, -0.06, -0.07)}" fill="#523c27"/><path d="${ring(0.36, -0.05, -0.05)}" fill="#352418"/>`;
  let ray = ""; for (let k = 0; k < 26; k++) { const a = r() * 6.28, a0 = R * (0.3 + r() * 0.2), a1 = R * (0.6 + r() * 0.24); ray += `M${f(x + Math.cos(a) * a0)} ${f(y + Math.sin(a) * a0)}L${f(x + Math.cos(a + 0.06) * a1)} ${f(y + Math.sin(a + 0.06) * a1)}`; }
  out += line(ray, "#1d120c", 0.025, 0.6);
  const tones = wood ? ["#7a5a3b", "#97734e", "#5e442d"] : ["#b59d7b", "#9b8565", "#c4ae8b", "#7d6a52"];
  return out + rubble(x, y, R * 0.75, 14, r, tones) + rubble(x, y, R * 1.7, 26, r, tones);
}

const BLOOD = ["#560d12", "#390a0e"];
/** Flaque : bord net, cœur sombre, reflet, gouttes projetées. */
export function pool({ x, y, r: R, seed = 1, dir = null }) {
  const r = rng(seed), b = blob(x, y, R, r, 0.34, 15, 0.85);
  let drops = "";
  for (let k = 0; k < 26 * Math.sqrt(R) + 8; k++) { const a = dir == null ? r() * 6.28 : dir + (r() - 0.5) * 1.3, d = R * (1 + r() * r() * 2.2), s = 0.016 + r() * r() * 0.1 * Math.min(1.2, R + 0.4), px = x + Math.cos(a) * d, py = y + Math.sin(a) * d, c = Math.cos(a), t = Math.sin(a); drops += smooth([[px + c * s * 2.1, py + t * s * 2.1], [px - t * s, py + c * s], [px - c * s, py - t * s], [px + t * s, py - c * s]]); }
  return `<path d="${smooth(b)}${drops}" fill="${BLOOD[0]}" fill-opacity="0.93" stroke="#28060a" stroke-width="0.022"/><path d="${smooth(b.map(([u, v]) => [x + (u - x) * 0.66 + 0.03, y + (v - y) * 0.66 + 0.03]))}" fill="${BLOOD[1]}" fill-opacity="0.8"/>`
    + `<path d="${smooth([[x - R * 0.55, y - R * 0.18], [x - R * 0.2, y - R * 0.52], [x + R * 0.2, y - R * 0.5], [x - R * 0.12, y - R * 0.34]])}" fill="#c8504a" fill-opacity="0.5"/>`;
}
/** Traînée d'un corps : une bande frottée, déchirée en filets, plus chargée au début, avec des gouttes sur les côtés. */
export function drag({ pts, w = 0.5, seed = 1 }) {
  const r = rng(seed), seg = [];
  const cat = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
  for (let k = 0; k < pts.length - 1; k++) { const P = [pts[Math.max(0, k - 1)], pts[k], pts[k + 1], pts[Math.min(pts.length - 1, k + 2)]], n = Math.ceil(Math.hypot(P[2][0] - P[1][0], P[2][1] - P[1][1]) / 0.09); for (let i = 0; i < n; i++) seg.push([0, 1].map((q) => cat(...P.map((p) => p[q]), i / n))); }
  const N = seg.length, nrm = seg.map((p, k) => { const a = seg[Math.max(0, k - 1)], b = seg[Math.min(N - 1, k + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; });
  let a = "", b = "", d = "";
  const strip = (o, th, i, e) => { const up = [], dn = []; for (let k = i; k <= e; k++) { const q = Math.sin(((k - i) / Math.max(1, e - i)) * Math.PI) ** 0.5 * th * (0.65 + noise(k * 0.35, o * 9, seed) * 0.8), u = o + (noise(k * 0.12, 2, seed) - 0.5) * 0.16; up.push([seg[k][0] + nrm[k][0] * (u + q), seg[k][1] + nrm[k][1] * (u + q)]); dn.unshift([seg[k][0] + nrm[k][0] * (u - q), seg[k][1] + nrm[k][1] * (u - q)]); } return up.length > 3 ? smooth([...up, ...dn]) : ""; };
  for (let j = 0; j < 6; j++) { const o = (j / 5 - 0.5) * w * 0.8; for (let i = Math.floor(r() * 4); i < N - 4;) { const fade = 1 - i / N, n = Math.round((5 + r() * 22) * (0.45 + fade)), e = Math.min(N - 1, i + n); a += strip(o, w * (0.05 + r() * 0.1) * (0.5 + fade * 0.7), i, e); if (r() < 0.5) b += strip(o + 0.02, w * 0.045, i + 1, e); i = e + Math.floor(r() * 12 * (1.25 - fade)); } }
  for (let k = 0; k < N * 0.7; k++) { const i = Math.floor(r() * r() * N), o = (r() < 0.5 ? -1 : 1) * w * (0.5 + r() * r() * 0.9), s = 0.012 + r() * r() * 0.05; d += smooth(blob(seg[i][0] + nrm[i][0] * o, seg[i][1] + nrm[i][1] * o, s, r, 0.3, 6)); }
  return `<path d="${a}${d}" fill="${BLOOD[0]}" fill-opacity="0.8"/><path d="${b}" fill="#2f060a" fill-opacity="0.75"/>`;
}

const tongue = (x, y, L, w, a, r) => {
  const c = Math.cos(a), s = Math.sin(a), k = (r() < 0.5 ? -1 : 1) * (0.35 + r() * 0.5), P = (u, v) => [x + (c * u - s * v) * 1, y + s * u + c * v];
  const [p0, p1, p2, p3, p4, p5, p6] = [P(-w * 0.55, 0), P(-w * 0.2, w), P(L * 0.4, w * (0.75 + k)), P(L, w * k * 1.6), P(L * 0.45, -w * (0.55 - k)), P(-w * 0.2, -w), P(L * 0.72, w * (0.5 + k))];
  const t = (q) => `${f(q[0])} ${f(q[1])}`;
  return `M${t(p0)}C${t(p1)} ${t(p1)} ${t(p2)}Q${t(p6)} ${t(p3)}Q${t(p4)} ${t(p5)}Q${t(P(-w * 0.6, -w * 0.5))} ${t(p0)}Z`;
};
/** Foyer : langues de feu couchées par le vent, du rouge encré au cœur jaune, braises et étincelles. */
export function fire({ x, y, r: R, a = -0.9, seed = 1 }) {
  const r = rng(seed), n = Math.round(3 + R * 8), layers = ["", "", "", ""];
  for (let k = 0; k < n; k++) {
    const t = r() * 6.28, d = R * Math.sqrt(r()) * 0.75, px = x + Math.cos(t) * d, py = y + Math.sin(t) * d * 0.8, L = R * (0.55 + r() * r() * 1.5) + 0.12, w = 0.05 + R * (0.12 + r() * 0.13), b = a + (r() - 0.5) * 1.1, s = Math.floor(r() * 1e9);
    [1, 0.78, 0.52, 0.27].forEach((q, i) => { layers[i] += tongue(px + Math.cos(b) * L * i * 0.02, py, L * q, w * q, b, rng(s)); });
  }
  // Corps du foyer : les langues sortent d'une même masse.
  [0.62, 0.48, 0.32, 0.16].forEach((q, i) => { layers[i] += smooth(blob(x, y + R * 0.05, R * q, rng(seed + 5), 0.28, 11, 0.75).reverse()); });
  let sparks = ""; for (let k = 0; k < 10 + R * 14; k++) { const q = R * (0.6 + r() * 1.9), b = a + (r() - 0.5) * 1.6; sparks += disc(x + Math.cos(b) * q, y + Math.sin(b) * q, 0.012 + r() * 0.03, pick(["#ffd060", "#ff8a24", "#ffe9a8"], r)); }
  return `<path d="${layers[0]}" fill="#b22f0b" stroke="#5a1206" stroke-width="0.035" stroke-linejoin="round"/><path d="${layers[1]}" fill="#e8611a"/><path d="${layers[2]}" fill="#fb9d28"/><path d="${layers[3]}" fill="#ffe27a"/>` + sparks;
}

const reg = (map) => `x="-3" y="-3" width="${map.width + 6}" height="${map.height + 6}"`;

/** Filtres et dégradés communs, une fois par carte. */
export const effectDefs = (p) => `<defs>`
  + `<filter id="${p}-soot" filterUnits="objectBoundingBox" color-interpolation-filters="sRGB" primitiveUnits="userSpaceOnUse" x="-0.6" y="-0.6" width="2.2" height="2.2"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="4" seed="3" result="n"/><feGaussianBlur in="SourceGraphic" stdDeviation="0.24"/><feDisplacementMap in2="n" scale="1.5" xChannelSelector="R" yChannelSelector="G"/></filter>`
  + `<filter id="${p}-smoke" filterUnits="objectBoundingBox" color-interpolation-filters="sRGB" primitiveUnits="userSpaceOnUse" x="-0.4" y="-0.4" width="1.8" height="1.8"><feTurbulence type="fractalNoise" baseFrequency="0.32" numOctaves="5" seed="8" result="n"/><feGaussianBlur in="SourceGraphic" stdDeviation="0.2"/><feDisplacementMap in2="n" scale="2.7" xChannelSelector="R" yChannelSelector="G"/><feGaussianBlur stdDeviation="0.05"/></filter>`
  + [["warm", "#ffb050", "#ff7a20"], ["lamp", "#ffd890", "#ffa040"], ["dark", "#070608", "#070608"], ["puff", "#8f8a8c", "#5b565c"], ["pufd", "#3b3439", "#262128"]].map(([k, a, b]) => `<radialGradient id="${p}-g-${k}"><stop offset="0" stop-color="${a}"/><stop offset="0.45" stop-color="${b}" stop-opacity="${k[0] === "p" ? 0.8 : k === "dark" ? 0.72 : 0.5}"/><stop offset="1" stop-color="${b}" stop-opacity="0"/></radialGradient>`).join("") + `</defs>`;

/** Usure des sols : grandes nappes de crasse et de poussière claire, qui cassent la régularité des pavés. */
export function grime(map, p) {
  const w = (id, freq, seed, c, gain, t) => `<filter id="${p}-gr${id}" ${PAINT} ${reg(map)}><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="5" seed="${seed}"/><feColorMatrix values="0 0 0 0 ${c[0]} 0 0 0 0 ${c[1]} 0 0 0 0 ${c[2]} ${gain} 0 0 0 ${t}"/><feComposite in2="SourceGraphic" operator="in"/></filter>`;
  const sea = map.finish.sea?.area, d = `M0 0H${map.width}V${map.height}H0Z${sea ? path(sea) : ""}`;
  return `<defs>${w(1, 0.22, 31, [0.16, 0.1, 0.08], 4.5, -2.35)}${w(2, 0.3, 47, [0.95, 0.84, 0.64], 4.5, -2.6)}</defs><path d="${d}" fill-rule="evenodd" filter="url(#${p}-gr1)" opacity="0.4"/><path d="${d}" fill-rule="evenodd" filter="url(#${p}-gr2)" opacity="0.22"/>`;
}

export const soot = (list, p) => list.map((s) => `<circle cx="${f(s.x)}" cy="${f(s.y)}" r="${f(s.r)}" fill="url(#${p}-g-dark)" filter="url(#${p}-soot)" opacity="0.92"/>`).join("");

/** Panaches : la fumée naît au foyer, monte et s'étale sous le vent. */
export function smoke(list, p) {
  let out = "";
  for (const s of list) {
    let dark = "", pale = "";
    const r = rng(s.seed ?? 1), n = Math.round(s.len * 3.2), a = s.a ?? -0.9;
    for (let k = 0; k < n; k++) { const t = k / n, d = t * s.len, q = s.r * (0.55 + t * 1.9), b = a + Math.sin(t * 4 + r() * 0.6) * 0.22; const c = (key, ox, oy, z, o) => `<circle cx="${f(s.x + Math.cos(b) * d + ox + (r() - 0.5) * q * 0.7)}" cy="${f(s.y + Math.sin(b) * d + oy + (r() - 0.5) * q * 0.7)}" r="${f(q * z)}" fill="url(#${p}-g-${key})" fill-opacity="${f(o * Math.min(1, t * 6 + 0.3) * (1 - t) ** 0.8)}"/>`; dark += c("pufd", q * 0.2, q * 0.25, 1.15, 0.75); pale += c("puff", -q * 0.25, -q * 0.3, 0.75, 0.55); }
    out += `<g filter="url(#${p}-smoke)">${dark}${pale}</g>`;
  }
  return out;
}

/** Éclairage : voile froid sur toute la carte, puis chaque source rend sa couleur et sa lumière au sol. */
export function lighting(map, p) {
  const { lights = [], grade } = map.finish, R = `<rect width="${map.width}" height="${map.height}"`;
  if (!grade) return "";
  const G = (k, o, q) => lights.map((l) => `<circle cx="${f(l.x)}" cy="${f(l.y)}" r="${f(l.r * q)}" fill="url(#${p}-g-${l.k ?? "warm"})" fill-opacity="${f((l.o ?? 1) * o)}"/>`).join("");
  return `<defs><radialGradient id="${p}-g-hole"><stop offset="0" stop-color="#000"/><stop offset="0.35" stop-color="#000" stop-opacity="0.75"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>`
    + `<mask id="${p}-lit" maskUnits="userSpaceOnUse" x="0" y="0" width="${map.width}" height="${map.height}">${R} fill="#fff"/>${lights.map((l) => `<circle cx="${f(l.x)}" cy="${f(l.y)}" r="${f(l.r * 1.25)}" fill="url(#${p}-g-hole)" fill-opacity="${f((l.o ?? 1) * 0.9)}"/>`).join("")}</mask>`
    + `<radialGradient id="${p}-vig" cx="0.5" cy="0.5" r="0.75"><stop offset="0.55" stop-color="#fff"/><stop offset="1" stop-color="${grade.edge ?? "#8d8a9c"}"/></radialGradient></defs>`
    + `${R} fill="${grade.color}" mask="url(#${p}-lit)" style="mix-blend-mode:multiply"/><g style="mix-blend-mode:overlay">${G("a", 0.8, 1.15)}</g><g style="mix-blend-mode:screen">${G("b", 0.1, 0.8)}</g>`
    + `${R} fill="url(#${p}-vig)" style="mix-blend-mode:multiply"/>`;
}
export { mix, shape };
