/** Eau de port peinte : profondeur, nappes de couleur, vaguelettes à l'encre le long du quai, écume, nappes de sang et d'huile. */
import { INK, SUN, f, rng, noise, path, smooth, blob, line } from "./ink.js";
import { along } from "./floor.js";
import { CAST } from "../depth.js";

const inside = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };

export const PAINT = `color-interpolation-filters="sRGB" filterUnits="userSpaceOnUse"`;

export function renderSea(map, prefix = "cad") {
  const { guide, area, wrecks = [], stains = [], wall = 1, seed = 2 } = map.finish.sea;
  const r = rng(seed), d = path(area), id = (k) => `${prefix}-sea-${k}`, reg = `x="-2" y="-2" width="${map.width + 4}" height="${map.height + 4}"`, { P, L } = along(guide);
  const wash = (k, freq, sd, col, t, gain) => `<filter id="${id(k)}" ${PAINT} ${reg}><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="4" seed="${sd}"/><feColorMatrix values="0 0 0 0 ${col[0]} 0 0 0 0 ${col[1]} 0 0 0 0 ${col[2]} ${gain} 0 0 0 ${t}"/><feComposite in2="SourceGraphic" operator="in"/></filter>`;
  let out = `<defs><clipPath id="${id("clip")}"><path d="${d}"/></clipPath>`
    + wash("dark", "0.11 0.19", 4, [0.05, 0.13, 0.2], -1.75, 4.2) + wash("lite", "0.16 0.3", 21, [0.52, 0.72, 0.74], -2.5, 4.6)
    + `<filter id="${id("edge")}" ${PAINT} ${reg}><feGaussianBlur stdDeviation="0.07"/></filter><filter id="${id("soft")}" ${PAINT} ${reg}><feGaussianBlur stdDeviation="0.75"/></filter>`
    // Nappes : bord étiré et tourbillonnant, comme une encre dans l'eau.
    + `<filter id="${id("ink")}" ${PAINT} primitiveUnits="userSpaceOnUse" ${reg}><feTurbulence type="fractalNoise" baseFrequency="0.36" numOctaves="4" seed="12" result="n"/><feGaussianBlur in="SourceGraphic" stdDeviation="0.16"/><feDisplacementMap in2="n" scale="4.6" xChannelSelector="R" yChannelSelector="G"/></filter>`
    + `<filter id="${id("oil")}" ${PAINT} primitiveUnits="userSpaceOnUse" ${reg}><feTurbulence type="fractalNoise" baseFrequency="0.42" numOctaves="3" seed="5" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.6" xChannelSelector="R" yChannelSelector="G"/></filter></defs>`;
  const edge = (o) => path(Array.from({ length: 160 }, (_, k) => P((L * k) / 159, o)), false);
  out += `<g clip-path="url(#${id("clip")})"><path data-z="-0.9" data-m="water" d="${d}" fill="#3c6b78"/>`
    + `<path d="${edge(-0.4)}" fill="none" stroke="#6fa3a0" stroke-width="3.4" filter="url(#${id("soft")})" opacity="0.85"/>`
    + `<path d="${d}" fill="#fff" filter="url(#${id("dark")})" opacity="0.72"/><path d="${d}" fill="#fff" filter="url(#${id("lite")})" opacity="0.6"/>`;
  // Nappes de sang puis d'huile, sous les vaguelettes.
  for (const [kind, col, o] of [["blood", "#5a1014", 0.86], ["blood", "#360a10", 0.6]]) {
    const q = stains.filter((s) => s.k === kind); if (!q.length) continue;
    out += `<g filter="url(#${id("ink")})" opacity="${o}">${q.map((s) => `<path d="${smooth(blob(s.x, s.y, s.r * (o < 0.7 ? 0.62 : 1), r, 0.3, 11, s.sy ?? 0.8))}" fill="${col}"/>` + Array.from({ length: 9 }, (_, k) => { const t = r() * 6.28, e = s.r * (0.9 + r() * 0.9), q = s.r * (0.1 + r() * 0.26); return `<path d="${smooth(blob(s.x + Math.cos(t) * e, s.y + Math.sin(t) * e * 0.8, q, r, 0.3, 8, 0.45))}" fill="${col}" fill-opacity="${f(0.45 + r() * 0.4)}"/>`; }).join("")).join("")}</g>`;
  }
  const oil = stains.filter((s) => s.k === "oil");
  if (oil.length) { let q = ""; for (const s of oil) { const b = smooth(blob(s.x, s.y, s.r, r, 0.35, 12, s.sy ?? 0.6)); q += `<path d="${b}" fill="#141317" fill-opacity="0.82" stroke="#a48a52" stroke-opacity="0.55" stroke-width="0.07"/><path d="${smooth(blob(s.x - s.r * 0.2, s.y - s.r * 0.1, s.r * 0.5, r, 0.4, 9, 0.4))}" fill="#4a4a66" fill-opacity="0.55"/>`; } out += `<g filter="url(#${id("oil")})">${q}</g>`; }
  // Ombre du quai sur l'eau.
  let sh = ""; for (let k = 1; k <= 8; k++) sh += `<path d="${edge(-0.1)}" transform="translate(${f(SUN[0] * wall * k / 8)} ${f(SUN[1] * wall * k / 8)})" ${CAST} fill="none" stroke="#08101c" stroke-width="0.8"/>`;
  out += `<g opacity="0.4" filter="url(#${id("edge")})">${sh}</g>`;
  // Vaguelettes : traits fins, pleins au milieu, qui suivent le quai et s'espacent vers le large.
  let hi = "", lo = "";
  for (let o = 0.75, k = 0; o < 6.5; o += 0.42 + o * 0.03, k++) for (let s = r() * 2; s < L; ) {
    const len = 0.5 + r() * 1.7, [x, y] = P(s, -o), n = noise(x * 0.4, y * 0.4, 6);
    if (n > 0.38) {
      const up = [], dn = [], w = 0.016 + r() * 0.03, ph = r() * 6;
      for (let i = 0; i <= 8; i++) { const t = i / 8, e = Math.sin(t * Math.PI) * w, z = -o + Math.sin(ph + t * 6) * 0.07; up.push(P(s + len * t, z + e)); dn.unshift(P(s + len * t, z - e)); }
      if (r() < 0.62) hi += smooth([...up, ...dn]); else lo += smooth([...up, ...dn]);
    }
    s += len + 0.4 + r() * 2.2 + o * 0.12;
  }
  // Au large : des vaguelettes couchées, toutes dans le même sens.
  for (let y = 0; y < map.height; y += 0.42) for (let x = r() * 2; x < map.width; x += 1.1 + r() * 2.6) {
    if (noise(x * 0.35, y * 0.5, 11) < 0.42 || !inside(area, x, y) || guide.some((g) => Math.hypot(g[0] - x, g[1] - y) < 6.3)) continue;
    const l = 0.35 + r() * 0.75, w = 0.018 + r() * 0.03, b = (r() - 0.3) * 0.16, up = [], dn = [];
    for (let i = 0; i <= 6; i++) { const t = i / 6, e = Math.sin(t * Math.PI) * w, z = Math.sin(t * Math.PI) * -b + (x + t * l) * 0.05 - x * 0.05; up.push([x + t * l, y + z - e]); dn.unshift([x + t * l, y + z + e]); }
    if (r() < 0.6) hi += smooth([...up, ...dn]); else lo += smooth([...up, ...dn]);
  }
  out += `<path d="${lo}" fill="#12202c" fill-opacity="0.5"/><path d="${hi}" fill="#cfe9e4" fill-opacity="0.42"/>`;
  // Écume au pied du mur, et ronds autour de ce qui flotte.
  let foam = "", bub = "";
  for (let s = 0; s < L;) { const len = 0.4 + r() * 1.5, u = []; for (let i = 0; i <= len / 0.12; i++) u.push(P(Math.min(L, s + i * 0.12), -0.6 - noise((s + i * 0.12) * 1.3, 1, 8) * 0.24)); if (u.length > 2 && r() < 0.8) foam += smooth(u, false); if (r() < 0.6) { const [x, y] = P(s, -0.78 - r() * 0.2); bub += smooth(blob(x, y, 0.02 + r() * 0.03, r, 0.2, 6)); } s += len + r() * 0.5; }
  out += line(foam, "#e6f2ea", 0.045, 0.55) + `<path d="${bub}" fill="#e6f2ea" fill-opacity="0.55"/>`;
  for (const w of wrecks) { let q = ""; for (let k = 0; k < 4; k++) { const e = w.r + 0.12 + k * 0.17, a = r() * 6.28, b = a + 1.2 + r() * 2.4; q += `M${f(w.x + Math.cos(a) * e)} ${f(w.y + Math.sin(a) * e * 0.9)}A${f(e)} ${f(e * 0.9)} 0 ${b - a > Math.PI ? 1 : 0} 1 ${f(w.x + Math.cos(b) * e)} ${f(w.y + Math.sin(b) * e * 0.9)}`; } out += line(q, "#d5ece6", 0.03, 0.5); }
  return out + "</g>";
}
