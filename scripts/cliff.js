/**
 * Falaises : une paroi à pic dessinée le long de son pied (une ligne). Elle monte d'un côté de
 * cette ligne jusqu'au bord du plateau, `width` cases plus loin.
 *
 * Le dessin suit le bord, quelle que soit sa direction : strates parallèles au bord (plus
 * sombres vers le pied), fissures en coin qui descendent du plateau, stries d'érosion, liseré
 * clair au bord du plateau. Lumière fixe du nord-ouest, comme le relief des sols et des rochers :
 * une paroi tournée vers le soleil est claire, l'autre sombre, et jette son ombre sur le pied.
 * Bords déchiquetés et strates viennent d'un bruit tiré de la graine de la falaise : la même
 * falaise se dessine toujours pareil.
 *
 * Données : map.cliffs = [{ id, nodes: [{x, y}], closed, width, side (1 : à droite du tracé à
 * l'écran, y vers le bas ; -1 : à gauche), rock ("grey" | "red"), wall (un mur Foundry au pied), seed, b ? }]
 */

import { CAST } from "./depth.js";
import { mulberry32 } from "./catalog.js";

/** Teintes des strates (du haut vers le bas, en boucle). */
export const CLIFF_ROCKS = {
  grey: ["#9a958c", "#7e7a72", "#8c877e", "#6a665f", "#a39e94", "#76716a", "#5e5a54"],
  red: ["#e2a466", "#c8784a", "#d8945c", "#b4643c", "#e8b47a", "#c06e42", "#a85a34"]
};

/** Vers le soleil (nord-ouest) et sens des ombres (sud-est). */
const SUN = [-Math.SQRT1_2, -Math.SQRT1_2];
const STEP = 0.1, STRATA = 7, CHUNK = 6;

/** Bruit doux sur une ligne (période 64), dans [-1, 1]. */
function noise1(seed) {
  const r = mulberry32(seed), pts = Array.from({ length: 64 }, () => r() * 2 - 1);
  return (x) => {
    const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f), a = pts[((i % 64) + 64) % 64], b = pts[(((i + 1) % 64) + 64) % 64];
    return a * (1 - s) + b * s;
  };
}

/** Le pied rééchantillonné tous les STEP, avec la normale (lissée) qui pointe vers le plateau. */
function sample(cliff) {
  const nodes = cliff.nodes.map((n) => [n.x, n.y]);
  if (cliff.closed) nodes.push(nodes[0]);
  const pts = [];
  for (let k = 0; k + 1 < nodes.length; k++) {
    const [a, b] = [nodes[k], nodes[k + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / STEP));
    for (let i = 0; i < n; i++) pts.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
  }
  if (!cliff.closed) pts.push(nodes.at(-1));
  const N = pts.length, at = (i) => pts[cliff.closed ? ((i % N) + N) % N : Math.max(0, Math.min(N - 1, i))];
  const out = [];
  for (let i = 0; i < N; i++) {
    // Tangente sur quelques échantillons de chaque côté : pas de cassure aux angles.
    const p = at(i - 4), q = at(i + 4), dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1;
    out.push({ p: pts[i], n: [(-dy / L) * (cliff.side ?? 1), (dx / L) * (cliff.side ?? 1)], s: i * STEP });
  }
  if (cliff.closed && out.length) out.push({ ...out[0], s: out.length * STEP });
  return out;
}

/**
 * Géométrie : pour chaque échantillon, le pied et le bord du plateau (déchiquetés), et la lumière.
 * @returns {{ foot:number[][], rim:number[][], lit:number[], n:number[][] }}
 */
export function cliffGeometry(cliff) {
  const S = sample(cliff), W = cliff.width ?? 3, seed = cliff.seed ?? 1;
  const nW = noise1(seed), j1 = noise1(seed + 1), nF = noise1(seed + 3);
  // Bord déchiqueté : un bruit fin, et des crans (des blocs qui avancent ou reculent).
  const jag = (n, x) => n(x * 1.6) * 0.22 + n(x * 4.3 + 7) * 0.09 + Math.round(n(x * 0.9 + 3) * 2) * 0.12;
  const k = W / 3.2, foot = [], rim = [], lit = [], n = [];
  for (const { p, n: nn, s } of S) {
    const f = jag(nF, s) * 0.25 * k, w = Math.max(0.3, W * (1 + nW(s / 3) * 0.22) + jag(j1, s) * k * 0.9);
    foot.push([p[0] + nn[0] * f, p[1] + nn[1] * f]);
    rim.push([p[0] + nn[0] * w, p[1] + nn[1] * w]);
    // La paroi regarde vers le pied (-n) : éclairée si c'est vers le soleil.
    lit.push(-(nn[0] * SUN[0] + nn[1] * SUN[1]));
    n.push(nn);
  }
  return { foot, rim, lit, n };
}

/** Limites des strates, de 0 (bord du plateau) à 1 (pied) ; r : tirage du dessin, laissé où il en est. */
export function cliffCuts(cliff, r = mulberry32((cliff.seed ?? 1) * 7 + 3)) {
  const cuts = [0];
  for (let k = 1; k < STRATA; k++) cuts.push(k / STRATA + (r() - 0.5) * 0.06);
  return [...cuts, 1];
}

/** Nombre au centième de case (1 px à 100 px par case), sans zéro de tête : « .12 », « -.5 ». */
const num = (v) => {
  const s = String(Math.round(v * 100) / 100);
  return s.startsWith("0.") ? s.slice(1) : s.startsWith("-0.") ? `-${s.slice(2)}` : s;
};
const pair = (x, y) => `${num(x)}${y < -0.004 ? "" : " "}${num(y)}`;
/** Tracé en coordonnées relatives (le plus court), arrondies sans dérive. */
const pathOf = (pts, close = true) => {
  let d = "", px = 0, py = 0;
  pts.forEach(([x, y], i) => {
    const rx = Math.round(x * 100) / 100, ry = Math.round(y * 100) / 100;
    d += i ? `l${pair(rx - px, ry - py)}` : `M${pair(rx, ry)}`;
    px = rx; py = ry;
  });
  return d + (close ? "Z" : "");
};
const shade = (hex, dk, cool) => {
  const h = Number.parseInt(hex.slice(1), 16), m = 1 - Math.max(0, Math.min(0.9, dk));
  return `rgb(${Math.round((h >> 16) * m)},${Math.round(((h >> 8) & 255) * m)},${Math.min(255, Math.round((h & 255) * m + cool))})`;
};

/**
 * SVG d'une falaise (coordonnées en cases). `bounds` ({x0, y0, x1, y1}) : seule la partie qui
 * touche ce cadre est dessinée (le contour d'un canyon court loin hors de la carte). Le dessin
 * d'une partie ne dépend pas du cadre : les tirages au sort sont faits partout, même hors cadre.
 */
export function cliffSVG(cliff, bounds) {
  const { foot, rim, lit, n } = cliffGeometry(cliff);
  if (foot.length < 2) return "";
  const N = foot.length;
  const inside = ([x, y]) => !bounds || (x >= bounds.x0 - 1 && x <= bounds.x1 + 1 && y >= bounds.y0 - 1 && y <= bounds.y1 + 1);
  const vis = foot.map((p, i) => inside(p) || inside(rim[i]));
  // Tronçons visibles [a, b], d'un échantillon de plus de chaque côté.
  const runs = [];
  for (let i = 0; i < N; i++) {
    if (!vis[i]) continue;
    const a = Math.max(0, i - 1);
    while (i < N && vis[i]) i++;
    runs.push([a, Math.min(N - 1, i)]);
  }
  if (!runs.length) return "";
  const lines = (pts) => runs.map(([a, b]) => pathOf(pts.slice(a, b + 1), false)).join("");
  const seen = (i0, i1) => runs.some(([a, b]) => a <= i1 && b >= i0);
  const r = mulberry32((cliff.seed ?? 1) * 7 + 3), colors = CLIFF_ROCKS[cliff.rock] ?? CLIFF_ROCKS.grey;
  // Limites des strates, de 0 (bord du plateau) à 1 (pied), un peu déchiquetées.
  const cuts = cliffCuts(cliff, r);
  const jags = cuts.map((_, k) => noise1((cliff.seed ?? 1) * 31 + k));
  const at = (k, i) => {
    const t = Math.min(1, Math.max(0, cuts[k] + (k > 0 && k < STRATA ? jags[k](i * STEP * 2.3) * 0.06 + jags[k](i * STEP * 7 + 3) * 0.025 : 0)));
    return [rim[i][0] + (foot[i][0] - rim[i][0]) * t, rim[i][1] + (foot[i][1] - rim[i][1]) * t];
  };
  let out = "";
  // Ombre portée sur le pied, du côté opposé au soleil : plus large où la paroi est haute.
  const shadow = [];
  for (let i = 0; i < N; i++) {
    const away = Math.max(0, -lit[i]), w = Math.hypot(rim[i][0] - foot[i][0], rim[i][1] - foot[i][1]);
    shadow.push(away * (w * 0.32 + 0.2));
  }
  for (const [grow, op] of [[1, 0.22], [1.25, 0.06], [1.5, 0.05]]) {
    const outer = foot.map(([x, y], i) => [x - n[i][0] * shadow[i] * grow, y - n[i][1] * shadow[i] * grow]);
    const d = runs.map(([a, b]) => pathOf([...foot.slice(a, b + 1), ...outer.slice(a, b + 1).reverse()])).join("");
    out += `<path ${CAST} d="${d}" fill="rgb(30,12,40)" fill-opacity="${op}"/>`;
  }
  // Strates, par tronçons : chacun a la lumière de son orientation.
  for (let i0 = 0; i0 < N - 1; i0 += CHUNK) {
    const i1 = Math.min(N - 1, i0 + CHUNK + 1), mid = Math.min(N - 1, i0 + (CHUNK >> 1)), l = lit[mid];
    if (!seen(i0, i1)) continue;
    for (let k = 0; k < STRATA; k++) {
      const top = [], bot = [];
      for (let i = i0; i <= i1; i++) { top.push(at(k, i)); bot.push(at(k + 1, i)); }
      const depth = (cuts[k] + cuts[k + 1]) / 2, sunny = (l + 1) / 2;
      const dk = 0.1 + depth * (0.32 + (1 - sunny) * 0.18) + (1 - sunny) * 0.3;
      out += `<path d="${pathOf([...top, ...bot.reverse()])}" fill="${shade(colors[k % colors.length], dk, (1 - sunny) * 14)}"/>`;
    }
  }
  // Arêtes des strates : rebord clair, ombre sombre juste dessous.
  for (let k = 1; k < STRATA; k++) {
    const line = Array.from({ length: N }, (_, i) => at(k, i));
    out += `<path d="${lines(line)}" fill="none" stroke="rgb(255,228,196)" stroke-opacity="0.22" stroke-width="0.025"/>`;
  }
  // Fissures en coin : larges au bord du plateau, fines plus bas ; leur lèvre accroche la lumière.
  let cracks = "", lips = "";
  for (let i = Math.floor(r() * 20); i < N - 1; i += Math.max(4, Math.round((0.5 + r() * r() * 3) / STEP))) {
    const len = 0.35 + r() * 0.65, w0 = (0.04 + r() * 0.12) * Math.min(1.5, (cliff.width ?? 3) / 3), L = [], R = [];
    let off = 0;
    for (let t = 0; t <= len + 1e-6; t += 0.06) {
      off += (r() - 0.5) * 0.09;
      const j = i, tx = foot[Math.min(N - 1, j + 1)][0] - foot[Math.max(0, j - 1)][0], ty = foot[Math.min(N - 1, j + 1)][1] - foot[Math.max(0, j - 1)][1], tl = Math.hypot(tx, ty) || 1;
      const ux = tx / tl, uy = ty / tl, x = rim[j][0] + (foot[j][0] - rim[j][0]) * t + ux * off, y = rim[j][1] + (foot[j][1] - rim[j][1]) * t + uy * off, w = w0 * (1 - (t / len) * 0.85);
      L.push([x - ux * w / 2, y - uy * w / 2]); R.push([x + ux * w / 2, y + uy * w / 2]);
    }
    if (!vis[i]) continue;
    cracks += pathOf([...L, ...R.reverse()]);
    lips += pathOf(L, false);
  }
  out += `<path data-z="+-0.35~-0.05" d="${cracks}" fill="rgb(14,6,2)" fill-opacity="0.85"/><path d="${lips}" fill="none" stroke="rgb(255,225,190)" stroke-opacity="0.25" stroke-width="0.02"/>`;
  // Stries d'érosion : de fins traits du haut vers le bas.
  let dark = "", light = "";
  for (let i = 0; i < N; i += 1 + Math.floor(r() * 2)) {
    const t0 = r() * 0.6, t1 = Math.min(1, t0 + 0.15 + r() * 0.4), a = [rim[i][0] + (foot[i][0] - rim[i][0]) * t0, rim[i][1] + (foot[i][1] - rim[i][1]) * t0], b = [rim[i][0] + (foot[i][0] - rim[i][0]) * t1, rim[i][1] + (foot[i][1] - rim[i][1]) * t1];
    const d = pathOf([a, b], false);
    const isDark = r() < 0.5;
    if (!vis[i]) continue;
    if (isDark) dark += d; else light += d;
  }
  out += `<path d="${dark}" stroke="rgb(0,0,0)" stroke-opacity="0.1" stroke-width="0.016" fill="none"/><path d="${light}" stroke="rgb(255,230,200)" stroke-opacity="0.08" stroke-width="0.016" fill="none"/>`;
  // Bord du plateau : liseré clair, ombre fine juste dessous ; pied : ligne sombre.
  const under = rim.map(([x, y], i) => [x - n[i][0] * 0.05, y - n[i][1] * 0.05]);
  out += `<path d="${lines(rim)}" fill="none" stroke="rgb(255,236,206)" stroke-opacity="0.6" stroke-width="0.05" stroke-linejoin="round"/>`
    + `<path d="${lines(under)}" fill="none" stroke="rgb(20,8,4)" stroke-opacity="0.45" stroke-width="0.03"/>`
    + `<path d="${lines(foot)}" fill="none" stroke="rgb(10,4,2)" stroke-opacity="0.5" stroke-width="0.04"/>`;
  return `<g class="cad-cliff">${out}</g>`;
}

/**
 * Test « sur la paroi » : (x, y, pad) → vrai si le point est entre le pied et le bord du plateau
 * d'une de ces falaises, à `pad` cases près (le rayon d'une plante). On prend l'échantillon du
 * pied le plus proche et on mesure le long de sa normale.
 */
export function onCliffFace(cliffs) {
  const geo = (cliffs ?? []).map((c) => {
    const { foot, rim, n } = cliffGeometry(c);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of [...foot, ...rim]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return { foot, n, w: foot.map((p, i) => Math.hypot(rim[i][0] - p[0], rim[i][1] - p[1])), box: [x0, y0, x1, y1] };
  });
  return (x, y, pad = 0) => geo.some(({ foot, n, w, box }) => {
    if (x < box[0] - pad || y < box[1] - pad || x > box[2] + pad || y > box[3] + pad) return false;
    let best = Infinity, k = -1;
    for (let i = 0; i < foot.length; i++) {
      const d = (foot[i][0] - x) ** 2 + (foot[i][1] - y) ** 2;
      if (d < best) { best = d; k = i; }
    }
    const t = (x - foot[k][0]) * n[k][0] + (y - foot[k][1]) * n[k][1];
    return t > -pad && t < w[k] + pad;
  });
}

/** Toutes les falaises d'une carte. */
export function renderCliffs(map) {
  const bounds = { x0: 0, y0: 0, x1: map.width, y1: map.height };
  return (map.cliffs ?? []).map((c) => cliffSVG(c, bounds)).join("");
}
