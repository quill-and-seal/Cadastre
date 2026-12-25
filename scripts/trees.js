/**
 * Arbres procéduraux : chaque arbre est dessiné à partir d'une graine, dans le style
 * « peint et encré » (contour d'encre, couronne en lobes, lumière venant du haut à gauche,
 * ombre portée). Deux arbres du même type ne se ressemblent jamais tout à fait.
 *
 * Un type d'arbre : { id, w, h, tree: true, make(seed) → contenu SVG dans un carré w × h }.
 * Dans une carte, un arbre est un objet (props) de type `tree-<id>` avec sa graine `s`.
 */
import { mulberry32 } from "./rand.js";

const r3 = (n) => Math.round(n * 1000) / 1000;
const INK = "#13221a";
const SHADOW = `fill="#0b1a10" fill-opacity="0.32"`;
/** Décalage de l'ombre portée, en cases (lumière en haut à gauche). */
const SHADOW_OFFSET = [0.2, 0.26];

/** Légère variation de teinte d'une couleur #rrggbb (le même arbre garde la même teinte). */
function vary(hex, rand, amount = 0.08) {
  const f = 1 + (rand() - 0.5) * 2 * amount;
  return "#" + [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * f)))
    .toString(16).padStart(2, "0")).join("");
}

const circle = (x, y, r, attrs) => `<circle cx="${r3(x)}" cy="${r3(y)}" r="${r3(r)}" ${attrs}/>`;

/** Couronne en lobes (feuillu, buisson). */
function lobedCanopy(seed, size, { lobes: [nMin, nMax], palette, flowers = 0 }) {
  const rand = mulberry32(seed);
  const c = size / 2, R = size * 0.44;
  const n = nMin + Math.floor(rand() * (nMax - nMin + 1));
  const turn = rand() * Math.PI * 2;
  const blobs = [{ x: c, y: c, r: R * (0.5 + rand() * 0.08), a: null }];
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.5;
    const d = R * (0.52 + rand() * 0.16);
    const r = R * (0.3 + rand() * 0.13);
    blobs.push({ x: c + Math.cos(a) * d, y: c + Math.sin(a) * d, r, a });
  }
  const dark = vary(palette.dark, rand), mid = vary(palette.mid, rand), light = vary(palette.light, rand);
  const [sx, sy] = SHADOW_OFFSET;
  let out = "";
  for (const b of blobs) out += circle(b.x + sx * size / 3, b.y + sy * size / 3, b.r, SHADOW);
  for (const b of blobs) out += circle(b.x, b.y, b.r + 0.05, `fill="${INK}"`);
  for (const b of blobs) out += circle(b.x, b.y, b.r, `fill="${dark}"`);
  // Volume : chaque lobe éclairé du côté de la lumière.
  for (const b of blobs) out += circle(b.x - b.r * 0.12, b.y - b.r * 0.16, b.r * 0.78, `fill="${mid}"`);
  // Lumière : petites grappes de feuilles claires sur le côté éclairé des lobes.
  for (const b of blobs) {
    const lit = b.a === null || Math.cos(b.a - Math.PI * 1.25) > -0.2;
    if (!lit) continue;
    const hx = b.x - b.r * 0.3, hy = b.y - b.r * 0.34;
    for (let i = 0; i < 4; i++) {
      const a = rand() * Math.PI * 2, d = b.r * 0.2 * rand();
      out += circle(hx + Math.cos(a) * d, hy + Math.sin(a) * d, b.r * (0.14 + rand() * 0.1), `fill="${light}" fill-opacity="0.7"`);
    }
  }
  // Traits de feuillage : petits arcs sombres au bas de chaque lobe.
  let arcs = "";
  for (const b of blobs) {
    const a0 = Math.PI * (0.15 + rand() * 0.2), a1 = a0 + Math.PI * (0.35 + rand() * 0.2);
    const rr = b.r * 0.72;
    arcs += `M${r3(b.x + Math.cos(a0) * rr)} ${r3(b.y + Math.sin(a0) * rr)}A${r3(rr)} ${r3(rr)} 0 0 1 ${r3(b.x + Math.cos(a1) * rr)} ${r3(b.y + Math.sin(a1) * rr)}`;
  }
  out += `<path d="${arcs}" fill="none" stroke="${INK}" stroke-opacity="0.45" stroke-width="0.035" stroke-linecap="round"/>`;
  if (flowers && rand() < flowers) {
    const color = ["#d9455f", "#f0c040", "#e86fa0"][Math.floor(rand() * 3)];
    for (let i = 0; i < 7; i++) {
      const a = rand() * Math.PI * 2, d = R * rand() * 0.85;
      out += circle(c + Math.cos(a) * d, c + Math.sin(a) * d, 0.035 + rand() * 0.02, `fill="${color}" stroke="${INK}" stroke-width="0.012"`);
    }
  }
  return out;
}

/** Palme dentelée en deux tons, de part et d'autre de la nervure. */
function frond(cx, cy, angle, length, width, bend, colors) {
  const steps = 12;
  const left = [], right = [], rib = [];
  const ca = Math.cos(angle), sa = Math.sin(angle);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const along = t * length;
    const side = bend * length * t * t; // la palme se courbe
    const half = width * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.02)), 0.6) * (i % 2 ? 0.8 : 1); // dents
    const px = cx + ca * along - sa * side, py = cy + sa * along + ca * side;
    rib.push([px, py]);
    left.push([px - sa * half, py + ca * half]);
    right.push([px + sa * half, py - ca * half]);
  }
  const poly = (pts) => "M" + pts.map(([x, y]) => `${r3(x)} ${r3(y)}`).join("L") + "Z";
  const ribPts = rib.slice().reverse();
  return {
    shadow: poly([...left, ...right.slice().reverse()]),
    halves: [
      `<path d="${poly([...left, ...ribPts])}" fill="${colors[0]}" stroke="${INK}" stroke-width="0.045" stroke-linejoin="round"/>`,
      `<path d="${poly([...right, ...ribPts])}" fill="${colors[1]}" stroke="${INK}" stroke-width="0.045" stroke-linejoin="round"/>`
    ],
    rib: `<path d="M${rib.map(([x, y]) => `${r3(x)} ${r3(y)}`).join("L")}" fill="none" stroke="${colors[2]}" stroke-width="0.03" stroke-linecap="round"/>`
  };
}

function palm(seed, size) {
  const rand = mulberry32(seed);
  const c = size / 2;
  const n = 7 + Math.floor(rand() * 3);
  const turn = rand() * Math.PI * 2;
  const light = vary("#6aa85c", rand), dark = vary("#3f7c44", rand), rib = vary("#a8d38a", rand);
  const fronds = [];
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    const length = size * (0.4 + rand() * 0.07);
    const width = size * (0.12 + rand() * 0.025);
    const bend = (rand() - 0.5) * 0.35;
    fronds.push(frond(c, c, a, length, width, bend, [light, dark, rib]));
  }
  // Ordre de superposition au hasard, comme de vraies palmes.
  fronds.sort(() => rand() - 0.5);
  const [sx, sy] = SHADOW_OFFSET;
  let out = `<g transform="translate(${r3(sx * size / 3)} ${r3(sy * size / 3)})">`;
  for (const f of fronds) out += `<path d="${f.shadow}" ${SHADOW}/>`;
  out += "</g>";
  for (const f of fronds) out += f.halves.join("") + f.rib;
  out += circle(c, c, size * 0.05, `fill="#7a5a34" stroke="${INK}" stroke-width="0.04"`);
  return out;
}

function pine(seed, size) {
  const rand = mulberry32(seed);
  const c = size / 2, R = size * 0.46;
  const spikes = 11 + Math.floor(rand() * 4);
  const turn = rand() * Math.PI * 2;
  const layers = [[1, "#1f4b33"], [0.72, "#2b6243"], [0.44, "#3e7c53"]];
  const star = (scale, twist) => {
    let d = "";
    for (let i = 0; i < spikes * 2; i++) {
      const a = turn + twist + (i / (spikes * 2)) * Math.PI * 2;
      const r = R * scale * (i % 2 ? 0.7 : 1) * (0.92 + rand() * 0.12);
      d += `${i ? "L" : "M"}${r3(c + Math.cos(a) * r)} ${r3(c + Math.sin(a) * r)}`;
    }
    return d + "Z";
  };
  const [sx, sy] = SHADOW_OFFSET;
  let out = `<path d="${star(1, 0)}" transform="translate(${r3(sx * size / 3)} ${r3(sy * size / 3)})" ${SHADOW}/>`;
  layers.forEach(([scale, color], i) => {
    out += `<path d="${star(scale, i * 0.2)}" fill="${vary(color, rand, 0.06)}" stroke="${INK}" stroke-width="0.05" stroke-linejoin="round"/>`;
  });
  out += circle(c - R * 0.06, c - R * 0.08, R * 0.12, `fill="#5d9a68" fill-opacity="0.8"`);
  return out;
}

/**
 * spin : petite plante dessinée sans orientation puis tournée telle quelle à l'affichage (la
 * lumière tourne avec elle, ça ne se voit pas) : ses dessins se réutilisent d'une plante à l'autre.
 * proc : essence générée (tree-gen.js) — l'arbre est calculé branche par branche et feuille par
 * feuille, puis animé par le vent dans la scène. `make` reste son dessin simple : icône de la
 * palette et silhouette affichée le temps du calcul.
 */
/**
 * Tailles réelles (1 case = 1,5 m) : w est le diamètre de la couronne d'un arbre adulte moyen.
 * Avant la version 0.2.2, les arbres étaient plus petits que nature (OLD_TREE_W) : les cartes
 * enregistrées avant gardent leurs arbres à la même taille (voir normalizeMap).
 */
export const TREES = [
  { id: "oak", w: 10, h: 10, tree: true, proc: "oak", canopy: true, make: (seed) => lobedCanopy(seed, 10, { lobes: [8, 11], palette: { dark: "#2c6339", mid: "#3c7d46", light: "#5f9f58" } }) },
  { id: "birch", w: 5.5, h: 5.5, tree: true, proc: "birch", canopy: true, make: (seed) => lobedCanopy(seed, 5.5, { lobes: [7, 10], palette: { dark: "#3b7a3a", mid: "#55984a", light: "#8cc26a" } }) },
  { id: "pine", w: 5.5, h: 5.5, tree: true, proc: "pine", canopy: true, make: (seed) => pine(seed, 5.5) },
  { id: "bush", w: 2.4, h: 2.4, tree: true, proc: "bush", spin: true, make: (seed) => lobedCanopy(seed, 2.4, { lobes: [6, 8], palette: { dark: "#2f6e35", mid: "#418a43", light: "#69ad5c" }, flowers: 0.35 }) },
  { id: "palm", w: 5, h: 5, tree: true, proc: "palm", canopy: true, make: (seed) => palm(seed, 5) },
  // Forêts (biomes) : arbres, sous-bois et petits éléments du sol.
  { id: "beech", w: 10, h: 10, tree: true, proc: "beech", canopy: true, make: (seed) => lobedCanopy(seed, 10, { lobes: [9, 12], palette: { dark: "#24562a", mid: "#33743a", light: "#6aac56" } }) },
  { id: "spruce", w: 4, h: 4, tree: true, proc: "spruce", canopy: true, make: (seed) => pine(seed, 4) },
  { id: "bilberry", w: 0.7, h: 0.7, tree: true, proc: "bilberry", spin: true, make: (seed) => lobedCanopy(seed, 0.7, { lobes: [6, 8], palette: { dark: "#2a5a24", mid: "#3f8236", light: "#7fb455" } }) },
  { id: "fern", w: 1.2, h: 1.2, tree: true, proc: "fern", spin: true, make: (seed) => fernIcon(seed, 1.2) },
  { id: "stump", w: 1, h: 1, tree: true, proc: "stump", spin: true, make: (seed) => stumpIcon(seed, 1) },
  { id: "mushrooms", w: 0.5, h: 0.5, tree: true, proc: "mushrooms", spin: true, make: (seed) => capsIcon(seed, 0.5) },
  // Marais. water : pousse sur l'eau (nénuphar), et nulle part ailleurs.
  { id: "reed", w: 2, h: 2, tree: true, proc: "reed", spin: true, make: (seed) => clumpIcon(seed, 2, { n: 26, color: "#6a8a4a", tip: "#8c6a62" }) },
  { id: "cattail", w: 1.7, h: 1.7, tree: true, proc: "cattail", spin: true, make: (seed) => clumpIcon(seed, 1.7, { n: 16, color: "#4f7e3a", tip: "#4a2e1a", spike: true }) },
  { id: "rush", w: 1, h: 1, tree: true, proc: "rush", spin: true, make: (seed) => clumpIcon(seed, 1, { n: 30, color: "#2f5e2c" }) },
  { id: "lily", w: 1.4, h: 1.4, tree: true, proc: "lily", spin: true, water: true, make: (seed) => lilyIcon(seed, 1.4) },
  { id: "snag", w: 1.2, h: 1.2, tree: true, proc: "snag", spin: true, make: (seed) => stumpIcon(seed, 1.2, { bark: "#3e362a", wood: "#7a6a50", roots: 8 }) },
  { id: "knees", w: 1.2, h: 1.2, tree: true, proc: "knees", spin: true, water: true, make: (seed) => capsIcon(seed, 1.2, "#5e4c36") },
  { id: "log", w: 7, h: 7, tree: true, proc: "log", spin: true, make: (seed) => logIcon(seed, 7) },
  { id: "willow", w: 4.5, h: 4.5, tree: true, proc: "willow", canopy: true, make: (seed) => lobedCanopy(seed, 4.5, { lobes: [12, 16], palette: { dark: "#3a563c", mid: "#6a8a60", light: "#bccfa6" } }) },
  // Jungle.
  { id: "kapok", w: 17, h: 17, tree: true, proc: "kapok", canopy: true, make: (seed) => lobedCanopy(seed, 17, { lobes: [12, 16], palette: { dark: "#2a5a24", mid: "#4e8a36", light: "#a2cc66" } }) },
  { id: "ficus", w: 9, h: 9, tree: true, proc: "ficus", canopy: true, make: (seed) => lobedCanopy(seed, 9, { lobes: [9, 12], palette: { dark: "#0f3a1c", mid: "#1f6a2c", light: "#62a852" } }) },
  { id: "treefern", w: 3.6, h: 3.6, tree: true, proc: "treefern", canopy: true, make: (seed) => palm(seed, 3.6) },
  { id: "banana", w: 3.6, h: 3.6, tree: true, proc: "banana", spin: true, make: (seed) => palm(seed, 3.6) },
  { id: "heliconia", w: 2.2, h: 2.2, tree: true, proc: "heliconia", spin: true, make: (seed) => fernIcon(seed, 2.2) },
  { id: "monstera", w: 1.4, h: 1.4, tree: true, proc: "monstera", spin: true, make: (seed) => fernIcon(seed, 1.4) },
  { id: "hibiscus", w: 2, h: 2, tree: true, proc: "hibiscus", spin: true, make: (seed) => lobedCanopy(seed, 2, { lobes: [6, 8], palette: { dark: "#123e1c", mid: "#2a6e2a", light: "#6aa84a" }, flowers: 0.5 }) },
  // Sous-bois.
  { id: "roots", w: 5, h: 5, tree: true, low: true, proc: "roots", spin: true, make: (seed) => stumpIcon(seed, 5, { roots: 9 }) },
  { id: "liana", w: 6, h: 6, tree: true, proc: "liana", spin: true, make: (seed) => fernIcon(seed, 6) },
  { id: "undergrowth", w: 3, h: 3, tree: true, low: true, proc: "undergrowth", spin: true, make: (seed) => fernIcon(seed, 3) },
  { id: "leaffall", w: 2.6, h: 2.6, tree: true, low: true, proc: "leaffall", spin: true, make: (seed) => clumpIcon(seed, 2.6, { n: 24, color: "#a86428", tip: "#e0a24a" }) },
  { id: "mossrock", w: 2, h: 2, tree: true, low: true, proc: "mossrock", spin: true, make: (seed) => capsIcon(seed, 2, "#8d9088") },
  // Plaine, lande, montagne.
  { id: "grasstuft", w: 0.9, h: 0.9, tree: true, proc: "grasstuft", spin: true, make: (seed) => clumpIcon(seed, 0.9, { n: 24, color: "#6a8a34", tip: "#c8b47a" }) },
  { id: "wildflowers", w: 0.6, h: 0.6, tree: true, proc: "wildflowers", spin: true, make: (seed) => clumpIcon(seed, 0.6, { n: 10, color: "#4a8a2e", tip: "#d8261c" }) },
  { id: "heather", w: 0.9, h: 0.9, tree: true, proc: "heather", spin: true, make: (seed) => lobedCanopy(seed, 0.9, { lobes: [6, 8], palette: { dark: "#3a3a2a", mid: "#6a4a5a", light: "#b0508a" } }) },
  { id: "gorse", w: 1.8, h: 1.8, tree: true, proc: "gorse", spin: true, make: (seed) => lobedCanopy(seed, 1.8, { lobes: [6, 8], palette: { dark: "#1a3418", mid: "#2e5226", light: "#f2c81a" } }) },
  { id: "juniper", w: 2, h: 2, tree: true, proc: "juniper", spin: true, make: (seed) => lobedCanopy(seed, 2, { lobes: [6, 9], palette: { dark: "#1e3a34", mid: "#3a5e54", light: "#7a9a8a" } }) },
  { id: "boulder", w: 2.6, h: 2.6, tree: true, proc: "boulder", spin: true, make: (seed) => capsIcon(seed, 2.6, "#8a857c") },
  { id: "scree", w: 2.2, h: 2.2, tree: true, proc: "scree", spin: true, make: (seed) => capsIcon(seed, 2.2, "#9a948a") },
  // Cultures.
  { id: "vine", w: 1.2, h: 1.2, tree: true, proc: "vine", spin: true, make: (seed) => lobedCanopy(seed, 1.2, { lobes: [5, 7], palette: { dark: "#2a4a1c", mid: "#4e7a2c", light: "#94b85a" } }) },
  { id: "lavender", w: 0.7, h: 0.7, tree: true, proc: "lavender", spin: true, make: (seed) => clumpIcon(seed, 0.7, { n: 20, color: "#8a9a7a", tip: "#7a5aa8" }) },
  { id: "appletree", w: 4, h: 4, tree: true, proc: "appletree", canopy: true, make: (seed) => lobedCanopy(seed, 4, { lobes: [7, 10], palette: { dark: "#244a1e", mid: "#3e7030", light: "#8ab85a" } }) },
  { id: "poppies", w: 0.6, h: 0.6, tree: true, proc: "poppies", spin: true, make: (seed) => clumpIcon(seed, 0.6, { n: 10, color: "#4a8a2e", tip: "#d8261c" }) },
  { id: "redboulder", w: 2.6, h: 2.6, tree: true, proc: "redboulder", spin: true, make: (seed) => capsIcon(seed, 2.6, "#c07040") },
  { id: "snowboulder", w: 2.6, h: 2.6, tree: true, proc: "snowboulder", spin: true, make: (seed) => capsIcon(seed, 2.6, "#e8eef2") },
  // Désert, savane, taïga.
  { id: "acacia", w: 9, h: 9, tree: true, proc: "acacia", canopy: true, make: (seed) => lobedCanopy(seed, 9, { lobes: [9, 12], palette: { dark: "#3a4a1c", mid: "#6a7a2c", light: "#a8b458" } }) },
  { id: "drygrass", w: 1, h: 1, tree: true, proc: "drygrass", spin: true, make: (seed) => clumpIcon(seed, 1, { n: 24, color: "#b89c5c", tip: "#e2cc8a" }) },
  { id: "dryshrub", w: 1.8, h: 1.8, tree: true, proc: "dryshrub", spin: true, make: (seed) => lobedCanopy(seed, 1.8, { lobes: [6, 8], palette: { dark: "#4a5440", mid: "#7a8468", light: "#b4ba98" } }) },
  { id: "dwarfshrub", w: 1, h: 1, tree: true, proc: "dwarfshrub", spin: true, make: (seed) => lobedCanopy(seed, 1, { lobes: [6, 8], palette: { dark: "#5a3a1e", mid: "#8a6a32", light: "#c8a050" } }) },
  { id: "snowspruce", w: 4, h: 4, tree: true, proc: "snowspruce", canopy: true, make: (seed) => pine(seed, 4) }
];

/** Diamètres d'avant les tailles réelles (cartes enregistrées avant la 0.2.2). */
export const OLD_TREE_W = { oak: 4, birch: 3, pine: 3, bush: 1.4, palm: 3.4, beech: 4.4, spruce: 3, log: 3, willow: 4, snag: 1.8, mushrooms: 0.3 };

/** Icônes simples (palette, silhouette le temps du calcul). */
function clumpIcon(seed, size, { n, color, tip = null, spike = false }) {
  const rand = mulberry32(seed), c = size / 2;
  let d = "", t = "";
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2, L = size * (0.25 + rand() * 0.22), x = c + Math.cos(a) * L, y = c + Math.sin(a) * L;
    d += `M${r3(c + Math.cos(a) * size * 0.05)} ${r3(c + Math.sin(a) * size * 0.05)}L${r3(x)} ${r3(y)}`;
    if (tip && rand() < 0.4) t += spike
      ? `<path d="M${r3(x)} ${r3(y)}l${r3(Math.cos(a) * size * 0.08)} ${r3(Math.sin(a) * size * 0.08)}" stroke="${tip}" stroke-width="${r3(size * 0.05)}" stroke-linecap="round"/>`
      : circle(x, y, size * 0.035, `fill="${tip}"`);
  }
  return `<path d="${d}" stroke="${INK}" stroke-width="${r3(size * 0.04)}" stroke-linecap="round" fill="none"/>`
    + `<path d="${d}" stroke="${color}" stroke-width="${r3(size * 0.025)}" stroke-linecap="round" fill="none"/>` + t;
}
function lilyIcon(seed, size) {
  const rand = mulberry32(seed), c = size / 2;
  let out = "";
  for (let i = 0; i < 7; i++) {
    const a = rand() * Math.PI * 2, d = rand() * size * 0.35, r = size * (0.08 + rand() * 0.06), x = c + Math.cos(a) * d, y = c + Math.sin(a) * d;
    const n = rand() * Math.PI * 2, n0 = n + 0.25, n1 = n - 0.25;
    out += `<path d="M${r3(x)} ${r3(y)}L${r3(x + Math.cos(n0) * r)} ${r3(y + Math.sin(n0) * r)}A${r3(r)} ${r3(r)} 0 1 1 ${r3(x + Math.cos(n1) * r)} ${r3(y + Math.sin(n1) * r)}Z" fill="#4e8f3e" stroke="${INK}" stroke-width="${r3(size * 0.015)}"/>`;
  }
  return out + circle(c, c, size * 0.05, `fill="#f4f1ea" stroke="${INK}" stroke-width="${r3(size * 0.01)}"`);
}
function fernIcon(seed, size) {
  const rand = mulberry32(seed), c = size / 2, n = 9;
  let d = "";
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand() * 0.3, L = size * 0.46;
    d += `M${r3(c)} ${r3(c)}L${r3(c + Math.cos(a) * L)} ${r3(c + Math.sin(a) * L)}`;
  }
  return `<path d="${d}" stroke="${INK}" stroke-width="${r3(size * 0.09)}" stroke-linecap="round" fill="none"/>`
    + `<path d="${d}" stroke="#4a8f38" stroke-width="${r3(size * 0.06)}" stroke-linecap="round" fill="none"/>`;
}
function stumpIcon(seed, size, { bark = "#5a4030", wood = "#c49a68", roots = 0 } = {}) {
  const c = size / 2, k = 0.9 + mulberry32(seed)() * 0.2;
  let r = "";
  for (let i = 0; i < roots; i++) {
    const a = (i / roots) * Math.PI * 2;
    r += `M${r3(c)} ${r3(c)}L${r3(c + Math.cos(a) * size * 0.45)} ${r3(c + Math.sin(a) * size * 0.45)}`;
  }
  if (roots) return `<path d="${r}" stroke="${bark}" stroke-width="${r3(size * 0.06)}" stroke-linecap="round"/>`
    + circle(c, c, size * 0.17 * k, `fill="${bark}" stroke="${INK}" stroke-width="0.03"`) + circle(c, c, size * 0.12, `fill="${wood}"`);
  return circle(c, c, size * 0.3 * k, `fill="#5a4030" stroke="${INK}" stroke-width="0.03"`) + circle(c, c, size * 0.24, `fill="#c49a68"`)
    + circle(c, c, size * 0.14, `fill="none" stroke="#8a6438" stroke-width="0.012"`) + circle(c, c, size * 0.07, `fill="none" stroke="#8a6438" stroke-width="0.012"`);
}
function capsIcon(seed, size, color = "#8a5a2e") {
  const rand = mulberry32(seed), c = size / 2;
  let out = "";
  for (let i = 0; i < 4; i++) out += circle(c + (rand() - 0.5) * size * 0.5, c + (rand() - 0.5) * size * 0.5, size * (0.1 + rand() * 0.08), `fill="${color}" stroke="${INK}" stroke-width="0.008"`);
  return out;
}
function logIcon(seed, size) {
  const rand = mulberry32(seed), c = size / 2, L = size * (0.34 + rand() * 0.1), w = size * (0.09 + rand() * 0.04), a = rand() * Math.PI;
  const dx = Math.cos(a) * L, dy = Math.sin(a) * L, d = `M${r3(c - dx)} ${r3(c - dy)}L${r3(c + dx)} ${r3(c + dy)}`;
  return `<path d="${d}" stroke="${INK}" stroke-width="${r3(w + 0.06)}" stroke-linecap="round"/>`
    + `<path d="${d}" stroke="#5a5040" stroke-width="${r3(w)}" stroke-linecap="round"/>`
    + circle(c - dx, c - dy, w * 0.75, `fill="#3e362a" stroke="${INK}" stroke-width="0.02"`);
}

export const TREE_PREFIX = "tree-";
export const TREE_BY_TYPE = new Map(TREES.map((t) => [`${TREE_PREFIX}${t.id}`, t]));

/** Mélange par défaut du pinceau à arbres : surtout des feuillus et des buissons. */
export const TREE_MIX = [["oak", 0.35], ["birch", 0.2], ["bush", 0.2], ["pine", 0.15], ["palm", 0.1]];

/** Rayon de la couronne d'un arbre posé (cases), pour son essence et son échelle. */
export const treeRadius = (def, k = 1) => (def.w * k) / 2 * 0.92;

/** Ordre de dessin des plantes : ce qui pousse au ras du sol (low), puis le reste, du plus petit au plus grand. */
export const plantOrder = (def, k = 1) => (def?.w ?? 0) * k - (def?.low ? 100 : 0);

export function pickTreeKind(kind, rand) {
  if (kind !== "mix") return kind;
  let x = rand();
  for (const [id, w] of TREE_MIX) { if ((x -= w) <= 0) return id; }
  return TREE_MIX[0][0];
}
