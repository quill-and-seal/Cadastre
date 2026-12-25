/**
 * Sols peints élément par élément, à taille réelle (1 case = 1,5 m) : litière de forêt de
 * feuillus, tapis d'aiguilles et de mousse de forêt de conifères. Chaque sol est une tuile carrée
 * qui se raccorde sur ses quatre bords (bruit périodique, éléments recopiés de l'autre côté), posée
 * en motif comme les autres sols. Marche dans la page comme dans un worker (OffscreenCanvas).
 */
import { mulberry32 } from "./rand.js";
import { leafShape } from "./tree-gen.js";
import { makeCanvas } from "./tree-paint.js";

const CASE_M = 1.5;
/** Taille d'une tuile, en cases, et sa finesse par défaut (pixels par case). */
export const GROUND_TILE = 8;
export const GROUND_PPC = 128;

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = (c, a = 1) => `rgba(${c.map((v) => Math.round(Math.max(0, Math.min(255, v)))).join(",")},${a})`;

/**
 * Peint une tuile de sol.
 * @param {"litter"|"needles"|"mud"} kind
 * @param {number} [ppc]
 * @param {number} [seed]
 * @returns {HTMLCanvasElement|OffscreenCanvas}
 */
export function paintGround(kind, ppc = GROUND_PPC, seed = 1) {
  const T = GROUND_TILE * ppc, M = ppc / CASE_M;
  const canvas = makeCanvas(T, T), x = canvas.getContext("2d");
  const r = mulberry32(seed * 977 + (kind === "litter" ? 5 : 9));
  const pick = (arr, rr = r) => arr[Math.floor(rr() * arr.length)];
  const jitter = (c, k, rr = r) => c.map((v) => v * (1 + (rr() - 0.5) * k));
  const rand2 = () => [r() * T, r() * T];

  // Bruit doux périodique : la tuile se raccorde.
  const h2 = (i, j, s, pi, pj) => { i = ((i % pi) + pi) % pi; j = ((j % pj) + pj) % pj; const v = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  const vnoise = (px, py, scale, s) => {
    const per = Math.max(1, Math.round(T / scale)), sc = T / per;
    const u = px / sc, v = py / sc, i = Math.floor(u), j = Math.floor(v);
    let fx = u - i, fy = v - j; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = h2(i, j, s, per, per) + (h2(i + 1, j, s, per, per) - h2(i, j, s, per, per)) * fx;
    const b = h2(i, j + 1, s, per, per) + (h2(i + 1, j + 1, s, per, per) - h2(i, j + 1, s, per, per)) * fx;
    return a + (b - a) * fy;
  };
  const fbm = (px, py, scale, s) => 0.55 * vnoise(px, py, scale, s) + 0.3 * vnoise(px, py, scale / 2.3, s + 1) + 0.15 * vnoise(px, py, scale / 5, s + 2);

  /** Un élément près d'un bord est aussi dessiné de l'autre côté, à l'identique (même tirage). */
  const wrap = (px, py, reach, draw) => {
    const s = Math.floor(r() * 4294967296);
    for (const dx of [0, -T, T]) for (const dy of [0, -T, T]) {
      const qx = px + dx, qy = py + dy;
      if (qx < -reach || qy < -reach || qx > T + reach || qy > T + reach) continue;
      draw(qx, qy, mulberry32(s));
    }
  };

  /* ---------- briques ---------- */
  function soilBase(dark, light, s, grain) {
    const img = x.createImageData(T, T), d = img.data, A = hex(dark), B = hex(light);
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
      const n = fbm(i, j, ppc * 1.4, s), g = h2(i, j, s + 9, T, T);
      const col = mix(A, B, n * (1 - grain) + g * grain), o = (j * T + i) * 4;
      d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
    }
    x.putImageData(img, 0, 0);
  }
  function crumbs(n, cols, size) {
    for (let i = 0; i < n; i++) {
      const [px, py] = rand2(), rad = Math.max(0.4, size * M * (0.4 + r()));
      x.fillStyle = rgb(hex(pick(cols)), 0.5 + r() * 0.5);
      wrap(px, py, rad, (qx, qy) => { x.beginPath(); x.arc(qx, qy, rad, 0, 6.28); x.fill(); });
    }
  }
  function pebble(px, py, rm, rr) {
    const rad = rm * M, pts = [];
    for (let k = 0; k < 9; k++) { const a = k / 9 * 6.28, q = rad * (0.75 + rr() * 0.35); pts.push([px + Math.cos(a) * q, py + Math.sin(a) * q * 0.8]); }
    const path = new Path2D(); pts.forEach(([a, b], i) => (i ? path.lineTo(a, b) : path.moveTo(a, b))); path.closePath();
    const base = jitter(hex(pick(["#7d776c", "#8a8478", "#6b675f", "#958d7f"], rr)), 0.12, rr);
    x.save(); x.translate(rad * 0.25, rad * 0.3); x.fillStyle = "rgba(10,8,5,0.35)"; x.fill(path); x.restore();
    x.fillStyle = rgb(mix(base, [0, 0, 0], 0.25)); x.fill(path);
    x.save(); x.clip(path); x.fillStyle = rgb(base); x.beginPath(); x.ellipse(px - rad * 0.12, py - rad * 0.15, rad * 0.85, rad * 0.7, 0, 0, 6.28); x.fill();
    x.fillStyle = rgb(mix(base, [255, 255, 255], 0.35), 0.6); x.beginPath(); x.ellipse(px - rad * 0.35, py - rad * 0.35, rad * 0.35, rad * 0.22, -0.6, 0, 6.28); x.fill(); x.restore();
    x.strokeStyle = "rgba(20,16,10,0.6)"; x.lineWidth = Math.max(0.5, rad * 0.08); x.stroke(path);
  }
  /** Feuille morte posée à plat : forme de l'essence, nervure, moitié à l'ombre, parfois trouée. */
  function deadLeaf(px, py, kind2, lenM, col, decay, alpha, rr) {
    const L = lenM * M, a = rr() * 6.28, ca = Math.cos(a), sa = Math.sin(a);
    const l = { W: kind2 === "oak" ? 0.42 : kind2 === "beech" ? 0.36 : kind2 === "glossy" ? 0.38 : 0.34, lobes: 3.5 + Math.floor(rr() * 2) };
    const { top, bot } = leafShape(l, kind2, L < 8 ? 8 : 18);
    const f = 0.75 + rr() * 0.25;
    const P = (u, v) => [px + ((u - 0.5) * ca - v * f * sa) * L, py + ((u - 0.5) * sa + v * f * ca) * L];
    const path = new Path2D(); path.moveTo(...P(0, 0));
    for (const [u, v] of top) path.lineTo(...P(u, v));
    for (let i = bot.length - 1; i >= 0; i--) path.lineTo(...P(bot[i][0], bot[i][1]));
    path.closePath();
    x.globalAlpha = alpha;
    x.save(); x.translate(L * 0.04, L * 0.05); x.fillStyle = "rgba(15,10,5,0.3)"; x.fill(path); x.restore();
    x.fillStyle = rgb(col); x.fill(path);
    if (L > 5) {
      const half = new Path2D(); half.moveTo(...P(0, 0)); for (const [u, v] of bot) half.lineTo(...P(u, v)); half.closePath();
      x.fillStyle = rgb(mix(col, [20, 10, 0], 0.18)); x.fill(half);
      x.strokeStyle = rgb(mix(col, [255, 230, 180], 0.35), 0.7); x.lineWidth = Math.max(0.4, L * 0.02);
      x.beginPath(); x.moveTo(...P(-0.08, 0)); x.lineTo(...P(0.9, 0)); x.stroke();
      if (L > 10) {
        x.lineWidth = Math.max(0.3, L * 0.012);
        for (let k = 1; k < 5; k++) { const t = k / 5.5; x.beginPath(); x.moveTo(...P(t, 0)); x.lineTo(...P(t + 0.12, -l.W * 0.6)); x.moveTo(...P(t, 0)); x.lineTo(...P(t + 0.12, l.W * 0.6)); x.stroke(); }
      }
    }
    x.strokeStyle = rgb(mix(col, [20, 10, 0], 0.5), 0.65); x.lineWidth = Math.max(0.4, L * 0.025); x.stroke(path);
    if (decay > 0.5 && L > 6) {
      x.globalCompositeOperation = "destination-out";
      for (let k = 0; k < 3; k++) { const [hx, hy] = P(0.25 + rr() * 0.5, (rr() - 0.5) * 0.3); x.beginPath(); x.arc(hx, hy, L * (0.03 + rr() * 0.05), 0, 6.28); x.fill(); }
      x.globalCompositeOperation = "source-over";
    }
    x.globalAlpha = 1;
  }
  function twig(px, py, lenM, col, forks, rr) {
    const seg = (sx, sy, a, L, w, depth) => {
      const pts = [[sx, sy]]; let cx = sx, cy = sy;
      for (let k = 0; k < 5; k++) { a += (rr() - 0.5) * 0.35; cx += Math.cos(a) * L / 5; cy += Math.sin(a) * L / 5; pts.push([cx, cy]); }
      x.lineCap = "round";
      for (const [lw, cl] of [[w + 1.2, "rgba(20,12,6,0.7)"], [w, rgb(col)], [w * 0.35, rgb(mix(col, [255, 230, 190], 0.3), 0.6)]]) {
        x.strokeStyle = cl; x.lineWidth = lw; x.beginPath(); pts.forEach(([a1, b1], i) => (i ? x.lineTo(a1, b1) : x.moveTo(a1, b1))); x.stroke();
      }
      if (depth > 0) for (let k = 0; k < forks; k++) { const p = pts[1 + Math.floor(rr() * 3)]; seg(p[0], p[1], a + (rr() < 0.5 ? -1 : 1) * (0.5 + rr() * 0.5), L * 0.45, w * 0.6, depth - 1); }
    };
    seg(px, py, rr() * 6.28, lenM * M, Math.max(0.8, 0.012 * M), 1);
  }
  /** Tapis de mousse aux contours naturels (bruit), plus clairsemé vers le bord. */
  function mossField(th, s, cols, scale, n, base, tuft) {
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n * (pass ? tuft : 0.35); i++) {
        const [px, py] = rand2(), m = fbm(px, py, scale, s) + (r() - 0.5) * 0.04;
        if (m < th) continue;
        const k = Math.min(1, (m - th) / 0.08);
        if (r() > 0.25 + 0.75 * k) continue;
        if (pass === 0) {
          const rad = base * M * (0.6 + r());
          x.fillStyle = rgb(jitter(hex(cols[0]), 0.1), 0.55);
          wrap(px, py, rad, (qx, qy) => { x.beginPath(); x.arc(qx, qy, rad, 0, 6.28); x.fill(); });
          continue;
        }
        const lit = vnoise(px + 3, py + 3, 0.02 * M, s + 5) > 0.5;
        const col = jitter(hex(r() < 0.12 ? cols[3] : lit ? cols[2] : cols[1]), 0.18);
        const a = r() * 6.28, L = 0.006 * M * (0.6 + r());
        x.strokeStyle = rgb(col, 0.9); x.lineWidth = Math.max(0.6, 0.0035 * M); x.lineCap = "round";
        wrap(px, py, L, (qx, qy) => { x.beginPath(); x.moveTo(qx, qy); x.lineTo(qx + Math.cos(a) * L, qy + Math.sin(a) * L); x.stroke(); });
      }
    }
  }
  function acorn(px, py, rr) {
    const s = 0.022 * M;
    x.save(); x.translate(px, py); x.rotate(rr() * 6.28);
    x.fillStyle = "rgba(15,10,5,0.35)"; x.beginPath(); x.ellipse(s * 0.15, s * 0.2, s * 0.62, s * 0.45, 0, 0, 6.28); x.fill();
    x.fillStyle = "#7a5424"; x.beginPath(); x.ellipse(0, 0, s * 0.6, s * 0.42, 0, 0, 6.28); x.fill();
    x.fillStyle = "#a07433"; x.beginPath(); x.ellipse(-s * 0.08, -s * 0.08, s * 0.42, s * 0.28, 0, 0, 6.28); x.fill();
    if (rr() < 0.6) { x.fillStyle = "#5e4a2c"; x.beginPath(); x.arc(-s * 0.45, 0, s * 0.32, 0, 6.28); x.fill(); x.fillStyle = "#7a6440"; x.beginPath(); x.arc(-s * 0.48, -s * 0.05, s * 0.18, 0, 6.28); x.fill(); }
    x.restore();
  }
  function beechnut(px, py, rr) {
    const s = 0.025 * M;
    x.save(); x.translate(px, py); x.rotate(rr() * 6.28);
    for (let k = 0; k < 4; k++) { x.rotate(Math.PI / 2); x.fillStyle = "#6a4a2a"; x.beginPath(); x.ellipse(s * 0.3, 0, s * 0.35, s * 0.2, 0, 0, 6.28); x.fill(); x.strokeStyle = "rgba(30,18,8,0.7)"; x.lineWidth = Math.max(0.4, s * 0.06); x.stroke(); }
    x.restore();
  }
  function cone(px, py, lenM, spruce, rr) {
    const L = lenM * M, w = L * (spruce ? 0.28 : 0.4);
    x.save(); x.translate(px, py); x.rotate(rr() * 6.28);
    x.fillStyle = "rgba(10,6,3,0.4)"; x.beginPath(); x.ellipse(L * 0.06, L * 0.08, L / 2, w / 2, 0, 0, 6.28); x.fill();
    x.fillStyle = spruce ? "#6e4a2a" : "#5e3e22"; x.beginPath(); x.ellipse(0, 0, L / 2, w / 2, 0, 0, 6.28); x.fill();
    const rows = Math.max(3, Math.round(L / 2.2));
    for (let k = 0; k < rows; k++) {
      const t = -0.45 + 0.9 * k / rows, ww = Math.sqrt(Math.max(0, 1 - (2 * t) ** 2)) * w / 2;
      x.strokeStyle = "rgba(30,16,6,0.75)"; x.lineWidth = Math.max(0.4, L * 0.03);
      x.beginPath(); x.moveTo(t * L - L * 0.04, -ww); x.lineTo(t * L + L * 0.04, 0); x.lineTo(t * L - L * 0.04, ww); x.stroke();
      x.strokeStyle = "rgba(190,140,90,0.45)"; x.lineWidth = Math.max(0.3, L * 0.015);
      x.beginPath(); x.moveTo(t * L, -ww * 0.8); x.lineTo(t * L + L * 0.06, 0); x.stroke();
    }
    x.restore();
  }
  function needles(n, cols, lenM) {
    x.lineCap = "round";
    for (let i = 0; i < n; i++) {
      const [px, py] = rand2(), a = r() * 6.28, L = lenM * M * (0.6 + r() * 0.6);
      x.strokeStyle = rgb(jitter(hex(pick(cols)), 0.2), 0.75 + r() * 0.25); x.lineWidth = Math.max(0.5, 0.0036 * M);
      wrap(px, py, L, (qx, qy) => {
        x.beginPath(); x.moveTo(qx, qy);
        x.quadraticCurveTo(qx + Math.cos(a + 0.2) * L * 0.5, qy + Math.sin(a + 0.2) * L * 0.5, qx + Math.cos(a) * L, qy + Math.sin(a) * L); x.stroke();
      });
    }
  }
  function sprout(px, py, col, rr) {
    const n = 3 + Math.floor(rr() * 2), L = 0.03 * M * (0.7 + rr() * 0.6), a0 = rr() * 6.28;
    for (let k = 0; k < n; k++) {
      const a = a0 + k / n * 6.28;
      x.fillStyle = rgb(jitter(hex(col), 0.15, rr)); x.beginPath(); x.ellipse(px + Math.cos(a) * L * 0.5, py + Math.sin(a) * L * 0.5, L * 0.5, L * 0.32, a, 0, 6.28); x.fill();
      x.strokeStyle = "rgba(15,30,10,0.5)"; x.lineWidth = 0.5; x.stroke();
    }
  }
  function flower(px, py, col) {
    const s = 0.012 * M;
    for (let k = 0; k < 5; k++) { const a = k / 5 * 6.28; x.fillStyle = col; x.beginPath(); x.ellipse(px + Math.cos(a) * s, py + Math.sin(a) * s, s * 0.9, s * 0.55, a, 0, 6.28); x.fill(); }
    x.fillStyle = "#e8c23a"; x.beginPath(); x.arc(px, py, s * 0.5, 0, 6.28); x.fill();
  }
  function bark(px, py, rr) {
    const L = (0.04 + rr() * 0.06) * M, w = L * 0.4;
    x.save(); x.translate(px, py); x.rotate(rr() * 6.28);
    x.fillStyle = "rgba(10,6,3,0.35)"; x.fillRect(-L / 2 + 1, -w / 2 + 1, L, w);
    x.fillStyle = pick(["#4a3220", "#5a3e26", "#3e2a1a"], rr); x.fillRect(-L / 2, -w / 2, L, w);
    x.strokeStyle = "rgba(20,10,4,0.7)"; x.lineWidth = 0.6;
    for (let k = 0; k < 3; k++) { x.beginPath(); x.moveTo(-L / 2, -w / 2 + w * (k + 0.5) / 3); x.lineTo(L / 2, -w / 2 + w * (k + 0.5) / 3 + (rr() - 0.5)); x.stroke(); }
    x.restore();
  }
  /** n éléments posés au hasard (raccordés aux bords) ; keep(px, py) : filtre facultatif. */
  const scatter = (n, reachM, draw, keep = null) => {
    for (let i = 0; i < n; i++) {
      const [px, py] = rand2();
      if (keep && !keep(px, py)) continue;
      wrap(px, py, reachM * M, draw);
    }
  };
  /** Relief doux d'ensemble ; mossOnly : seulement sur la mousse (pixels plus verts que rouges). */
  const relief = (scale, s, lo, amp, mossOnly = false) => {
    const g = x.getImageData(0, 0, T, T), d = g.data;
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
      const o = (j * T + i) * 4;
      if (mossOnly && !(d[o + 1] > d[o] + 6)) continue;
      const k = lo + vnoise(i, j, scale, s) * amp;
      d[o] *= k; d[o + 1] *= k; d[o + 2] *= k;
    }
    x.putImageData(g, 0, 0);
  };

  const area = GROUND_TILE * GROUND_TILE;
  if (kind === "litter") {
    soilBase("#2e2014", "#4c3420", 3, 0.15);
    crumbs(area * 900, ["#5a3e26", "#3a2818", "#6b4c2e", "#241810"], 0.004);
    // Litière : couches profondes (feuilles brunies, rongées) puis feuilles fraîches dessus.
    const deep = ["#4a2e18", "#5a3820", "#3e2814", "#634228"], fresh = ["#9a5a22", "#b06a2a", "#8a4a1c", "#c48a3a", "#a87a3c", "#7d6a2a", "#b8963e"];
    const kinds = [["oak", 0.11], ["beech", 0.075], ["birch", 0.05]];
    for (let layer = 0; layer < 3; layer++) {
      scatter(area * [260, 220, 150][layer], 0.1, (qx, qy, rr) => {
        const [k, m] = pick(kinds, rr);
        const col = jitter(hex(layer < 2 ? pick(deep, rr) : pick(fresh, rr)), 0.12, rr);
        deadLeaf(qx, qy, k, m * (0.8 + rr() * 0.4), layer === 0 ? mix(col, [40, 30, 20], 0.35) : col, layer === 0 ? rr() : rr() * 0.6, layer === 0 ? 0.85 : 1, rr);
      }, (px, py) => fbm(px, py, ppc * 1.1, 21) >= 0.33 || r() >= 0.85);   // clairières de terre nue
    }
    scatter(area * 1.6, 0.4, (qx, qy, rr) => twig(qx, qy, 0.15 + rr() * 0.35, jitter(hex("#4e3620"), 0.15, rr), 2, rr));
    scatter(area * 1.2, 0.06, (qx, qy, rr) => bark(qx, qy, rr));
    scatter(area * 5, 0.03, (qx, qy, rr) => (rr() < 0.55 ? acorn : beechnut)(qx, qy, rr));
    scatter(area * 0.8, 0.08, (qx, qy, rr) => pebble(qx, qy, 0.02 + rr() * 0.05, rr));
    mossField(0.63, 40, ["#1a2a0e", "#2f4e18", "#5a7e2a", "#8aa83e"], ppc * 1.3, area * 9000, 0.012, 1);
    // Quelques feuilles tombées depuis, par-dessus la mousse.
    scatter(area * 60, 0.1, (qx, qy, rr) => { const [k, m] = pick(kinds, rr); deadLeaf(qx, qy, k, m * (0.8 + rr() * 0.4), jitter(hex(pick(fresh, rr)), 0.12, rr), rr() * 0.4, 1, rr); });
    scatter(area * 0.6, 0.4, (qx, qy, rr) => twig(qx, qy, 0.15 + rr() * 0.35, jitter(hex("#4e3620"), 0.15, rr), 2, rr));
    scatter(area * 2, 0.03, (qx, qy, rr) => (rr() < 0.55 ? acorn : beechnut)(qx, qy, rr));
    scatter(area * 6, 0.04, (qx, qy, rr) => sprout(qx, qy, pick(["#4a8a34", "#3d7a2c", "#5e9a3c"], rr), rr), (px, py) => fbm(px, py, ppc * 0.9, 50) > 0.55);
    scatter(area * 2.5, 0.03, (qx, qy) => flower(qx, qy, "rgba(245,245,240,0.95)"), (px, py) => fbm(px, py, ppc * 0.7, 60) > 0.62);
    relief(ppc * 2.2, 99, 0.85, 0.3);
  } else if (kind === "jungle") {
    // Sol de forêt tropicale : terre rouge-brun sombre, épaisse litière de grandes feuilles
    // coriaces, racines qui courent en surface, plantules, mousse dans l'ombre humide.
    soilBase("#1e140c", "#3e2616", 7, 0.12);
    crumbs(area * 900, ["#4a2a16", "#2a180c", "#5a3420", "#1a100a"], 0.004);
    const deep = ["#2e1c10", "#3a2414", "#26180c", "#432a16"], fresh = ["#5e3e1c", "#4e3418", "#6a4622", "#4a3e1a", "#5a5428", "#6e5026"];
    const kinds = [["glossy", 0.22], ["glossy", 0.15], ["beech", 0.1]];
    for (let layer = 0; layer < 3; layer++) {
      scatter(area * [140, 110, 60][layer], 0.2, (qx, qy, rr) => {
        const [k, m] = pick(kinds, rr);
        const col = jitter(hex(layer < 2 ? pick(deep, rr) : pick(fresh, rr)), 0.12, rr);
        deadLeaf(qx, qy, k, m * (0.75 + rr() * 0.5), layer === 0 ? mix(col, [30, 20, 12], 0.4) : col, rr() * (layer === 2 ? 0.5 : 1), layer === 0 ? 0.85 : 1, rr);
      }, (px, py) => fbm(px, py, ppc * 1.2, 23) >= 0.3 || r() >= 0.8);
    }
    // Racines en surface : longues, sinueuses, qui se ramifient.
    scatter(area * 0.35, 1.2, (qx, qy, rr) => twig(qx, qy, 0.8 + rr() * 1.2, jitter(hex("#4a3424"), 0.15, rr), 3, rr));
    scatter(area * 1.5, 0.4, (qx, qy, rr) => twig(qx, qy, 0.15 + rr() * 0.3, jitter(hex("#3e2a1a"), 0.15, rr), 2, rr));
    scatter(area * 1.4, 0.06, (qx, qy, rr) => bark(qx, qy, rr));
    mossField(0.58, 44, ["#0e2010", "#1e4218", "#3a6a24", "#6a9a34"], ppc * 1.1, area * 9000, 0.012, 1);
    // Feuilles tombées par-dessus, plantules et jeunes pousses.
    scatter(area * 40, 0.2, (qx, qy, rr) => { const [k, m] = pick(kinds, rr); deadLeaf(qx, qy, k, m * (0.75 + rr() * 0.5), jitter(hex(pick(fresh, rr)), 0.12, rr), rr() * 0.4, 1, rr); });
    scatter(area * 10, 0.05, (qx, qy, rr) => sprout(qx, qy, pick(["#2e6a24", "#3d7a2c", "#4e8a34"], rr), rr), (px, py) => fbm(px, py, ppc * 0.9, 51) > 0.5);
    relief(ppc * 2, 97, 0.8, 0.35);
  } else if (kind === "mud") {
    // Vase : terre brune gorgée d'eau. Zones luisantes (le ciel s'y reflète), flaques sombres
    // bordées de clair, tiges de roseau couchées, algues vertes, quelques bulles.
    // Vase olive-kaki (sèche) qui brunit et fonce là où elle est gorgée d'eau.
    soilBase("#3a3420", "#6a6236", 13, 0.07);
    crumbs(area * 500, ["#2e2a18", "#4a4428", "#7a7044", "#3a3018"], 0.006);
    {
      const g = x.getImageData(0, 0, T, T), d = g.data;
      const sky = [118, 132, 128], water = [34, 44, 40];
      for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
        const o = (j * T + i) * 4;
        const wet = fbm(i, j, ppc * 1.5, 31), pud = fbm(i, j, ppc * 1.1, 41);
        // Mouillé : plus sombre et un peu bleuté, avec des reflets allongés.
        const kw = Math.max(0, Math.min(1, (wet - 0.5) / 0.15));
        let c = [d[o], d[o + 1], d[o + 2]];
        c = mix(c, mix(c, [44, 34, 22], 0.55), kw * 0.7);
        const glint = vnoise(i, j, 0.25 * M, 33) * 0.6 + vnoise(i, j, 0.08 * M, 34) * 0.4;
        c = mix(c, sky, kw * Math.max(0, glint - 0.62) * 0.8);
        // Flaque : eau sombre, bord clair.
        const kp = (pud - 0.7) / 0.04;
        if (kp > -1) {
          const inside = Math.max(0, Math.min(1, kp)), rim = Math.max(0, 1 - Math.abs(kp));
          c = mix(c, mix(water, sky, Math.max(0, glint - 0.5) * 0.8), inside * 0.85);
          c = mix(c, [96, 90, 70], rim * 0.35);
        }
        d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2];
      }
      x.putImageData(g, 0, 0);
    }
    const dry = (px, py) => fbm(px, py, ppc * 1.1, 41) < 0.68;
    // Tiges et feuilles mortes de roseau, couchées.
    scatter(area * 14, 0.5, (qx, qy, rr) => {
      const a = rr() * 6.28, L = (0.15 + rr() * 0.45) * M, col = jitter(hex(pick(["#8a7448", "#9a8452", "#6e5a36", "#a89060"], rr)), 0.1, rr);
      x.strokeStyle = "rgba(20,14,8,0.5)"; x.lineWidth = Math.max(0.8, 0.012 * M); x.lineCap = "round";
      x.beginPath(); x.moveTo(qx, qy); x.lineTo(qx + Math.cos(a) * L, qy + Math.sin(a) * L); x.stroke();
      x.strokeStyle = rgb(col, 0.85); x.lineWidth = Math.max(0.6, 0.007 * M);
      x.beginPath(); x.moveTo(qx, qy); x.lineTo(qx + Math.cos(a) * L, qy + Math.sin(a) * L); x.stroke();
    }, dry);
    mossField(0.62, 45, ["#1c2a12", "#36521e", "#56762a", "#7c9a3a"], ppc * 1.2, area * 5000, 0.012, 0.7);
    scatter(area * 0.5, 0.06, (qx, qy, rr) => pebble(qx, qy, 0.02 + rr() * 0.04, rr), dry);
    // Bulles dans les flaques.
    scatter(area * 6, 0.02, (qx, qy, rr) => {
      const rad = (0.004 + rr() * 0.008) * M;
      x.strokeStyle = "rgba(190,200,190,0.55)"; x.lineWidth = Math.max(0.5, rad * 0.3);
      x.beginPath(); x.arc(qx, qy, rad, 0, 6.28); x.stroke();
    }, (px, py) => !dry(px, py));
    scatter(area * 4, 0.04, (qx, qy, rr) => sprout(qx, qy, pick(["#4a7a30", "#5e8a36"], rr), rr), dry);
    relief(ppc * 2.2, 97, 0.88, 0.24);
  } else if (kind.startsWith("churn")) {
    // Terre retournée par les obus : grosses mottes, sillons de pas et de roues, flaques sales.
    const snow = kind === "churnsnow", sand = kind === "churnsand";
    const [lo, hi] = snow ? ["#4a3f35", "#8d857c"] : sand ? ["#7a5c38", "#b8955f"] : ["#2e2217", "#604a35"];
    const clodC = snow ? ["#6b5f53", "#574b40", "#a7a5a3"] : sand ? ["#a5824f", "#8f6f46", "#c3a06a"] : ["#58442f", "#4a3827", "#6d563d"];
    soilBase(lo, hi, 121, 0.12);
    crumbs(area * 700, [lo, hi, ...clodC], 0.006);
    const low = (px, py) => fbm(px, py, ppc * 1.2, 123);
    // Mottes : ombre au sud-est, dos au soleil.
    scatter(area * 60, 0.14, (qx, qy, rr) => {
      const s = (0.02 + rr() * rr() * 0.1) * M, c = jitter(hex(pick(clodC, rr)), 0.14, rr), p = new Path2D();
      for (let k = 0; k < 7; k++) { const a = (k / 7) * 6.28, q = s * (0.7 + rr() * 0.5); if (k) p.lineTo(qx + Math.cos(a) * q, qy + Math.sin(a) * q * 0.85); else p.moveTo(qx + q, qy); }
      p.closePath();
      x.save(); x.translate(s * 0.3, s * 0.35); x.fillStyle = "rgba(10,6,3,0.4)"; x.fill(p); x.restore();
      x.fillStyle = rgb(c); x.fill(p);
      x.save(); x.clip(p); x.fillStyle = rgb(mix(c, [255, 235, 205], 0.24), 0.8); x.beginPath(); x.ellipse(qx - s * 0.3, qy - s * 0.35, s * 0.6, s * 0.45, 0, 0, 6.28); x.fill(); x.restore();
    }, (px, py) => low(px, py) > 0.4);
    // Empreintes et ornières.
    scatter(area * 9, 0.2, (qx, qy, rr) => {
      const a = rr() * 6.28, L = (0.1 + rr() * 0.08) * M;
      x.save(); x.translate(qx, qy); x.rotate(a);
      x.fillStyle = "rgba(10,6,3,0.32)"; x.beginPath(); x.ellipse(0, 0, L, L * 0.36, 0, 0, 6.28); x.fill();
      x.strokeStyle = rgb(hex(clodC[2]), 0.4); x.lineWidth = Math.max(0.6, 0.012 * M); x.beginPath(); x.ellipse(0, 0, L, L * 0.36, 0, 0.2, 2.6); x.stroke(); x.restore();
    });
    {
      const g = x.getImageData(0, 0, T, T), d = g.data, water = snow ? [128, 146, 158] : sand ? [104, 92, 66] : [52, 56, 42], sky = [150, 158, 140];
      for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
        const o = (j * T + i) * 4, n = low(i, j), k = Math.max(0, Math.min(1, ((sand ? 0.24 : 0.31) - n) / 0.02)), rim = Math.max(0, 1 - Math.abs(n - 0.335) / 0.03);
        let c = [d[o], d[o + 1], d[o + 2]];
        if (!sand) c = mix(c, [16, 11, 6], rim * 0.4);
        const glint = vnoise(i, j, 0.3 * M, 127);
        c = mix(c, mix(water, sky, Math.max(0, glint - 0.6) * 0.9), k * 0.85);
        // Neige : elle tient encore par plaques.
        if (snow) c = mix(c, [226, 233, 240], Math.max(0, Math.min(1, (fbm(i, j, ppc * 0.8, 129) - 0.56) / 0.05)) * 0.85);
        d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2];
      }
      x.putImageData(g, 0, 0);
    }
    scatter(area * 2.5, 0.08, (qx, qy, rr) => pebble(qx, qy, 0.02 + rr() * 0.05, rr));
    // Éclats de bois et douilles.
    scatter(area * 1.4, 0.3, (qx, qy, rr) => twig(qx, qy, 0.1 + rr() * 0.2, jitter(hex("#5a4632"), 0.15, rr), 0, rr));
    scatter(area * 0.8, 0.05, (qx, qy, rr) => { x.save(); x.translate(qx, qy); x.rotate(rr() * 6.28); x.fillStyle = "#2a1f0c"; x.fillRect(-0.035 * M, -0.014 * M, 0.07 * M, 0.03 * M); x.fillStyle = "#b8924a"; x.fillRect(-0.032 * M, -0.012 * M, 0.062 * M, 0.018 * M); x.restore(); });
    relief(ppc * 2.2, 125, 0.82, 0.34);
  } else if (kind === "heath") {
    // Lande : tourbe brun sombre presque couverte d'un tapis bas, bruyère (tiges brunes, minuscules
    // feuilles vert sombre, grappes roses) en grandes nappes, herbe sèche couchée entre elles,
    // mousse et lichens gris, quelques cailloux.
    soilBase("#2a2016", "#4a3a28", 37, 0.1);
    crumbs(area * 700, ["#3a2a1c", "#22180e", "#5a4632", "#4a3c2a"], 0.005);
    const heath = (px, py) => fbm(px, py, ppc * 1.3, 37) > 0.42;
    // Herbe sèche couchée : brins paille, gris-vert.
    scatter(area * 260, 0.25, (qx, qy, rr) => {
      const a = rr() * 6.28, L = (0.05 + rr() * 0.12) * M, col = jitter(hex(pick(["#a89a68", "#8a8a5a", "#b8a878", "#7a7a4a", "#9a8a5a"], rr)), 0.12, rr);
      x.strokeStyle = rgb(col, 0.85); x.lineWidth = Math.max(0.5, 0.004 * M); x.lineCap = "round";
      x.beginPath(); x.moveTo(qx, qy); x.quadraticCurveTo(qx + Math.cos(a + 0.3) * L * 0.5, qy + Math.sin(a + 0.3) * L * 0.5, qx + Math.cos(a) * L, qy + Math.sin(a) * L); x.stroke();
    });
    // Bruyère : rameaux bruns serrés, feuilles en aiguilles vert sombre, fleurs roses en grappes.
    scatter(area * 900, 0.06, (qx, qy, rr) => {
      const a = rr() * 6.28, L = (0.015 + rr() * 0.03) * M;
      x.strokeStyle = rgb(jitter(hex(pick(["#2e3a22", "#3a4a2a", "#24301c"], rr)), 0.12, rr), 0.95); x.lineWidth = Math.max(0.5, 0.005 * M); x.lineCap = "round";
      x.beginPath(); x.moveTo(qx, qy); x.lineTo(qx + Math.cos(a) * L, qy + Math.sin(a) * L); x.stroke();
    }, heath);
    scatter(area * 500, 0.03, (qx, qy, rr) => {
      const n = 3 + Math.floor(rr() * 4), a = rr() * 6.28, col = jitter(hex(pick(["#b0508a", "#c46aa0", "#9a4080", "#d08ab8", "#8a5a7a"], rr)), 0.1, rr);
      for (let k = 0; k < n; k++) {
        const d = k * 0.006 * M, px = qx + Math.cos(a) * d, py = qy + Math.sin(a) * d, rad = Math.max(0.5, 0.004 * M * (0.7 + rr() * 0.6));
        x.fillStyle = rgb(mix(col, [0, 0, 0], 0.3)); x.beginPath(); x.arc(px + rad * 0.3, py + rad * 0.3, rad, 0, 6.28); x.fill();
        x.fillStyle = rgb(col); x.beginPath(); x.arc(px, py, rad, 0, 6.28); x.fill();
      }
    }, (px, py) => heath(px, py) && fbm(px, py, ppc * 0.6, 38) > 0.45);
    mossField(0.6, 39, ["#2a3418", "#4a5a2a", "#6a7a38", "#9aa25a"], ppc * 1.1, area * 4000, 0.01, 0.6);
    scatter(area * 3, 0.03, (qx, qy, rr) => { x.fillStyle = rgb(jitter(hex(pick(["#b8bca8", "#a8b48a", "#c8c8b0"], rr)), 0.08, rr), 0.85); x.beginPath(); x.arc(qx, qy, 0.012 * M * (0.6 + rr()), 0, 6.28); x.fill(); });
    scatter(area * 1.2, 0.08, (qx, qy, rr) => pebble(qx, qy, 0.02 + rr() * 0.06, rr), (px, py) => !heath(px, py));
    relief(ppc * 2.2, 93, 0.85, 0.3);
  } else if (kind === "desert") {
    // Désert : sable chaud ridé par le vent (rides parallèles qui ondulent), plaques de gravier
    // rougeâtre, cailloux, brindilles sèches.
    soilBase("#b8925a", "#e2c48a", 51, 0.12);
    {
      // Rides tous les 22 cm environ, un peu de biais ; un nombre entier de rides sur la tuile dans
      // chaque sens : elles se raccordent d'une tuile à l'autre.
      const g = x.getImageData(0, 0, T, T), d = g.data, n = T / (0.22 * M), nx = Math.round(n * 0.94), ny = Math.round(n * 0.34);
      for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
        const o = (j * T + i) * 4, warp = fbm(i, j, ppc * 1.5, 52) * 9;
        // Rides : un côté au soleil, l'autre à l'ombre (profil en dents de scie).
        const ph = (((nx * i + ny * j) / T + warp) % 1 + 1) % 1, sh = ph < 0.7 ? ph / 0.7 * 0.1 : -(ph - 0.7) / 0.3 * 0.16;
        const m = 1 + sh * Math.min(1, fbm(i, j, ppc * 2, 53) * 1.6);
        d[o] *= m; d[o + 1] *= m; d[o + 2] *= m;
      }
      x.putImageData(g, 0, 0);
    }
    crumbs(area * 500, ["#a8804c", "#d4b07a", "#8a6a40", "#f0d8a8"], 0.004);
    const gravel = (px, py) => fbm(px, py, ppc * 1.3, 54) > 0.6;
    scatter(area * 25, 0.04, (qx, qy, rr) => pebble(qx, qy, 0.008 + rr() * 0.02, rr), gravel);
    scatter(area * 0.8, 0.08, (qx, qy, rr) => pebble(qx, qy, 0.03 + rr() * 0.05, rr));
    scatter(area * 0.5, 0.4, (qx, qy, rr) => twig(qx, qy, 0.1 + rr() * 0.25, jitter(hex("#8a7458"), 0.15, rr), 2, rr));
    relief(ppc * 2.6, 55, 0.88, 0.24);
  } else if (kind === "snow") {
    // Neige : blanc bleuté, congères et sillons du vent (ombres bleues allongées), croûte qui
    // scintille, quelques brindilles et aiguilles tombées.
    soilBase("#c8d4e2", "#f4f7fa", 61, 0.04);
    {
      const g = x.getImageData(0, 0, T, T), d = g.data;
      for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
        // Congères : bruit doux, étiré par des bandes (nombre entier par tuile : raccordées).
        const o = (j * T + i) * 4, drift = fbm(i, j, ppc * 1.4, 62) * 0.75 + 0.25 * (0.5 + 0.5 * Math.sin(2 * Math.PI * (3 * i + 1 * j) / T + fbm(i, j, ppc, 64) * 6));
        // Sillons du vent : bandes allongées, plus bleues dans les creux.
        const k = Math.max(0, Math.min(1, (0.5 - drift) / 0.15));
        d[o] += (150 - d[o]) * k * 0.35; d[o + 1] += (172 - d[o + 1]) * k * 0.35; d[o + 2] += (205 - d[o + 2]) * k * 0.3;
      }
      x.putImageData(g, 0, 0);
    }
    scatter(area * 1200, 0.01, (qx, qy, rr) => { x.fillStyle = `rgba(255,255,255,${0.5 + rr() * 0.5})`; x.fillRect(qx, qy, Math.max(0.6, 0.003 * M), Math.max(0.6, 0.003 * M)); });
    scatter(area * 300, 0.01, (qx, qy, rr) => { x.fillStyle = "rgba(120,140,170,0.25)"; x.beginPath(); x.arc(qx, qy, 0.004 * M * (0.5 + rr()), 0, 6.28); x.fill(); });
    scatter(area * 0.4, 0.4, (qx, qy, rr) => twig(qx, qy, 0.1 + rr() * 0.25, jitter(hex("#4a3a2c"), 0.15, rr), 2, rr));
    needles(area * 40, ["#3a5030", "#5a4a30"], 0.05);
    relief(ppc * 2.4, 63, 0.92, 0.12);
  } else if (kind === "savanna") {
    // Savane : terre ocre-rouge poussiéreuse, couverte d'herbe sèche couchée couleur paille,
    // plaques de terre nue, cailloux.
    soilBase("#8a5e36", "#b88a54", 71, 0.15);
    crumbs(area * 600, ["#7a4e2c", "#a87a4a", "#c49a62", "#6a4426"], 0.005);
    const bare = (px, py) => fbm(px, py, ppc * 1.2, 72) > 0.62;
    scatter(area * 1400, 0.25, (qx, qy, rr) => {
      const a = rr() * 6.28, L = (0.06 + rr() * 0.16) * M, col = jitter(hex(pick(["#d8c08a", "#c8ae78", "#b89c62", "#e6d4a0", "#a89058"], rr)), 0.1, rr);
      x.strokeStyle = rgb(col, 0.9); x.lineWidth = Math.max(0.5, 0.0045 * M); x.lineCap = "round";
      x.beginPath(); x.moveTo(qx, qy); x.quadraticCurveTo(qx + Math.cos(a + 0.25) * L * 0.5, qy + Math.sin(a + 0.25) * L * 0.5, qx + Math.cos(a) * L, qy + Math.sin(a) * L); x.stroke();
    }, (px, py) => !bare(px, py));
    scatter(area * 1.5, 0.08, (qx, qy, rr) => pebble(qx, qy, 0.015 + rr() * 0.04, rr), bare);
    relief(ppc * 2.4, 73, 0.86, 0.28);
  } else if (kind === "sandstone") {
    // Plateau de grès : dalle rouge-orangé lissée par le vent, litée (bandes claires et sombres
    // qui ondulent), fissures en réseau, cuvettes remplies de sable, lichens noirs.
    soilBase("#a8522e", "#d8875a", 81, 0.1);
    {
      const g = x.getImageData(0, 0, T, T), d = g.data;
      for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
        const o = (j * T + i) * 4, w = fbm(i, j, ppc * 1.8, 82) * 5;
        // Lits du grès : bandes fines, ondulées (nombre entier par tuile : raccordées).
        const band = 0.5 + 0.5 * Math.sin(2 * Math.PI * (2 * i + 7 * j) / T + w * 3);
        const k = 0.9 + band * 0.15;
        d[o] *= k; d[o + 1] *= k * 0.98; d[o + 2] *= k * 0.96;
      }
      x.putImageData(g, 0, 0);
    }
    crumbs(area * 500, ["#8a3e22", "#e8a070", "#6a2e18", "#f0c090"], 0.004);
    scatter(area * 8, 0.02, (qx, qy, rr) => { x.fillStyle = rgb(jitter(hex(pick(["#2a2420", "#4a4038", "#9a9a7a"], rr)), 0.1, rr), 0.6); x.beginPath(); x.arc(qx, qy, 0.008 * M * (0.6 + rr()), 0, 6.28); x.fill(); });
    relief(ppc * 2.4, 83, 0.86, 0.28);
  } else if (/cliff/.test(kind)) {
    // Paroi de falaise vue d'en haut : roche à pic, blocs et colonnes séparés par des fractures
    // profondes. « top » : la corniche, au soleil, côté plateau ; sans : l'à-pic, dans l'ombre,
    // côté fond. Les deux bandes l'une contre l'autre donnent la pente.
    const red = kind.startsWith("red"), top = kind.endsWith("top");
    const [lo, hi] = red ? (top ? ["#7a3418", "#c0683c"] : ["#3a160a", "#7a3a20"]) : (top ? ["#5a5650", "#9a958c"] : ["#24221f", "#55514c"]);
    soilBase(lo, hi, top ? 95 : 91, 0.12);
    const baseC = mix(hex(lo), hex(hi), 0.55);
    x.lineJoin = "round"; x.lineCap = "round";
    scatter(area * 3.5, 1.6, (qx, qy, rr) => {
      const n = 5 + Math.floor(rr() * 4), R = (0.5 + rr() * 0.9) * M, a0 = rr() * 6.28, pts = [];
      for (let k = 0; k < n; k++) { const a = a0 + (k / n) * 6.28 + (rr() - 0.5) * 0.6, q = R * (0.6 + rr() * 0.45); pts.push([qx + Math.cos(a) * q, qy + Math.sin(a) * q]); }
      const path = new Path2D(); pts.forEach(([u, v], k) => (k ? path.lineTo(u, v) : path.moveTo(u, v))); path.closePath();
      const c = mix(baseC, rr() < 0.5 ? [0, 0, 0] : [255, 230, 200], rr() * 0.18);
      x.strokeStyle = "rgba(6,4,2,0.55)"; x.lineWidth = Math.max(1, 0.06 * M); x.stroke(path);
      const g = x.createLinearGradient(qx - R, qy - R, qx + R, qy + R);
      g.addColorStop(0, rgb(mix(c, [255, 235, 210], top ? 0.22 : 0.12), 0.85)); g.addColorStop(0.6, rgb(c, 0.75)); g.addColorStop(1, rgb(mix(c, [0, 0, 0], 0.4), 0.85));
      x.fillStyle = g; x.fill(path);
    });
    scatter(area * 6, 0.08, (qx, qy, rr) => pebble(qx, qy, 0.02 + rr() * 0.05, rr));
    relief(ppc * 1.3, top ? 97 : 93, top ? 0.8 : 0.65, top ? 0.35 : 0.5);
  } else if (kind === "gravel") {
    // Lit de torrent à sec : galets arrondis serrés, gravier et sable entre eux, laisses de bois.
    soilBase("#7a705e", "#a89c84", 101, 0.2);
    crumbs(area * 1200, ["#8a8070", "#b4a890", "#6a6252", "#c8bca2"], 0.006);
    scatter(area * 60, 0.06, (qx, qy, rr) => pebble(qx, qy, 0.012 + rr() * 0.03, rr));
    scatter(area * 10, 0.12, (qx, qy, rr) => pebble(qx, qy, 0.04 + rr() * 0.07, rr));
    scatter(area * 0.4, 0.5, (qx, qy, rr) => twig(qx, qy, 0.2 + rr() * 0.4, jitter(hex("#9a8a70"), 0.15, rr), 2, rr));
    relief(ppc * 2.2, 103, 0.86, 0.26);
  } else if (kind === "dirt") {
    // Terre battue : sol tassé par les pas et les roues, cailloux enfoncés, brindilles, paille, touffes rases.
    soilBase("#64492f", "#97754f", 131, 0.13);
    crumbs(area * 700, ["#a5825a", "#5a4029", "#7a5a3c", "#b8966b"], 0.005);
    scatter(area * 9, 0.16, (qx, qy, rr) => {
      // Creux usés : une tache sombre et son bord éclairé.
      const L = (0.05 + rr() * 0.1) * M, a = rr() * 6.28;
      x.save(); x.translate(qx, qy); x.rotate(a);
      x.fillStyle = "rgba(38,24,14,0.2)"; x.beginPath(); x.ellipse(0, 0, L, L * 0.4, 0, 0, 6.28); x.fill();
      x.strokeStyle = "rgba(214,178,128,0.32)"; x.lineWidth = Math.max(0.6, 0.01 * M); x.beginPath(); x.ellipse(0, 0, L, L * 0.4, 0, 0.2, 2.8); x.stroke(); x.restore();
    });
    scatter(area * 26, 0.05, (qx, qy, rr) => pebble(qx, qy, 0.008 + rr() * rr() * 0.032, rr));
    scatter(area * 14, 0.1, (qx, qy, rr) => {
      const a = rr() * 6.28, L = (0.03 + rr() * 0.07) * M;
      x.strokeStyle = rgb(hex(pick(["#c9ad74", "#b5975e", "#4a3420"], rr)), 0.75); x.lineWidth = Math.max(0.6, 0.007 * M);
      x.beginPath(); x.moveTo(qx, qy); x.quadraticCurveTo(qx + Math.cos(a + 0.3) * L * 0.5, qy + Math.sin(a + 0.3) * L * 0.5, qx + Math.cos(a) * L, qy + Math.sin(a) * L); x.stroke();
    });
    scatter(area * 5, 0.12, (qx, qy, rr) => {
      for (let k = 0, n = 5 + rr() * 9; k < n; k++) {
        const a = rr() * 6.28, L = (0.025 + rr() * 0.05) * M, u = qx + (rr() - 0.5) * 0.07 * M, v = qy + (rr() - 0.5) * 0.07 * M;
        x.strokeStyle = rgb(hex(pick(["#5b6b30", "#74823e", "#46552a"], rr)), 0.9); x.lineWidth = Math.max(0.7, 0.008 * M);
        x.beginPath(); x.moveTo(u, v); x.lineTo(u + Math.cos(a) * L, v + Math.sin(a) * L); x.stroke();
      }
    }, (px, py) => fbm(px, py, ppc * 1.6, 137) > 0.52);
    relief(ppc * 2.4, 133, 0.87, 0.26);
  } else if (kind === "wheat") {
    // Champ de blé mûr : épis dorés serrés en lignes de semis (tous les 18 cm environ, un nombre
    // entier par tuile : raccordées), creux plus sombres entre elles, reflets du vent, quelques
    // herbes vertes et bleuets.
    soilBase("#a8823e", "#e0be6e", 111, 0.1);
    const n = Math.max(1, Math.round(T / (0.18 * M)));
    scatter(area * 1800, 0.02, (qx, qy, rr) => {
      // Un épi : sur la ligne de semis la plus proche, penché par le vent.
      const row = Math.round((qy / T) * n) * (T / n), y = row + (rr() - 0.5) * 0.05 * M;
      const a = -0.6 + (rr() - 0.5) * 0.5, L = (0.04 + rr() * 0.04) * M;
      const col = jitter(hex(pick(["#e8c878", "#d8b060", "#f0d890", "#c89c48", "#e0bc68"], rr)), 0.08, rr);
      x.strokeStyle = rgb(mix(col, [60, 40, 10], 0.45), 0.9); x.lineWidth = Math.max(0.8, 0.012 * M); x.lineCap = "round";
      x.beginPath(); x.moveTo(qx, y); x.lineTo(qx + Math.cos(a) * L, y + Math.sin(a) * L); x.stroke();
      x.strokeStyle = rgb(col); x.lineWidth = Math.max(0.6, 0.008 * M);
      x.beginPath(); x.moveTo(qx - 0.002 * M, y - 0.002 * M); x.lineTo(qx + Math.cos(a) * L - 0.002 * M, y + Math.sin(a) * L - 0.002 * M); x.stroke();
    });
    // Reflets du vent : larges plages plus claires.
    {
      const g = x.getImageData(0, 0, T, T), d = g.data;
      for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
        const o = (j * T + i) * 4, k = 1 + (fbm(i, j, ppc * 2.5, 113) - 0.5) * 0.25;
        d[o] *= k; d[o + 1] *= k; d[o + 2] *= k;
      }
      x.putImageData(g, 0, 0);
    }
    scatter(area * 3, 0.03, (qx, qy, rr) => { x.fillStyle = rgb(hex(pick(["#3a62d8", "#4a8a2e", "#d8261c"], rr))); x.beginPath(); x.arc(qx, qy, 0.012 * M, 0, 6.28); x.fill(); });
  } else if (kind === "scree") {
    // Montagne : sol de roche et de gravier gris, pierres anguleuses de toutes tailles, dalles
    // fissurées, lichens, et de l'herbe rase en touffes là où un peu de terre tient.
    soilBase("#4e4a44", "#8a847a", 41, 0.25);
    crumbs(area * 1600, ["#5a564e", "#7a756c", "#9a948a", "#3e3a34", "#aaa498"], 0.006);
    // Dalles : grandes plaques plus claires, coupées de fissures.
    {
      const g = x.getImageData(0, 0, T, T), d = g.data;
      for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
        const o = (j * T + i) * 4, slab = fbm(i, j, ppc * 1.6, 43);
        if (slab < 0.6) continue;
        const k = Math.min(1, (slab - 0.6) / 0.05) * 0.35;
        d[o] += (168 - d[o]) * k; d[o + 1] += (162 - d[o + 1]) * k; d[o + 2] += (150 - d[o + 2]) * k;
      }
      x.putImageData(g, 0, 0);
    }
    x.lineCap = "round";
    scatter(area * 2.5, 0.6, (qx, qy, rr) => {
      let a = rr() * 6.28, px = qx, py = qy;
      x.strokeStyle = "rgba(28,24,20,0.7)"; x.lineWidth = Math.max(0.6, 0.006 * M);
      x.beginPath(); x.moveTo(px, py);
      for (let k = 0; k < 6; k++) { a += (rr() - 0.5) * 1.1; px += Math.cos(a) * 0.06 * M; py += Math.sin(a) * 0.06 * M; x.lineTo(px, py); }
      x.stroke();
    });
    scatter(area * 40, 0.05, (qx, qy, rr) => pebble(qx, qy, 0.01 + rr() * 0.025, rr));
    scatter(area * 6, 0.12, (qx, qy, rr) => pebble(qx, qy, 0.04 + rr() * 0.08, rr));
    // Herbe rase : touffes de brins vert-jaune là où la terre tient.
    const soil = (px, py) => fbm(px, py, ppc * 1.2, 47) > 0.55;
    scatter(area * 500, 0.06, (qx, qy, rr) => {
      const n = 4 + Math.floor(rr() * 5), col = pick(["#5a7a2e", "#7a8a3a", "#8a9a4a", "#4a6a28", "#a8a060"], rr);
      for (let k = 0; k < n; k++) {
        const a = rr() * 6.28, L = (0.02 + rr() * 0.04) * M;
        x.strokeStyle = rgb(jitter(hex(col), 0.15, rr), 0.9); x.lineWidth = Math.max(0.5, 0.004 * M);
        x.beginPath(); x.moveTo(qx, qy); x.lineTo(qx + Math.cos(a) * L, qy + Math.sin(a) * L); x.stroke();
      }
    }, soil);
    scatter(area * 14, 0.02, (qx, qy, rr) => {
      const col = pick(["#a8b48a", "#c8c070", "#d89a3a", "#b8bca8", "#8a9a6a"], rr), rad = 0.008 * M * (0.6 + rr() * 1.4);
      x.fillStyle = rgb(jitter(hex(col), 0.1, rr), 0.75); x.beginPath(); x.arc(qx, qy, rad, 0, 6.28); x.fill();
    });
    relief(ppc * 2.4, 49, 0.8, 0.35);
  } else {
    // Sol d'aiguilles : peu de grain, aiguilles peu contrastées, mousse en coussins lisses.
    soilBase("#3a2414", "#5a3820", 7, 0.03);
    needles(area * 1500, ["#6e4426", "#7a4c2a", "#6a4a32", "#74502e"], 0.06);
    needles(area * 700, ["#8e5a2c", "#9a6634", "#a87440"], 0.07);
    mossField(0.56, 70, ["#2a4a16", "#3a6020", "#5a8228", "#7a9e34"], ppc * 1.6, area * 7000, 0.03, 0.25);
    relief(0.08 * M, 71, 0.9, 0.2, true);
    needles(area * 250, ["#8e5a2c", "#9a6634", "#a87440"], 0.07);
    scatter(area * 1.2, 0.35, (qx, qy, rr) => twig(qx, qy, 0.12 + rr() * 0.3, jitter(hex("#5a3a20"), 0.15, rr), 3, rr));
    scatter(area * 1.5, 0.06, (qx, qy, rr) => bark(qx, qy, rr));
    scatter(area * 2.2, 0.08, (qx, qy, rr) => cone(qx, qy, 0.06 + rr() * 0.08, rr() < 0.6, rr));
    scatter(area * 1.1, 0.08, (qx, qy, rr) => pebble(qx, qy, 0.02 + rr() * 0.06, rr));
    scatter(area * 3, 0.02, (qx, qy, rr) => { x.fillStyle = rgb(jitter(hex("#a8b48a"), 0.1, rr), 0.85); x.beginPath(); x.arc(qx, qy, 0.01 * M * (0.6 + rr()), 0, 6.28); x.fill(); }, (px, py) => fbm(px, py, ppc, 80) > 0.6);
    scatter(area * 5, 0.04, (qx, qy, rr) => sprout(qx, qy, pick(["#3e7a30", "#4f8a36"], rr), rr), (px, py) => fbm(px, py, ppc * 0.9, 90) > 0.58);
    relief(ppc * 2.2, 99, 0.85, 0.3);
  }
  return canvas;
}
