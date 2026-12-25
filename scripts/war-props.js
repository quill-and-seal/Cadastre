/**
 * Objets de la guerre de tranchées, dessinés en SVG à taille réelle (en cases). Chacun est tiré de
 * sa graine : deux cratères ou deux abris ne sont pas jumeaux. Lumière du nord-ouest, comme le reste.
 *   flat  : posé à plat (cratère, gravats) : dessiné sous les tranchées et les objets, sans ombre portée
 *   round : emprise ronde (l'herbe s'arrête autour d'un cercle, pas d'un rectangle)
 * L'avant d'un objet (canon, mitrailleuse, haut de l'échelle) est en haut de son dessin.
 */
import { mulberry32 } from "./catalog.js";
import { up, CAST } from "./depth.js";

const f = (n) => Math.round(n * 1000) / 1000;
const pick = (list, r) => list[Math.floor(r() * list.length)];
export const BAG_TONES = ["#8f8062", "#9b8b6a", "#857757", "#a39474", "#7a6d50"];
const WOOD = ["#5e4a33", "#6a543a", "#54412c", "#725b40", "#4a3926"];
const BRICKS = ["#7d4a38", "#8a5542", "#6b3f31", "#94685a", "#77716a", "#8b857b"];
const STONES = ["#77716a", "#8b857b", "#69645d", "#97917f"];

/** Tache irrégulière autour d'un point : attribut d, bord lissé. */
export function blot(cx, cy, r, rand, rough = 0.18, n = 14) {
  const pts = Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2, q = r * (1 - rough + rand() * rough * 2);
    return [cx + Math.cos(a) * q, cy + Math.sin(a) * q];
  });
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], m0 = mid(pts[n - 1], pts[0]);
  let d = `M${f(m0[0])} ${f(m0[1])}`;
  pts.forEach((p, k) => { const m = mid(p, pts[(k + 1) % n]); d += `Q${f(p[0])} ${f(p[1])} ${f(m[0])} ${f(m[1])}`; });
  return d + "Z";
}

/** Contour d'un sac de sable (centre, angle en radians, longueur, largeur). */
export function bagPath(x, y, a, L, W) {
  const c = Math.cos(a), s = Math.sin(a), p = (u, v) => `${f(x + u * c - v * s)} ${f(y + u * s + v * c)}`;
  const l = L / 2, w = W / 2;
  return `M${p(-l * 0.8, -w * 0.85)}Q${p(0, -w * 1.2)} ${p(l * 0.8, -w * 0.85)}Q${p(l * 1.2, 0)} ${p(l * 0.8, w * 0.85)}Q${p(0, w * 1.2)} ${p(-l * 0.8, w * 0.85)}Q${p(-l * 1.2, 0)} ${p(-l * 0.8, -w * 0.85)}Z`;
}

/** z : hauteur du dessus des sacs (cases). */
/**
 * Rangée de sacs : ombre au sol, toile, couture, reflet côté lumière. Un tracé par teinte.
 * @param {{x:number, y:number, a:number, L?:number, W?:number}[]} bags
 */
export function bagRow(bags, rand, { snow = false, z = 0.24 } = {}) {
  if (!bags.length) return "";
  const tones = new Map(BAG_TONES.map((t) => [t, ""]));
  let all = "", light = "", seam = "", white = "";
  for (const b of bags) {
    const L = b.L ?? 0.46, W = b.W ?? 0.27, d = bagPath(b.x, b.y, b.a, L, W), t = pick(BAG_TONES, rand);
    tones.set(t, tones.get(t) + d);
    all += d;
    light += bagPath(b.x - 0.025, b.y - 0.03, b.a, L * 0.62, W * 0.42);
    const c = Math.cos(b.a), s = Math.sin(b.a), u = L * 0.36, v = W * 0.32;
    seam += `M${f(b.x + u * c + v * s)} ${f(b.y + u * s - v * c)}L${f(b.x + u * c - v * s)} ${f(b.y + u * s + v * c)}`;
    if (snow && rand() < 0.75) white += bagPath(b.x - 0.03, b.y - 0.035, b.a, L * (0.6 + rand() * 0.3), W * 0.6);
  }
  return `<path ${CAST} d="${all}" transform="translate(0.05 0.07)" fill="#0c0805" fill-opacity="0.5"/>`
    + [...tones].filter(([, d]) => d).map(([t, d]) => up(`${z}~${f(z * 0.35)}`, `<path d="${d}" fill="${t}"/>`, "cloth")).join("")
    + `<path d="${all}" fill="none" stroke="#2a2115" stroke-width="0.028"/>`
    + `<path d="${light}" fill="#d8c9a2" fill-opacity="0.3"/>`
    + `<path d="${seam}" stroke="#4a3d28" stroke-width="0.02" fill="none"/>`
    + (white ? `<path d="${white}" fill="#eef3f8" fill-opacity="0.85"/>` : "");
}

const line = (d, color, w, extra = "") => `<path d="${d}" stroke="${color}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const rect = (x, y, w, h, fill, stroke = "#1d150d", sw = 0.025, rx = 0.02) => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
const disc = (x, y, r, fill, extra = "") => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"${extra}/>`;

/** Planche (ou rondin) avec son fil et sa lumière. */
function plank(x, y, w, h, r, z = 0.05) {
  const along = w > h;
  let out = up(z, rect(x, y, w, h, pick(WOOD, r), "#1f160c", 0.02), "wood");
  for (let k = 1; k < 3; k++) {
    const t = k / 3 + (r() - 0.5) * 0.1;
    out += along ? line(`M${f(x + 0.04)} ${f(y + h * t)}H${f(x + w - 0.04 - r() * w * 0.3)}`, "#000", 0.012, ` stroke-opacity="0.3"`)
      : line(`M${f(x + w * t)} ${f(y + 0.04)}V${f(y + h - 0.04 - r() * h * 0.3)}`, "#000", 0.012, ` stroke-opacity="0.3"`);
  }
  return out + line(along ? `M${f(x + 0.03)} ${f(y + 0.02)}H${f(x + w - 0.03)}` : `M${f(x + 0.02)} ${f(y + 0.03)}V${f(y + h - 0.03)}`, "#fff", 0.018, ` stroke-opacity="0.16"`);
}

/** Pierre ou brique cassée, posée de travers. */
function chunk(x, y, s, r, tones) {
  const a = r() * 360, w = s * (0.8 + r() * 0.8), h = s * (0.5 + r() * 0.4);
  return `<g transform="translate(${f(x)} ${f(y)})">`
    + `<rect x="${f(-w / 2 + 0.03)}" y="${f(-h / 2 + 0.045)}" width="${f(w)}" height="${f(h)}" fill="#0c0805" fill-opacity="0.45" transform="rotate(${f(a)})"/>`
    + `<g transform="rotate(${f(a)})"><path data-z="+${f(h * 0.7)}~${f(h * 0.4)}" data-m="stone" d="M${f(-w / 2)} ${f(-h / 2)}L${f(w * 0.4)} ${f(-h / 2)}L${f(w / 2)} ${f(-h * 0.1)}L${f(w * 0.42)} ${f(h / 2)}L${f(-w * 0.45)} ${f(h * 0.42)}Z" fill="${pick(tones, r)}" stroke="#231a13" stroke-width="0.02"/>`
    + `<path d="M${f(-w * 0.4)} ${f(-h * 0.3)}H${f(w * 0.3)}" stroke="#fff" stroke-opacity="0.18" stroke-width="0.02"/></g></g>`;
}

const bolt = (pts) => pts.map(([x, y]) => disc(x, y, 0.028, "#1a1614")).join("");

/* -------------------------------------------- */

function crater(seed) {
  const r = mulberry32(seed * 7 + 3), c = 1.5;
  let rays = "", clods = "", light = "";
  // Terre projetée : giclées en étoile et mottes.
  for (let k = 0; k < 38; k++) {
    const a = r() * Math.PI * 2, d0 = 0.9, d1 = 1.12 + r() * r() * 0.4, w = 0.05 + r() * 0.12, ca = Math.cos(a), sa = Math.sin(a);
    rays += `M${f(c + ca * d0 - sa * w)} ${f(c + sa * d0 + ca * w)}L${f(c + ca * d1)} ${f(c + sa * d1)}L${f(c + ca * d0 + sa * w)} ${f(c + sa * d0 - ca * w)}Z`;
  }
  for (let k = 0; k < 80; k++) {
    const a = r() * Math.PI * 2, d = 0.9 + r() * r() * 0.55, s = 0.02 + r() * r() * 0.085, x = c + Math.cos(a) * d, y = c + Math.sin(a) * d;
    clods += blot(x, y, s, r, 0.3, 6);
    light += blot(x - s * 0.3, y - s * 0.35, s * 0.45, r, 0.2, 5);
  }
  // Même contour pour toutes les courbes de niveau : la cuvette garde sa forme en descendant.
  const shape = r() * 1e6, ring = (x, y, q) => blot(x, y, q, mulberry32(shape), 0.15, 17);
  let out = `<path d="${rays}" fill="#1e140b" fill-opacity="0.38"/>`
    + `<path d="${ring(c + 0.03, c + 0.04, 1.2)}" fill="#1c130b" fill-opacity="0.2"/>`
    + `<path d="${ring(c, c, 1.12)}" fill="#5b4733" fill-opacity="0.5"/>`
    + `<path d="${ring(c - 0.03, c - 0.035, 1.07)}" fill="#8a7053" fill-opacity="0.28"/>`
    + `<path d="${ring(c, c, 0.98)}" fill="#3e2e1f" fill-opacity="0.95"/>`;
  // Cuvette : la pente nord-ouest est dans l'ombre, la pente sud-est prend la lumière.
  out += `<path d="${ring(c + 0.03, c + 0.035, 0.93)}" fill="#6d573f" fill-opacity="0.55"/>`;
  for (let k = 0; k < 9; k++) {
    const t = k / 9;
    out += `<path d="${ring(c - 0.075 + t * 0.06, c - 0.085 + t * 0.07, 0.9 * (1 - t * 0.72))}" fill="#130c06" fill-opacity="0.13"/>`;
  }
  // Coulées de terre le long de la pente.
  let runs = "";
  for (let k = 0; k < 16; k++) { const a = r() * Math.PI * 2, d = 0.9 - r() * 0.1, e = 0.45 + r() * 0.25; runs += `M${f(c + Math.cos(a) * d)} ${f(c + Math.sin(a) * d)}L${f(c + Math.cos(a + 0.08) * e)} ${f(c + Math.sin(a + 0.08) * e)}`; }
  out += line(runs, "#1a110a", 0.025, ` stroke-opacity="0.4"`);
  if (seed % 3) {
    const q = 0.36 + r() * 0.18, s2 = r() * 1e6, pool = (x, y, k) => blot(x, y, k, mulberry32(s2), 0.13, 11);
    out += `<path d="${pool(c, c, q + 0.05)}" fill="#1b140c" fill-opacity="0.8"/><path d="${pool(c, c, q)}" fill="#39402f"/>`
      + `<path d="${pool(c - 0.03, c - 0.03, q * 0.78)}" fill="#4b5440" fill-opacity="0.7"/>`
      + `<path d="M${f(c - q * 0.5)} ${f(c + q * 0.2)}q${f(q * 0.4)} ${f(q * 0.2)} ${f(q * 0.85)} -0.02M${f(c - q * 0.25)} ${f(c - q * 0.35)}q${f(q * 0.3)} -0.05 ${f(q * 0.5)} 0.03" stroke="#b9c0a4" stroke-opacity="0.5" stroke-width="0.022" fill="none" stroke-linecap="round"/>`;
  }
  return out + `<path d="${clods}" transform="translate(0.02 0.03)" fill="#0f0a05" fill-opacity="0.5"/><path data-z="+0.05~0.01" d="${clods}" fill="#4c3a28"/><path d="${light}" fill="#8f7759" fill-opacity="0.7"/>`;
}

function rubble(seed) {
  const r = mulberry32(seed * 11 + 5), tones = seed % 2 ? BRICKS : STONES;
  let out = `<path data-z="0.16~0" d="${blot(1.5, 1.5, 1.15, r, 0.22)}" fill="#4a4038" fill-opacity="0.4"/><path d="${blot(1.5, 1.5, 0.8, r, 0.25)}" fill="#5c5148" fill-opacity="0.45"/>`;
  for (let k = 0; k < 60; k++) {
    const a = r() * Math.PI * 2, d = Math.pow(r(), 0.7) * 1.35;
    out += chunk(1.5 + Math.cos(a) * d, 1.5 + Math.sin(a) * d, 0.07 + r() * 0.15 * (1.3 - d * 0.5), r, tones);
  }
  for (let k = 0; k < 3; k++) out += `<g transform="translate(${f(0.8 + r() * 1.4)} ${f(0.8 + r() * 1.4)}) rotate(${f(r() * 360)})">${plank(-0.5, -0.05, 0.7 + r() * 0.5, 0.1, r, 0.2)}</g>`;
  return out;
}

/** Dallage crevé d'une maison en ruine (6 × 5 cases). */
function ruinfloor(seed) {
  const r = mulberry32(seed * 13 + 1), wood = seed % 2 === 1;
  let out = up(0.01, rect(0.05, 0.05, 5.9, 4.9, "#3a332c", "none", 0, 0.1), "earth");
  if (wood) {
    for (let y = 0.1; y < 4.85; y += 0.25) for (let x = 0.1; x < 5.8;) {
      const L = Math.min(5.9 - x, 0.8 + r() * 1.4);
      if (r() > 0.2) out += plank(x, y, L - 0.02, 0.23, r);
      x += L;
    }
  } else {
    for (let y = 0.1; y < 4.7; y += 0.6) for (let x = 0.1; x < 5.7; x += 0.58) if (r() > 0.17) out += up(0.06, rect(x + r() * 0.03, y + r() * 0.03, 0.54, 0.56, pick(STONES, r), "#2c2722", 0.02, 0.03), "stone");
  }
  for (let k = 0; k < 7; k++) out += `<path d="${blot(0.5 + r() * 5, 0.5 + r() * 4, 0.3 + r() * 0.6, r, 0.35)}" fill="#3c2e20" fill-opacity="0.75"/>`;
  for (let k = 0; k < 75; k++) { const x = 0.15 + r() * 5.7, y = 0.15 + r() * 4.7; out += chunk(x, y, 0.05 + r() * 0.15, r, BRICKS); }
  return out;
}

function splinter(seed) {
  const r = mulberry32(seed * 17 + 9), c = 1.25, R = 0.27 + r() * 0.1;
  let roots = "", jag = "", burn = "";
  // Pied évasé : contreforts courts, en coin, qui s'enfoncent dans la boue.
  for (let k = 0; k < 7; k++) { const a = (k / 7) * 6.28 + r() * 0.7, L = R + 0.06 + r() * 0.2, h = 0.2 + r() * 0.12; roots += `M${f(c + Math.cos(a - h) * R)} ${f(c + Math.sin(a - h) * R)}Q${f(c + Math.cos(a) * R * 1.1)} ${f(c + Math.sin(a) * R * 1.1)} ${f(c + Math.cos(a + 0.1) * L)} ${f(c + Math.sin(a + 0.1) * L)}Q${f(c + Math.cos(a + 0.1) * R * 1.1)} ${f(c + Math.sin(a + 0.1) * R * 1.1)} ${f(c + Math.cos(a + h) * R)} ${f(c + Math.sin(a + h) * R)}Z`; }
  let out = `<path d="${blot(c, c, R + 0.42, r, 0.25)}" fill="#120b06" fill-opacity="0.3"/>`, chips = "";
  for (let k = 0; k < 22; k++) { const a = r() * 6.28, d = R + 0.1 + r() * 0.75, b = r() * 6.28, L = 0.05 + r() * 0.13; chips += `M${f(c + Math.cos(a) * d)} ${f(c + Math.sin(a) * d)}l${f(Math.cos(b) * L)} ${f(Math.sin(b) * L)}`; }
  out += line(chips, "#20160d", 0.05) + line(chips, "#9b8260", 0.025);
  // Un fût abattu à côté, deux fois sur trois.
  if (seed % 3) {
    const a = r() * 360, L = 0.75;
    let br = "";
    for (let k = 0; k < 4; k++) { const x = 0.25 + r() * L, s = r() < 0.5 ? -1 : 1; br += `M${f(x)} 0L${f(x + 0.18)} ${f(s * (0.2 + r() * 0.2))}`; }
    out += `<g transform="translate(${c} ${c}) rotate(${f(a)}) translate(${f(R + 0.05)} 0)">${line(br, "#1e1610", 0.07)}${line(br, "#4d3f31", 0.04)}`
      + `<path data-z="0.2~0.05" data-m="wood" d="M0 -0.12L${f(L)} -0.08L${f(L + 0.1)} -0.02L${f(L - 0.04)} 0.02L${f(L + 0.05)} 0.08L0 0.13L0.08 0.05L-0.05 0Z" fill="#46392c" stroke="#1a120b" stroke-width="0.03"/>${line(`M0.08 -0.05H${f(L)}M0.1 0.04H${f(L * 0.8)}`, "#8a7760", 0.018, ` stroke-opacity="0.7"`)}</g>`;
  }
  out += `<path data-z="0.35~0.05" data-m="wood" d="${roots}" fill="#3a2e23" stroke="#120c07" stroke-width="0.03"/>`;
  const n = 22;
  for (let k = 0; k < n; k++) { const a = (k / n) * 6.28, q = k % 2 ? R * (0.6 + r() * 0.22) : R * (0.78 + r() * 0.24); jag += `${k ? "L" : "M"}${f(c + Math.cos(a) * q)} ${f(c + Math.sin(a) * q)}`; }
  for (let k = 0; k < 7; k++) burn += `M${f(c + (r() - 0.5) * R)} ${f(c + (r() - 0.5) * R)}l${f((r() - 0.5) * 0.12)} ${f((r() - 0.5) * 0.12)}`;
  return out + up("0.95~0.75", disc(c, c, R * 1.08, "#2a2019", ` stroke="#120c07" stroke-width="0.035"`), "wood")
    + `<path data-z="+0.12~-0.1" d="${jag}Z" fill="#a08765" stroke="#3a2b1c" stroke-width="0.022"/>${disc(c, c, R * 0.42, "#6a5338")}${disc(c, c, R * 0.2, "#22180f")}` + line(burn, "#1a120b", 0.025);
}

function ladder(seed) {
  const r = mulberry32(seed + 21);
  let out = "";
  for (let k = 0; k < 7; k++) if (k === 0 || k === 6 || r() > 0.06) out += plank(0.1, 0.12 + k * 0.235, 0.6, 0.075, r, 0.06);
  return plank(0.1, 0.03, 0.085, 1.74, r, 0.08) + plank(0.615, 0.03, 0.085, 1.74, r, 0.08) + out;
}

/** Arc de sacs autour d'un centre, de l'angle a0 à a1 (degrés, 0 : à droite, sens horaire). */
function bagArc(cx, cy, R, a0, a1, r, z = 0.24) {
  const n = Math.max(2, Math.round((Math.abs(a1 - a0) * Math.PI / 180 * R) / 0.42)), bags = [];
  for (let k = 0; k <= n; k++) { const a = (a0 + (a1 - a0) * (k / n)) * Math.PI / 180; bags.push({ x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R, a: a + Math.PI / 2 + (r() - 0.5) * 0.15 }); }
  return bagRow(bags, r, { z });
}
const ammoBox = (x, y, a, r) => `<g transform="translate(${x} ${y}) rotate(${a})">${up(0.18, rect(-0.2, -0.12, 0.4, 0.24, pick(["#4c5138", "#565a3e", "#5a4a30"], r)), "metal")}${line("M-0.2 0H0.2M-0.06 -0.12V0.12", "#25271a", 0.02)}</g>`;

function mgnest(seed) {
  const r = mulberry32(seed + 31);
  let floor = `<path d="${blot(1.5, 1.55, 1.0, r, 0.08)}" fill="#33261a"/>`;
  for (let y = 0.95; y < 2.35; y += 0.2) { const h = Math.sqrt(Math.max(0, 0.85 ** 2 - (y - 1.5) ** 2)); floor += plank(1.5 - h, y, h * 2, 0.17, r, 0.06); }
  const gun = up(0.2, line("M1.5 1.35L1.12 1.86M1.5 1.35L1.88 1.86M1.5 1.35L1.5 0.95", "#15130f", 0.09), "metal") + line("M1.5 1.35L1.12 1.86M1.5 1.35L1.88 1.86", "#4e4c45", 0.045)
    + up("0.5~0.42", rect(1.41, 0.35, 0.18, 0.72, "#4b4e45", "#121110", 0.03, 0.08), "metal") + line("M1.46 0.42V1.02", "#8d9183", 0.025, ` stroke-opacity="0.7"`)
    + up(0.46, rect(1.47, 0.12, 0.06, 0.26, "#22211f", "#0c0b0a", 0.015), "metal") + up(0.52, rect(1.39, 1.05, 0.22, 0.42, "#3b3d37", "#121110", 0.03), "metal") + rect(1.42, 1.47, 0.16, 0.1, "#5e4a33");
  let belt = "";
  for (let k = 0; k < 9; k++) belt += rect(1.62 + k * 0.045, 1.17 + Math.sin(k * 0.7) * 0.03, 0.032, 0.1, "#b08d3e", "#4a3812", 0.008, 0.01);
  let brass = "";
  for (let k = 0; k < 16; k++) brass += `<rect x="-0.03" y="-0.01" width="0.06" height="0.02" fill="#c09a48" transform="translate(${f(1.7 + r() * 0.5)} ${f(1.5 + r() * 0.6)}) rotate(${f(r() * 360)})"/>`;
  return floor + ammoBox(2.12, 1.27, 8, r) + ammoBox(0.92, 1.4, -14, r) + ammoBox(1.0, 1.72, 20, r) + brass + bagArc(1.5, 1.5, 1.25, 145, 395, r, 0.45) + bagArc(1.5, 1.5, 1.02, 175, 257, r, 0.55) + bagArc(1.5, 1.5, 1.02, 283, 365, r, 0.55) + belt + gun;
}

function howitzer(seed) {
  const r = mulberry32(seed + 41);
  const wheel = (x) => up("0.75~0.3", rect(x, 1.45, 0.26, 1.15, "#3a2d1f", "#120d08", 0.035, 0.08), "wood") + line(Array.from({ length: 8 }, (_, k) => `M${x + 0.03} ${f(1.55 + k * 0.135)}h0.2`).join(""), "#6d5a42", 0.025);
  return up("0.3~0.2", line("M1.02 2.1L0.72 4.0M1.58 2.1L1.88 4.0", "#15110c", 0.2), "metal") + line("M1.02 2.1L0.72 4.0M1.58 2.1L1.88 4.0", "#4d5140", 0.13)
    + up(0.12, rect(0.55, 3.95, 0.34, 0.16, "#34362b"), "metal") + up(0.12, rect(1.71, 3.95, 0.34, 0.16, "#34362b"), "metal") + up(0.42, rect(0.35, 1.93, 1.9, 0.17, "#3c3f33"), "metal") + wheel(0.14) + wheel(2.2)
    + `<path data-z="1.05" data-m="metal" d="M0.42 1.42L1.0 1.28H1.6L2.18 1.42V1.56H0.42Z" fill="#5b604c" stroke="#15140f" stroke-width="0.035"/>${bolt([[0.55, 1.49], [0.85, 1.46], [1.75, 1.46], [2.05, 1.49]])}`
    + up(0.6, rect(1.1, 1.3, 0.4, 1.3, "#4a4e3f", "#15140f", 0.035, 0.05), "metal") + up("0.85~0.7", rect(1.17, 0.12, 0.26, 1.35, "#555a48", "#15140f", 0.035, 0.05), "metal") + up("0.9~0.72", rect(1.12, 0.08, 0.36, 0.16, "#3d4035", "#15140f", 0.03), "metal")
    + line("M1.24 0.3V1.4", "#a0a68c", 0.03, ` stroke-opacity="0.6"`) + up(0.65, rect(1.14, 2.55, 0.32, 0.24, "#2c2e27", "#0f0e0b", 0.03), "metal") + disc(1.62, 2.4, 0.1, "none", ` stroke="#23241d" stroke-width="0.04"`)
    + `<path d="${blot(0.9, 1.8, 0.14, r, 0.3, 8)}${blot(1.7, 3.1, 0.1, r, 0.3, 8)}" fill="#7a4526" fill-opacity="0.55"/>`;
}

function tank(seed) {
  const r = mulberry32(seed + 51), W = 5;
  const track = (x) => {
    let out = up(1.2, rect(x, 0.35, 0.95, 7.3, "#2d2924", "#0d0b09", 0.05, 0.4), "metal");
    for (let y = 0.6; y < 7.4; y += 0.27) if (r() > 0.03) out += up(1.24, rect(x + 0.05, y, 0.85, 0.2, pick(["#4a443b", "#544c40", "#403a32", "#5b4632"], r), "#14110e", 0.02, 0.02), "metal") + line(`M${f(x + 0.1)} ${f(y + 0.05)}h0.74`, "#a59a86", 0.018, ` stroke-opacity="0.35"`);
    return out;
  };
  let out = up(1.1, rect(1.35, 0.9, 2.3, 6.3, "#4b4c3e", "#11100c", 0.05, 0.1), "metal");
  // Casemates latérales et leurs canons.
  for (const s of [-1, 1]) {
    out += `<g transform="translate(${W / 2} 0) scale(${s} 1)">${rect(2.05, 2.05, 0.2, 0.18, "#23221d")}<path data-z="0.95" data-m="metal" d="M1.9 2.35L2.4 2.75V3.9L1.9 4.3Z" fill="#54563f" stroke="#11100c" stroke-width="0.05"/>`
      + `<g transform="translate(2.2 2.8) rotate(12)">${up("0.75~0.65", rect(-0.07, -1.0, 0.14, 1.1, "#3a3b31", "#0f0e0b", 0.03), "metal")}</g></g>`;
  }
  out += track(0.42) + track(3.63);
  // Caisse : plaques rivetées, poste de pilotage, trappes.
  out += up(1.4, rect(1.5, 1.5, 2.0, 4.9, "#565847", "#1a1913", 0.03, 0.05), "metal") + up(1.7, rect(1.75, 0.75, 1.5, 1.15, "#626450", "#141310", 0.045, 0.05), "metal") + rect(1.95, 0.8, 0.4, 0.13, "#0f0e0c") + rect(2.65, 0.8, 0.4, 0.13, "#0f0e0c")
    + line("M1.5 2.7H3.5M1.5 4.1H3.5M1.5 5.4H3.5", "#24231b", 0.03);
  const riv = [];
  for (const y of [2.6, 2.8, 4.0, 4.2, 5.3, 5.5]) for (let x = 1.62; x < 3.45; x += 0.22) riv.push([x, y]);
  out += bolt(riv) + up(1.48, rect(2.15, 2.95, 0.7, 0.75, "#4a4c3c", "#15140f", 0.035, 0.05), "metal") + line("M2.25 3.3H2.75", "#23221b", 0.05);
  // Croix peinte, écaillée.
  out += `<path d="M2.42 5.62H2.58V5.85H2.86V6.0H2.58V6.36H2.42V6.0H2.14V5.85H2.42Z" fill="#b9b09a" fill-opacity="0.75"/>`;
  // Impact : tôle ouverte, noircie, et rouille.
  const x = 1.95 + r() * 1.0, y = 4.5 + r() * 0.4;
  out += `<path d="${blot(x, y, 0.85, r, 0.3)}" fill="#0d0a08" fill-opacity="0.45"/><path data-z="+-0.7" d="${blot(x, y, 0.42, r, 0.38, 11)}" fill="#090706" stroke="#7d5a3c" stroke-width="0.05"/>${line(`M${f(x - 0.2)} ${f(y + 0.05)}l0.35 0.1M${f(x - 0.05)} ${f(y - 0.2)}l0.1 0.35`, "#4a3a2c", 0.05)}`;
  for (let k = 0; k < 13; k++) out += `<path d="${blot(0.6 + r() * 3.8, 0.8 + r() * 6.4, 0.08 + r() * 0.24, r, 0.4, 9)}" fill="#7c4222" fill-opacity="${f(0.25 + r() * 0.3)}"/>`;
  return out + line("M1.6 1.55V6.3M1.8 0.82V1.8", "#c3c5a8", 0.03, ` stroke-opacity="0.4"`);
}

function dugout(seed) {
  const r = mulberry32(seed + 61);
  let out = `<path data-z="0.35~0.05" data-m="earth" d="M0.05 0.3Q1.5 -0.1 2.95 0.3L2.95 2.3H0.05Z" fill="#46341f" fill-opacity="0.85"/>` + rect(0.25, 0.3, 2.5, 1.85, "#2b2016", "#120c07", 0.04);
  // Toit : rondins, tôle ondulée rouillée par-dessus une partie.
  for (let y = 0.34; y < 2.0; y += 0.24) out += up("0.55~0.42", rect(0.3, y, 2.4, 0.22, pick(WOOD, r), "#1a120a", 0.025, 0.1), "wood") + line(`M0.4 ${f(y + 0.06)}H2.6`, "#fff", 0.025, ` stroke-opacity="0.14"`);
  const tx = 0.45 + r() * 0.5;
  out += `<g transform="translate(${f(tx)} 0.5) rotate(${f((r() - 0.5) * 9)})">${up(0.58, rect(0, 0, 1.45, 1.05, "#6e6258", "#1b1612", 0.035), "metal")}`;
  for (let x = 0.07; x < 1.42; x += 0.1) out += up("+-0.025", line(`M${f(x)} 0.03V1.02`, "#33291f", 0.035, ` stroke-opacity="0.75"`)) + line(`M${f(x + 0.045)} 0.03V1.02`, "#b3a392", 0.022, ` stroke-opacity="0.5"`);
  out += `<path d="${blot(0.5, 0.4, 0.32, r, 0.35)}${blot(1.1, 0.75, 0.24, r, 0.35)}" fill="#87451f" fill-opacity="0.55"/></g>`;
  out += bagRow([0.3, 0.75, 1.2, 1.65, 2.1, 2.55].map((x) => ({ x: x + (r() - 0.5) * 0.06, y: 0.2 + (r() - 0.5) * 0.05, a: (r() - 0.5) * 0.2 })), r, { z: 0.7 })
    + bagRow([0.6, 1.05, 1.5].map((y) => ({ x: 0.16, y, a: Math.PI / 2 + (r() - 0.5) * 0.2 })).concat([0.6, 1.05, 1.5].map((y) => ({ x: 2.84, y, a: Math.PI / 2 + (r() - 0.5) * 0.2 }))), r, { z: 0.5 });
  // Entrée : cadre de bois, marches qui descendent dans le noir.
  out += up(-1.1, rect(1.0, 1.75, 1.0, 0.8, "#080504", "#120c07", 0.03), "wood");
  for (let k = 0; k < 3; k++) out += `<rect data-z="${f(-0.25 - k * 0.28)}" data-m="wood" x="1.08" y="${f(2.4 - k * 0.19)}" width="0.84" height="0.13" fill="#6a543a" fill-opacity="${f(0.9 - k * 0.32)}"/>`;
  return out + plank(0.88, 1.68, 0.14, 0.9, r, 0.3) + plank(1.98, 1.68, 0.14, 0.9, r, 0.3) + plank(0.82, 1.6, 1.36, 0.16, r, 0.62);
}

function hedgehog(seed) {
  const r = mulberry32(seed + 71);
  let back = "", front = "", wire = "";
  for (let k = 0; k < 6; k++) { const x = 0.3 + k * 0.4, d = 0.12 + r() * 0.08; back += `M${f(x - d)} 0.1L${f(x + d)} 1.1`; front += `M${f(x + d)} 0.1L${f(x - d)} 1.1`; }
  for (let k = 0; k <= 60; k++) { const x = 0.15 + k * 0.0385, y = 0.6 + Math.sin(k * 0.95) * 0.36; wire += `${k ? "L" : "M"}${f(x)} ${f(y)}`; }
  return up("0.42~0.32", line(back, "#1a120a", 0.12), "wood") + line(back, "#5e4a33", 0.075) + up("0.5~0.36", line("M0.1 0.6H2.5", "#1a120a", 0.17), "wood") + line("M0.1 0.6H2.5", "#6a543a", 0.115) + line("M0.15 0.57H2.45", "#a08a66", 0.02, ` stroke-opacity="0.6"`)
    + up("0.55~0.45", line(front, "#1a120a", 0.12), "wood") + line(front, "#6d573c", 0.075) + line(wire, "#17120e", 0.035) + line(wire, "#867a70", 0.016);
}

function grave(seed) {
  const r = mulberry32(seed + 81);
  return `<path data-z="0.2~0" data-m="earth" d="${blot(0.7, 1.15, 0.5, r, 0.12)}" fill="#3b2c1d"/><path d="${blot(0.67, 1.1, 0.38, r, 0.12)}" fill="#5f4a34" fill-opacity="0.8"/>`
    + `<g transform="rotate(${f((r() - 0.5) * 22)} 0.7 0.7)">` + plank(0.62, 0.08, 0.16, 1.05, r, 0.28) + plank(0.28, 0.32, 0.84, 0.15, r, 0.33) + line("M0.62 0.32L0.78 0.47M0.78 0.32L0.62 0.47", "#b3a27c", 0.025) + "</g>"
    + (seed % 2 ? up("0.38~0.2", disc(0.72, 1.2, 0.17, "#4c5140", ` stroke="#15140f" stroke-width="0.03"`), "metal") + disc(0.68, 1.16, 0.09, "#7a8069", ` fill-opacity="0.7"`) : "");
}

function shrine(seed) {
  const r = mulberry32(seed + 91);
  let out = "";
  for (const [q, t, z] of [[0.1, "#625c53", 0.15], [0.38, "#77716a", 0.3], [0.66, "#8b857b", 0.6]]) out += up(z, rect(q, q, 3 - 2 * q, 3 - 2 * q, t, "#26211c", 0.04, 0.05), "stone") + line(`M${q + 0.05} ${q + 0.06}H${2.95 - q}M${q + 0.05} ${q + 0.06}V${2.95 - q}`, "#fff", 0.025, ` stroke-opacity="0.2"`);
  out += up("+-0.03", line("M0.4 1.2L0.9 1.35L1.05 1.7M2.6 2.2L2.2 2.05M1.9 0.4L1.95 0.85", "#2e2923", 0.025));
  // Gisant de bronze : croix, auréole, coulures de rouille et de cire.
  out += up("0.68~0.62", disc(1.5, 1.32, 0.44, "none", ` stroke="#2a2010" stroke-width="0.13"`), "metal") + disc(1.5, 1.32, 0.44, "none", ` stroke="#9a7c3c" stroke-width="0.08"`)
    + `<path data-z="0.72~0.64" data-m="metal" d="M1.39 0.7H1.61V1.2H2.05V1.42H1.61V2.32H1.39V1.42H0.95V1.2H1.39Z" fill="#7d6434" stroke="#1f1609" stroke-width="0.04"/>` + line("M1.44 0.76V2.25M1.0 1.25H2.0", "#d8bd74", 0.025, ` stroke-opacity="0.7"`)
    + `<path d="${blot(1.5, 2.3, 0.3, r, 0.3)}" fill="#6d1f17" fill-opacity="0.5"/>`;
  for (let k = 0; k < 15; k++) {
    const side = k % 3, x = side === 0 ? 0.24 : side === 1 ? 2.76 : 0.5 + r() * 2, y = side === 2 ? 2.76 : 0.5 + r() * 2.1;
    out += disc(x, y, 0.17, "#ffb347", ` fill-opacity="0.16"`) + disc(x, y, 0.1, "#ffcf70", ` fill-opacity="0.25"`) + up("+0.12", disc(x, y, 0.055, "#e8dcc0", ` stroke="#5a4c34" stroke-width="0.015"`)) + disc(x, y, 0.024, "#fff3b0");
  }
  for (let k = 0; k < 10; k++) out += chunk(0.2 + r() * 2.6, 0.2 + r() * 2.6, 0.06 + r() * 0.08, r, STONES);
  return out;
}

/** Grand calvaire abattu : une croix de fer et de bois, brisée. */
function calvary(seed) {
  const r = mulberry32(seed + 101);
  let out = `<path data-z="0.15~0" data-m="earth" d="${blot(1.75, 4.5, 0.6, r, 0.2)}" fill="#3b2c1d" fill-opacity="0.8"/>`;
  out += up("0.32~0.28", rect(1.5, 0.15, 0.5, 4.5, "#4d3d2b", "#140e08", 0.05), "wood") + up("0.36~0.32", rect(0.15, 1.2, 3.2, 0.48, "#554430", "#140e08", 0.05), "wood");
  let grain = "";
  for (let k = 0; k < 9; k++) { const x = 1.55 + r() * 0.4, y = 0.3 + r() * 3.2; grain += `M${f(x)} ${f(y)}v${f(0.4 + r() * 0.8)}`; }
  for (let k = 0; k < 7; k++) { const x = 0.25 + r() * 2.2, y = 1.26 + r() * 0.36; grain += `M${f(x)} ${f(y)}h${f(0.3 + r() * 0.5)}`; }
  out += line(grain, "#1d140c", 0.022, ` stroke-opacity="0.7"`) + line("M1.55 0.22V4.55M0.22 1.26H1.45M2.05 1.26H3.28", "#c0a880", 0.03, ` stroke-opacity="0.4"`);
  for (const [x, y, w, h] of [[1.44, 0.5, 0.62, 0.14], [1.44, 2.3, 0.62, 0.14], [0.45, 1.14, 0.14, 0.6], [2.9, 1.14, 0.14, 0.6]]) out += up(0.4, rect(x, y, w, h, "#34302b", "#0f0d0b", 0.025), "metal");
  out += bolt([[1.55, 0.57], [1.95, 0.57], [1.55, 2.37], [1.95, 2.37], [0.52, 1.25], [0.52, 1.62], [2.97, 1.25], [2.97, 1.62]])
    + up(0.44, rect(1.36, 1.06, 0.78, 0.76, "#5d4f3a", "#120d08", 0.04), "wood") + up("0.5~0.45", disc(1.75, 1.44, 0.24, "#80683a", ` stroke="#1f1609" stroke-width="0.04"`), "metal") + line("M1.75 1.27V1.61M1.62 1.39H1.88", "#e0c680", 0.04);
  return out + line("M1.45 3.4l0.25 0.12l-0.1 0.1l0.42 0.1", "#0c0805", 0.05);
}

function shells(seed) {
  const r = mulberry32(seed + 111);
  let out = plank(0.08, 0.72, 1.2, 0.12, r) + plank(0.08, 0.2, 1.2, 0.12, r);
  for (let k = 0; k < 6; k++) {
    const x = 0.12 + k * 0.19, y = 0.08 + r() * 0.05;
    out += `<path data-z="0.17~0.06" data-m="metal" d="M${f(x)} ${f(y + 0.95)}V${f(y + 0.36)}Q${f(x + 0.01)} ${f(y + 0.12)} ${f(x + 0.085)} ${f(y)}Q${f(x + 0.16)} ${f(y + 0.12)} ${f(x + 0.17)} ${f(y + 0.36)}V${f(y + 0.95)}Z" fill="${k % 3 === 1 ? "#6b3a2b" : "#5e6150"}" stroke="#14130f" stroke-width="0.025"/>`
      + rect(x, y + 0.55, 0.17, 0.4, "#a8863e", "#2e2410", 0.02, 0.01) + line(`M${f(x + 0.045)} ${f(y + 0.3)}v0.62`, "#fff", 0.02, ` stroke-opacity="0.35"`);
  }
  return out;
}

function bones(seed) {
  const r = mulberry32(seed + 121), ink = (d, w) => up("0.05~0.01", line(d, "#2b2318", w + 0.03), "stone") + line(d, "#cfc4a6", w);
  let ribs = "M0.62 0.5H1.1";
  for (let k = 0; k < 5; k++) { const x = 0.66 + k * 0.09; ribs += `M${f(x)} 0.5Q${f(x + 0.08)} ${f(0.3 + k * 0.012)} ${f(x + 0.02)} 0.24M${f(x)} 0.5Q${f(x + 0.08)} ${f(0.7 - k * 0.012)} ${f(x + 0.02)} 0.76`; }
  return `<path d="${blot(0.85, 0.5, 0.48, r, 0.25)}" fill="#2c2015" fill-opacity="0.55"/>` + ink(`M1.12 0.42L1.45 0.28L1.62 0.4M1.12 0.58L1.4 0.72L1.66 0.68M0.62 0.36L0.5 0.14L0.72 0.05`, 0.045) + ink(ribs, 0.028)
    + `<ellipse data-z="0.15~0.04" data-m="stone" cx="0.38" cy="0.5" rx="0.17" ry="0.14" fill="#d6ccb0" stroke="#2b2318" stroke-width="0.025"/>` + disc(0.32, 0.45, 0.034, "#1a130c") + disc(0.32, 0.55, 0.034, "#1a130c") + line("M0.24 0.47v0.06", "#1a130c", 0.02)
    + (seed % 2 ? `<g transform="translate(0.35 0.86) rotate(${f(r() * 40)})">${up("0.14~0.03", disc(0, 0, 0.15, "#4c5140", ` stroke="#15140f" stroke-width="0.03"`), "metal")}${disc(-0.03, -0.03, 0.08, "#7a8069", ` fill-opacity="0.6"`)}</g>` : up("0.05~0.02", line("M0.75 0.92L1.6 0.88", "#17120d", 0.07), "metal") + line("M0.75 0.92L1.1 0.905", "#6a4c2e", 0.045) + line("M1.1 0.905L1.6 0.88", "#5a5a55", 0.025));
}

function barricade(seed) {
  const r = mulberry32(seed + 131), row = (y, x0, n) => Array.from({ length: n }, (_, k) => ({ x: x0 + k * 0.44 + (r() - 0.5) * 0.05, y: y + (r() - 0.5) * 0.05, a: (r() - 0.5) * 0.22 }));
  return bagRow(row(0.3, 0.32, 6), r) + bagRow(row(0.72, 0.32, 6), r) + bagRow(row(0.51, 0.53, 5), r, { z: 0.45 });
}

function brazier(seed) {
  const r = mulberry32(seed + 141);
  let coals = "";
  for (let k = 0; k < 14; k++) { const a = r() * 6.28, d = r() * 0.2; coals += disc(0.5 + Math.cos(a) * d, 0.5 + Math.sin(a) * d, 0.035 + r() * 0.03, pick(["#ff7a1c", "#ffb23e", "#d8420f", "#33150a", "#ffe08a"], r)); }
  return disc(0.5, 0.5, 0.48, "#ff8a2a", ` fill-opacity="0.12"`) + disc(0.5, 0.5, 0.4, "#ffa84a", ` fill-opacity="0.16"`) + up(0.55, disc(0.5, 0.5, 0.29, "#2b2521", ` stroke="#0c0a08" stroke-width="0.04"`), "metal") + up("+-0.1", disc(0.5, 0.5, 0.23, "#5a1d08")) + coals
    + bolt([0, 1, 2, 3, 4, 5].map((k) => [0.5 + Math.cos(k * 1.047) * 0.26, 0.5 + Math.sin(k * 1.047) * 0.26]));
}

function mortar(seed) {
  const r = mulberry32(seed + 151);
  return `<path data-z="-0.15~0" d="${blot(1.1, 1.1, 0.85, r, 0.08)}" fill="#2b2016" fill-opacity="0.9"/>` + bagArc(1.1, 1.1, 0.9, 130, 410, r, 0.4) + up(0.1, rect(0.8, 1.15, 0.6, 0.45, "#3b3d34"), "metal") + line("M1.1 1.1L0.82 0.72M1.1 1.1L1.38 0.72", "#17150f", 0.07) + line("M1.1 1.1L0.82 0.72M1.1 1.1L1.38 0.72", "#5a5c50", 0.035)
    + up("0.6~0.45", rect(0.97, 0.5, 0.26, 0.92, "#50543f", "#12110d", 0.035, 0.08), "metal") + `<ellipse cx="1.1" cy="0.53" rx="0.11" ry="0.07" fill="#080706"/>` + line("M1.02 0.65V1.35", "#a7ac90", 0.025, ` stroke-opacity="0.6"`);
}

const def = (id, w, h, make, o = {}) => ({ id, w, h, make, war: true, ...o });

/** Objets du catalogue, dans l'ordre du panneau. */
export const WAR_PROPS = [
  def("crater", 3, 3, crater, { flat: true, round: true }),
  def("rubble", 3, 3, rubble, { flat: true, round: true }),
  def("ruinfloor", 6, 5, ruinfloor, { flat: true }),
  def("splinter", 2.5, 2.5, splinter, { round: true }),
  def("ladder", 0.8, 1.8, ladder, { flat: false }),
  def("mgnest", 3, 3, mgnest, { round: true }),
  def("mortar", 2.2, 2.2, mortar, { round: true }),
  def("howitzer", 2.6, 4.2, howitzer),
  def("tank", 5, 8, tank),
  def("dugout", 3, 2.6, dugout),
  def("barricade", 2.8, 1, barricade),
  def("hedgehog", 2.6, 1.2, hedgehog),
  def("grave", 1.4, 1.7, grave),
  def("shrine", 3, 3, shrine),
  def("calvary", 3.5, 5, calvary),
  def("shells", 1.35, 1.1, shells),
  def("bones", 1.75, 1.05, bones),
  def("brazier", 1, 1, brazier, { round: true })
];
