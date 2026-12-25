/**
 * Dessin d'un arbre généré (tree-gen.js), vu de dessus, en trois images :
 *   color  : l'arbre (fond transparent), branches encrées puis feuilles, de bas en haut ;
 *   data   : carte du vent — R souplesse (0 au pied, 1 au bout des branches), G phase de la
 *            grosse branche (selon le côté de l'arbre), B phase du rameau (feuilles seules) ;
 *   shadow : ombre portée au sol (noir transparent), avec l'ombre douce au pied du tronc.
 * Marche dans la page comme dans un worker (OffscreenCanvas).
 */
import { mulberry32 } from "./catalog.js";
import { leafShape, norm, stoneOutline } from "./tree-gen.js";

const INK = "#13221a", INK_A = "rgba(19,34,26,0.7)";
/** Légère variation d'une couleur (faces de rocher). */
const jitter3 = (c, r) => c.map((v) => v * (0.96 + r() * 0.08));
const LIGHT = norm([-0.55, -0.7, 0.9]);
/** Décalage de l'ombre par case de hauteur, soleil haut (lumière en haut à gauche). */
export const SHADOW_SHIFT = [0.147, 0.193];
/**
 * Les ombres sont dessinées à pleine force (silhouette, et plus sombre au pied du tronc) ; leur
 * intensité est appliquée à l'affichage (réglage « Intensité des ombres »). Aperçu de l'éditeur :
 * intensité par défaut.
 */
const SHADOW_BODY = 0.62, SHADOW_FOOT = 0.25;
export const SHADOW_DEFAULT = 1;
/**
 * Teinte des ombres : un bleu-vert très sombre plutôt que du noir. Sous un ciel bleu, une ombre
 * sur l'herbe au soleil est froide : elle se lit comme une ombre, pas comme un sol plus foncé.
 */
const SHADOW_COLOR = "rgb(16,14,18)";
/** Marge autour de la couronne, en cases : les feuilles qui dépassent et le balancement au vent. */
export const SPRITE_MARGIN = 0.45;

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = (c, a = 1) => `rgba(${c.map((v) => Math.round(Math.max(0, Math.min(255, v)))).join(",")},${a})`;

/** Flou du bord de l'ombre (pixels) : plus l'ombre tombe loin, plus son bord est doux. */
const shadowBlur = (ppc, sun) => Math.max(0.8, ppc * 0.018 * Math.sqrt(sun));

export function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}

/** Taille des images d'un arbre, en pixels, et position du pied du tronc dans chacune. */
export function spriteLayout(built, ppc, sun = 1) {
  const { tree } = built;
  const half = Math.ceil((tree.R + SPRITE_MARGIN) * ppc);
  const sx = Math.ceil(tree.zmax * SHADOW_SHIFT[0] * sun * ppc), sy = Math.ceil(tree.zmax * SHADOW_SHIFT[1] * sun * ppc);
  const blur = Math.ceil(shadowBlur(ppc, Math.max(1, sun)) * 2);
  return {
    size: half * 2, half,
    shadow: { w: half * 2 + sx + blur, h: half * 2 + sy + blur, cx: half, cy: half }
  };
}

/**
 * Dessine un arbre. ppc : pixels par case.
 * wind = false (aperçu de l'éditeur) : l'arbre d'une seule image (color).
 * wind = true (scène) : l'arbre en morceaux rigides (pieces), chacun dans sa propre image, qui
 *   pivotent au vent autour de leur point d'attache (tree-layer.js) :
 *   { canvas, x0, y0 (coin de l'image), ax, ay (point d'attache), lx, ly (du point d'attache au
 *   centre du feuillage), h (hauteur moyenne, cases), z (ordre de dessin) } — en pixels de l'arbre,
 *   pied du tronc en (half, half).
 * @returns {{color?, pieces?, shadow, half:number, shadowW:number, shadowH:number}}
 */
/**
 * Grain : un fin bruit de matière (taches claires et sombres à trois échelles, de l'ordre du
 * centimètre au décimètre) posé sur tout ce qui est dessiné — feuilles, bois, fleurs — pour
 * casser les aplats. Une texture par finesse de dessin, gardée.
 */
const GRAIN = new Map();
function grainPattern(ctx, S) {
  const cm = S / 150; // pixels pour un centimètre (une case = 1,5 m)
  const key = Math.max(1, Math.round(cm * 4));
  if (!GRAIN.has(key)) {
    const n = 256, c = makeCanvas(n, n), g = c.getContext("2d"), img = g.createImageData(n, n), rand = mulberry32(key * 7919);
    // Bruit de valeur sur une grille qui boucle (la texture se répète sans couture).
    const layer = (cell) => {
      const m = Math.max(2, Math.round(n / cell)), v = Float32Array.from({ length: m * m }, () => rand());
      return (x, y) => {
        const u = (x / n) * m, w = (y / n) * m, i = Math.floor(u), j = Math.floor(w), fx = u - i, fy = w - j;
        const at = (a, b) => v[((b % m) + m) % m * m + ((a % m) + m) % m];
        const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
        return at(i, j) * (1 - sx) * (1 - sy) + at(i + 1, j) * sx * (1 - sy) + at(i, j + 1) * (1 - sx) * sy + at(i + 1, j + 1) * sx * sy;
      };
    };
    const fine = layer(Math.max(1, key / 4)), mid = layer(Math.max(2, key)), big = layer(Math.max(4, key * 4));
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const v = (fine(x, y) - 0.5) * 0.28 + (mid(x, y) - 0.5) * 0.4 + (big(x, y) - 0.5) * 0.45, o = (y * n + x) * 4;
      const c0 = v > 0 ? 255 : 0;
      img.data[o] = v > 0 ? 220 : 0; img.data[o + 1] = v > 0 ? 225 : 8; img.data[o + 2] = v > 0 ? 190 : 0;
      img.data[o + 3] = Math.min(255, Math.abs(v) * 2 * 255 * (v > 0 ? 0.16 : 0.26));
    }
    g.putImageData(img, 0, 0);
    GRAIN.set(key, c);
  }
  return ctx.createPattern(GRAIN.get(key), "repeat");
}

function applyGrain(ctx, S, seed) {
  const pat = grainPattern(ctx, S);
  if (!pat) return;
  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  // Décalage propre à chaque plante : deux voisines n'ont pas le même grain.
  const ox = ((seed * 9301) % 256), oy = ((seed * 49297) % 256);
  ctx.translate(-ox, -oy);
  ctx.fillStyle = pat;
  ctx.fillRect(ox, oy, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
}

/**
 * Feuille de monstera adulte, dans le repère de la feuille (u le long de la nervure, de la base
 * vers la pointe ; v en travers, en longueurs de feuille) : cœur large à deux oreillettes qui
 * débordent derrière le pétiole, fendu de chaque côté en lanières presque jusqu'à la nervure
 * (fentes qui suivent les nervures, vers la pointe), et trous allongés près de la nervure.
 * Une jeune feuille (petite) n'a que peu de fentes, une toute jeune n'en a pas.
 * @returns {{top:number[][], bot:number[][], veins:number[][], holes:number[][]}}
 */
function monsteraLeaf(l, Lp) {
  const lr = mulberry32(((l.seed * 4294967296) ^ 0x6d2b) >>> 0);
  const wide = ((l.W ?? 0.6) / 0.6) * 1.08 / Math.max(0.85, l.f ?? 1);
  // Bord (moitié haute, v positif ici), de l'échancrure de la base à la pointe : courbe lissée.
  const ctrl = [[0.09, 0], [0.0, 0.07], [-0.1, 0.19], [-0.09, 0.35], [0.05, 0.48], [0.28, 0.54], [0.53, 0.49], [0.75, 0.35], [0.91, 0.17], [1.0, 0]];
  const cr = (p0, p1, p2, p3, t) => { const t2 = t * t, t3 = t2 * t; return [0, 1].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)); };
  const curve = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    for (let k = 0; k < 8; k++) curve.push(cr(p0, p1, p2, p3, k / 8));
  }
  curve.push(ctrl.at(-1));
  // Longueur le long du bord, pour placer les fentes.
  const acc = [0];
  for (let i = 1; i < curve.length; i++) acc.push(acc[i - 1] + Math.hypot(curve[i][0] - curve[i - 1][0], curve[i][1] - curve[i - 1][1]));
  const total = acc.at(-1);
  const at = (s) => { const d = s * total; let i = 1; while (i < acc.length - 1 && acc[i] < d) i++; const t = (d - acc[i - 1]) / Math.max(1e-9, acc[i] - acc[i - 1]); return [curve[i - 1][0] + (curve[i][0] - curve[i - 1][0]) * t, curve[i - 1][1] + (curve[i][1] - curve[i - 1][1]) * t]; };
  const mature = Lp < 18 ? 0 : Math.min(1, 0.35 + l.L * 1.2);
  const veins = [], holes = [];
  const side = (sgn) => {
    const n = Math.round(mature * (3 + lr() * 4));
    const cuts = [];
    for (let k = 0; k < n; k++) cuts.push(0.32 + (k + 0.5) / n * 0.56 + (lr() - 0.5) * (0.3 / Math.max(1, n)));
    const pts = [];
    let s = 0;
    const push = (u, v) => pts.push([u, sgn * v * wide]);
    for (const c of cuts) {
      const gap = 0.022 + lr() * 0.016;
      // Bord jusqu'à la fente.
      for (; s < c - gap; s += 0.02) { const [u, v] = at(s); push(u, v); }
      const [mu0, mv0] = at(c - gap), [mu1, mv1] = at(c + gap);
      // Fond de la fente : près de la nervure, un peu plus près de la base que le bord.
      const depth = 0.55 + lr() * 0.3, iu = (mu0 + mu1) / 2 - 0.06, iv = ((mv0 + mv1) / 2) * (1 - depth);
      push(mu0, mv0); push(iu, iv); push(mu1, mv1);
      s = c + gap;
    }
    for (; s <= 1; s += 0.02) { const [u, v] = at(s); push(u, v); }
    push(1, 0);
    // Nervures : une par lanière ; trous entre les fentes, près de la nervure.
    const bounds = [0.12, ...cuts, 0.97];
    for (let k = 0; k < bounds.length - 1; k++) {
      const mid = (bounds[k] + bounds[k + 1]) / 2, [eu, ev] = at(mid);
      veins.push([Math.max(0.05, eu - 0.12), eu, sgn * ev * wide * 0.9]);
      if (mature > 0.5 && k > 0 && lr() < 0.45) holes.push([eu - 0.12 + lr() * 0.04, sgn * ev * wide * (0.18 + lr() * 0.08), 0.03 + lr() * 0.025, 0.012 + lr() * 0.008, sgn * 0.6]);
    }
    return pts;
  };
  // La moitié « haute » du peintre a v négatif.
  const top = side(-1), bot = side(1);
  return { top, bot, veins, holes };
}

const PAL_CACHE = new Map();
/** Palette [sombre, moyen, clair] d'une feuille (liste de trois couleurs), à la teinte de l'arbre. */
function palOf(pal, tone) {
  const k = pal.join() + tone;
  if (!PAL_CACHE.has(k)) PAL_CACHE.set(k, pal.map((c) => hex(c).map((v) => v * tone)));
  return PAL_CACHE.get(k);
}

export function paintTree(built, ppc, { wind = true, sun = 1 } = {}) {
  const { tree, leaves, sp, seed } = built;
  const L = spriteLayout(built, ppc, sun);
  const S = ppc, cx = L.half, cy = L.half;
  let OX = 0, OY = 0;
  const color = wind ? null : makeCanvas(L.size, L.size);
  let ctx = color?.getContext("2d");
  const pal = sp.leaves;
  const vr = mulberry32((seed + 17) >>> 0);
  const tone = 1 + (vr() - 0.5) * 0.12;
  const cDark = hex(pal.dark).map((v) => v * tone), cMid = hex(pal.mid).map((v) => v * tone), cLight = hex(pal.light).map((v) => v * tone);
  const [barkD, barkL] = sp.bark.map(hex);
  const X = (p) => cx + OX + p[0] * S, Y = (p) => cy + OY + p[1] * S;
  const trunkW = tree.R * sp.trunkW * S;
  const zmax = tree.zmax;

  /* Ombre : silhouette projetée au sol, puis adoucie et posée en transparence. */
  const shadow = makeCanvas(L.shadow.w, L.shadow.h);
  {
    const raw = makeCanvas(L.shadow.w, L.shadow.h), s = raw.getContext("2d");
    s.fillStyle = s.strokeStyle = "#000"; s.lineCap = "round";
    const kx = SHADOW_SHIFT[0] * sun, ky = SHADOW_SHIFT[1] * sun;
    const P = (p) => [cx + (p[0] + p[2] * kx) * S, cy + (p[1] + p[2] * ky) * S];
    for (const g of tree.segs) {
      const a = P(g.a), b = P(g.b);
      s.lineWidth = Math.max(1, trunkW * (g.w + g.w2) / 2);
      s.beginPath(); s.moveTo(a[0], a[1]); s.lineTo(b[0], b[1]); s.stroke();
    }
    for (const l of leaves) {
      const c = P(l.p), r = l.L * S * 0.5;
      s.beginPath(); s.ellipse(c[0] + Math.cos(l.ang) * r, c[1] + Math.sin(l.ang) * r, r * 1.05, Math.max(0.5, r * (l.needle ? 0.9 : l.W * 2 * l.f)), l.ang, 0, Math.PI * 2); s.fill();
    }
    const sc = shadow.getContext("2d");
    sc.save(); sc.globalAlpha = SHADOW_BODY; sc.filter = `blur(${shadowBlur(S, Math.max(1, sun))}px)`; sc.drawImage(raw, 0, 0); sc.restore();
    // sun = 0 : silhouette vue d'en haut, que la scène projette elle-même selon l'heure (le pied
    // du tronc y est dessiné à part) ; sinon, ombre déjà projetée, assombrie au pied du tronc.
    if (sun > 0 && sp.form !== "lily") {
      const g0 = sc.createRadialGradient(cx, cy, 0, cx, cy, tree.R * S * 0.6);
      g0.addColorStop(0, `rgba(0,0,0,${SHADOW_FOOT})`); g0.addColorStop(1, "rgba(0,0,0,0)");
      sc.fillStyle = g0; sc.beginPath(); sc.arc(cx, cy, tree.R * S * 0.6, 0, Math.PI * 2); sc.fill();
    }
    sc.globalCompositeOperation = "source-in";
    sc.fillStyle = SHADOW_COLOR; sc.fillRect(0, 0, L.shadow.w, L.shadow.h);
    sc.globalCompositeOperation = "source-over";
  }

  /* Bois et feuilles, triés par hauteur. */
  const items = [];
  for (const g of tree.segs) items.push({ z: Math.min(g.a[2], g.b[2]) - 0.001, g });
  for (const l of leaves) items.push({ z: l.z ?? l.p[2], l });
  items.sort((a, b) => a.z - b.z);

  // Forme d'un morceau de bois : trapèze qui s'affine, arrondi aux deux bouts.
  function woodPath(g, extra) {
    const ax = X(g.a), ay = Y(g.a), bx = X(g.b), by = Y(g.b);
    const wa = Math.max(g.twig ? 0.3 : 0.4, trunkW * g.w / 2) + extra, wb = Math.max(g.twig ? 0.3 : 0.4, trunkW * g.w2 / 2) + extra;
    const len = Math.hypot(bx - ax, by - ay), p = new Path2D();
    if (len < 0.01) { p.arc(ax, ay, wa, 0, Math.PI * 2); return p; }
    const nx = -(by - ay) / len, ny = (bx - ax) / len;
    p.moveTo(ax + nx * wa, ay + ny * wa); p.lineTo(bx + nx * wb, by + ny * wb);
    p.lineTo(bx - nx * wb, by - ny * wb); p.lineTo(ax - nx * wa, ay - ny * wa); p.closePath();
    p.moveTo(ax + wa, ay); p.arc(ax, ay, wa, 0, Math.PI * 2); p.moveTo(bx + wb, by); p.arc(bx, by, wb, 0, Math.PI * 2);
    return p;
  }
  // Bois par lots : encre d'abord, écorce par-dessus, pour que les fourches soient d'un seul tenant.
  const batch = [];
  function flushWood() {
    if (!batch.length) return;
    ctx.fillStyle = INK;
    for (const g of batch) ctx.fill(woodPath(g, g.twig ? 0.35 : Math.min(1.4, 0.5 + trunkW * g.w * 0.08)));
    for (const g of batch) {
      const h = Math.max(0, Math.min(g.a[2], g.b[2])) / zmax;
      ctx.fillStyle = rgb(mix(barkD, barkL, g.root ? 0.25 : 0.15 + 0.55 * h));
      ctx.fill(woodPath(g, 0));
    }
    // Modelé (ombre et reflet) puis texture de l'écorce, sur les branches assez larges.
    ctx.lineCap = "round";
    for (const g of batch) {
      const wpx = trunkW * g.w;
      if (g.twig || wpx < 3) continue;
      const ax = X(g.a), ay = Y(g.a), bx = X(g.b), by = Y(g.b), len = Math.hypot(bx - ax, by - ay);
      if (len < 0.5) continue;
      const nx = -(by - ay) / len, ny = (bx - ax) / len, sgn = nx * LIGHT[0] + ny * LIGHT[1] > 0 ? 1 : -1;
      const wa = trunkW * g.w / 2, wb = trunkW * g.w2 / 2;
      ctx.strokeStyle = rgb(barkD, 0.5); ctx.lineWidth = (wa + wb) * 0.42;
      ctx.beginPath(); ctx.moveTo(ax - nx * sgn * wa * 0.5, ay - ny * sgn * wa * 0.5); ctx.lineTo(bx - nx * sgn * wb * 0.5, by - ny * sgn * wb * 0.5); ctx.stroke();
      ctx.strokeStyle = rgb(barkL, 0.55); ctx.lineWidth = (wa + wb) * 0.26;
      ctx.beginPath(); ctx.moveTo(ax + nx * sgn * wa * 0.45, ay + ny * sgn * wa * 0.45); ctx.lineTo(bx + nx * sgn * wb * 0.45, by + ny * sgn * wb * 0.45); ctx.stroke();
      if (wpx < 5) continue;
      const r2 = mulberry32(((g.a[0] * 7919 + g.a[1] * 104729) * 1e3) | 0);
      if (sp.smoothBark) {
        // Écorce lisse (hêtre) : quelques marbrures claires seulement.
        ctx.strokeStyle = rgb(barkL, 0.35); ctx.lineWidth = Math.max(0.7, wpx * 0.06);
        for (let k = 0; k < len / 12; k++) {
          const t = r2(), mx = ax + (bx - ax) * t, my = ay + (by - ay) * t, wl = trunkW * (g.w + (g.w2 - g.w) * t) / 2;
          const c = (r2() * 2 - 1) * wl * 0.6, l2 = wl * 0.5, dx = (bx - ax) / len, dy = (by - ay) / len;
          ctx.beginPath(); ctx.moveTo(mx + nx * c - dx * l2, my + ny * c - dy * l2); ctx.lineTo(mx + nx * c + dx * l2, my + ny * c + dy * l2); ctx.stroke();
        }
      } else if (sp.birchBark) {
        ctx.strokeStyle = rgb([38, 34, 30], 0.85); ctx.lineWidth = Math.max(1, wpx * 0.08);
        for (let k = 0; k < len / 7; k++) {
          const t = r2(), mx = ax + (bx - ax) * t, my = ay + (by - ay) * t, wl = trunkW * (g.w + (g.w2 - g.w) * t) / 2;
          const c0 = (r2() - 0.6) * wl, c1 = c0 + wl * (0.3 + r2() * 0.5);
          ctx.beginPath(); ctx.moveTo(mx + nx * c0, my + ny * c0); ctx.lineTo(mx + nx * c1, my + ny * c1); ctx.stroke();
        }
      } else if (tree.pine) {
        ctx.strokeStyle = rgb(mix(barkD, [0, 0, 0], 0.3), 0.55); ctx.lineWidth = Math.max(0.7, wpx * 0.045);
        const dx = (bx - ax) / len, dy = (by - ay) / len;
        for (let k = 0; k < len / 6; k++) {
          const t = r2(), mx = ax + (bx - ax) * t, my = ay + (by - ay) * t, wl = trunkW * (g.w + (g.w2 - g.w) * t) / 2;
          const c = (r2() * 2 - 1) * wl * 0.7, l2 = wl * 0.35;
          ctx.beginPath(); ctx.moveTo(mx + nx * c - dx * l2, my + ny * c - dy * l2); ctx.lineTo(mx + nx * c + dx * l2, my + ny * c + dy * l2); ctx.stroke();
        }
      } else {
        ctx.strokeStyle = rgb(mix(barkD, [0, 0, 0], 0.3), 0.55); ctx.lineWidth = Math.max(0.7, wpx * 0.045);
        const lines = Math.max(2, Math.round(wpx / 5));
        for (let k = 0; k < lines; k++) {
          const c = (r2() * 2 - 1) * 0.8, t0 = r2() * 0.3, t1 = 0.7 + r2() * 0.3;
          ctx.beginPath();
          for (let j = 0; j <= 6; j++) {
            const t = t0 + (t1 - t0) * j / 6, wl = trunkW * (g.w + (g.w2 - g.w) * t) / 2, cc = (c + Math.sin(t * 9 + k) * 0.08) * wl;
            const px = ax + (bx - ax) * t + nx * cc, py = ay + (by - ay) * t + ny * cc;
            if (j) ctx.lineTo(px, py); else ctx.moveTo(px, py);
          }
          ctx.stroke();
        }
      }
    }
    batch.length = 0;
  }
  function draw(list, stump) {
  // Charpente d'un seul lot, sous le feuillage ; les rameaux suivent l'ordre de hauteur.
  for (const it of list) if (it.g && !it.g.twig) batch.push(it.g);
  flushWood();
  ctx.lineJoin = "round";
  for (const it of list) {
    if (it.g) { if (it.g.twig) batch.push(it.g); continue; }
    flushWood();
    const l = it.l, x = X(l.p), y = Y(l.p), Lp = l.L * S, h = l.p[2] / zmax;
    if (l.stone) {
      // Rocher : bloc anguleux aux arêtes à peine émoussées. Un sommet décentré, d'où partent les
      // arêtes vers les coins : chaque face est éclairée selon son orientation (lumière en haut à
      // gauche). Fissures, lichens en petites rosettes, ombre portée au sol.
      const lr = mulberry32((l.seed * 4294967296) >>> 0), c = hex(l.color), rr = Math.max(1, Lp / 2);
      const { pts, top } = stoneOutline(l, rr, x, y, lr), n = pts.length;
      // Arêtes à peine émoussées : chaque coin est arrondi sur un petit bout.
      const shape = (dx = 0, dy = 0) => {
        const p = new Path2D(), at = (i, t) => { const a = pts[i % n], b = pts[(i + 1) % n]; return [a[0] + (b[0] - a[0]) * t + dx, a[1] + (b[1] - a[1]) * t + dy]; };
        p.moveTo(...at(0, 0.18));
        for (let i = 0; i < n; i++) { p.lineTo(...at(i, 0.82)); const c2 = pts[(i + 1) % n]; p.quadraticCurveTo(c2[0] + dx, c2[1] + dy, ...at(i + 1, 0.18)); }
        p.closePath(); return p;
      };
      ctx.fillStyle = "rgba(10,8,5,0.35)"; ctx.fill(shape(rr * 0.25, rr * 0.3));
      const body = shape();
      ctx.lineJoin = "round"; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(0.7, rr * 0.06); ctx.stroke(body);
      ctx.save(); ctx.clip(body);
      // Faces en éventail autour du sommet.
      for (let k = 0; k < n; k++) {
        const a = pts[k], b = pts[(k + 1) % n], mx = (a[0] + b[0]) / 2 - top[0], my = (a[1] + b[1]) / 2 - top[1];
        const lit = -(mx * 0.7071 + my * 0.7071) / (Math.hypot(mx, my) || 1);
        const face = mix(c, lit > 0 ? [255, 250, 240] : [0, 0, 0], Math.abs(lit) * (lit > 0 ? 0.24 : 0.34));
        // Les faces débordent un peu sur leurs voisines : pas de joint net partout.
        const m = 1.04;
        ctx.beginPath(); ctx.moveTo(...top); ctx.lineTo(top[0] + (a[0] - top[0]) * m, top[1] + (a[1] - top[1]) * m); ctx.lineTo(top[0] + (b[0] - top[0]) * m, top[1] + (b[1] - top[1]) * m); ctx.closePath();
        ctx.fillStyle = rgb(jitter3(face, lr)); ctx.fill();
        if (lr() < 0.55) { ctx.strokeStyle = rgb(mix(face, [0, 0, 0], 0.35), 0.18); ctx.lineWidth = Math.max(0.4, rr * 0.02); ctx.beginPath(); ctx.moveTo(...top); ctx.lineTo(...a); ctx.stroke(); }
      }
      // Grain de la pierre.
      for (let k = 0; k < 40; k++) {
        const a = lr() * Math.PI * 2, d = rr * Math.sqrt(lr());
        ctx.fillStyle = lr() < 0.5 ? "rgba(0,0,0,0.12)" : "rgba(255,255,255,0.12)";
        ctx.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d, Math.max(0.5, rr * 0.03), Math.max(0.5, rr * 0.03));
      }
      // Fissures.
      ctx.strokeStyle = rgb(mix(c, [0, 0, 0], 0.6), 0.75); ctx.lineWidth = Math.max(0.4, rr * 0.025);
      for (let k = 0; k < Math.floor(lr() * 3); k++) {
        let a = lr() * Math.PI * 2, px = x + Math.cos(a) * rr * 0.85, py = y + Math.sin(a) * rr * 0.85;
        ctx.beginPath(); ctx.moveTo(px, py); a += Math.PI + (lr() - 0.5) * 0.8;
        for (let j = 0; j < 4; j++) { a += (lr() - 0.5) * 0.9; px += Math.cos(a) * rr * 0.18; py += Math.sin(a) * rr * 0.18; ctx.lineTo(px, py); }
        ctx.stroke();
      }
      // Lichens : rosettes de points serrés (gris-vert, jaune, orange) ; mousse au pied, à l'ombre.
      for (let k = 0; k < 2 + Math.floor(lr() * 4); k++) {
        const a = lr() * Math.PI * 2, d = rr * Math.sqrt(lr()) * 0.8, cx = x + Math.cos(a) * d, cy = y + Math.sin(a) * d;
        const col = hex(["#9aa47e", "#b8b070", "#c48a40", "#a8ac98"][Math.floor(lr() * 4)]), sz = rr * (0.06 + lr() * 0.1);
        for (let j = 0; j < 14; j++) { const b = lr() * Math.PI * 2, e = sz * Math.sqrt(lr()); ctx.fillStyle = rgb(mix(col, [0, 0, 0], lr() * 0.2), 0.45); ctx.beginPath(); ctx.arc(cx + Math.cos(b) * e, cy + Math.sin(b) * e, Math.max(0.35, sz * 0.14), 0, Math.PI * 2); ctx.fill(); }
      }
      // Neige : une calotte blanche sur le dessus, bleutée dans les creux, bord irrégulier.
      if (l.snow) {
        const cap = new Path2D(), m = 16;
        for (let k = 0; k <= m; k++) {
          const a = (k / m) * Math.PI * 2, q = rr * (0.62 + 0.12 * Math.sin(a * 3 + l.seed * 20) + 0.08 * Math.sin(a * 7 + l.seed * 9));
          const px = top[0] + Math.cos(a) * q, py = top[1] + Math.sin(a) * q * 0.85;
          k ? cap.lineTo(px, py) : cap.moveTo(px, py);
        }
        cap.closePath();
        ctx.fillStyle = "rgba(90,110,140,0.35)"; ctx.save(); ctx.translate(rr * 0.06, rr * 0.08); ctx.fill(cap); ctx.restore();
        const sg = ctx.createLinearGradient(top[0] - rr, top[1] - rr, top[0] + rr, top[1] + rr);
        sg.addColorStop(0, "#ffffff"); sg.addColorStop(0.6, "#eef3f8"); sg.addColorStop(1, "#c4d2e2");
        ctx.fillStyle = sg; ctx.fill(cap);
        ctx.restore();
        continue;
      }
      if (lr() < 0.5) for (let j = 0; j < 20; j++) { const b = 0.3 + lr() * 1.2, e = rr * (0.7 + lr() * 0.3); ctx.fillStyle = rgb(hex(["#2f5a22", "#4a7a2e", "#6a9a3a"][Math.floor(lr() * 3)]), 0.6); ctx.beginPath(); ctx.arc(x + Math.cos(b) * e, y + Math.sin(b) * e, Math.max(0.4, rr * 0.05), 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
      continue;
    }
    if (l.daisy) {
      // Fleur des champs, vue de dessus : pétales autour d'un cœur (coquelicot à quatre grands
      // pétales et cœur noir, bleuet frangé, marguerite blanche, bouton d'or, centaurée).
      const lr = mulberry32((l.seed * 4294967296) >>> 0), c1 = hex(l.color), c2 = hex(l.color2 ?? "#f0c020"), n = l.petals ?? 6, rr = Math.max(0.9, Lp / 2);
      const w = n <= 5 ? 0.62 : n <= 10 ? 0.32 : 0.2;
      ctx.lineWidth = Math.max(0.4, rr * 0.08); ctx.strokeStyle = INK_A;
      for (let k = 0; k < n; k++) {
        const a = l.ang + (k / n) * Math.PI * 2 + (lr() - 0.5) * 0.15, ca = Math.cos(a), sa = Math.sin(a);
        ctx.beginPath(); ctx.ellipse(x + ca * rr * 0.5, y + sa * rr * 0.5, rr * 0.55, rr * w, a, 0, Math.PI * 2);
        ctx.stroke(); ctx.fillStyle = rgb(mix(c1, [255, 255, 255], lr() * 0.18)); ctx.fill();
      }
      ctx.fillStyle = rgb(c2); ctx.beginPath(); ctx.arc(x, y, rr * (n <= 5 ? 0.3 : 0.26), 0, Math.PI * 2); ctx.fill();
      continue;
    }
    if (l.knee) {
      // Genou de cyprès : bosse de bois conique, côtes d'écorce, sommet arrondi plus clair,
      // cerne d'eau calme au pied.
      const lr = mulberry32((l.seed * 4294967296) >>> 0), c = hex(l.color), rr = Math.max(1, Lp / 2);
      const blob = (k, dx = 0, dy = 0) => { const p = new Path2D(); for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI * 2, q = rr * k * (1 + 0.14 * Math.sin(a * 3 + l.seed * 20) + 0.07 * Math.sin(a * 5 + l.seed * 7)); const px = x + dx + Math.cos(a) * q, py = y + dy + Math.sin(a) * q; i ? p.lineTo(px, py) : p.moveTo(px, py); } p.closePath(); return p; };
      ctx.strokeStyle = "rgba(200,220,210,0.18)"; ctx.lineWidth = Math.max(0.6, rr * 0.08); ctx.stroke(blob(1.35));
      ctx.fillStyle = INK; ctx.fill(blob(1.08));
      ctx.fillStyle = rgb(mix(c, [0, 0, 0], 0.35)); ctx.fill(blob(1));
      const g = ctx.createRadialGradient(x - rr * 0.3, y - rr * 0.35, rr * 0.05, x, y, rr);
      g.addColorStop(0, rgb(mix(c, [230, 210, 180], 0.45))); g.addColorStop(0.6, rgb(c)); g.addColorStop(1, rgb(mix(c, [0, 0, 0], 0.3)));
      ctx.fillStyle = g; ctx.fill(blob(0.82, -rr * 0.06, -rr * 0.08));
      ctx.strokeStyle = rgb(mix(c, [0, 0, 0], 0.45), 0.6); ctx.lineWidth = Math.max(0.5, rr * 0.06);
      for (let k = 0; k < 6; k++) { const a = lr() * Math.PI * 2; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * rr * 0.3, y + Math.sin(a) * rr * 0.3); ctx.lineTo(x + Math.cos(a + 0.15) * rr * 0.95, y + Math.sin(a + 0.15) * rr * 0.95); ctx.stroke(); }
      continue;
    }
    if (l.cap && l.funnel) {
      // Girolle : entonnoir jaune d'or au bord ondulé, plis qui descendent du cœur creux.
      const c = hex(l.color), rr = Math.max(0.8, Lp / 2);
      const edge = new Path2D();
      for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI * 2, q = rr * (1 + 0.12 * Math.sin(a * 5 + l.seed * 30)); const px = x + Math.cos(a) * q, py = y + Math.sin(a) * q; i ? edge.lineTo(px, py) : edge.moveTo(px, py); }
      edge.closePath();
      ctx.fillStyle = INK; ctx.save(); ctx.lineWidth = Math.max(0.6, rr * 0.15); ctx.strokeStyle = INK; ctx.stroke(edge); ctx.restore();
      const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
      g.addColorStop(0, rgb(mix(c, [80, 40, 0], 0.45))); g.addColorStop(0.45, rgb(c)); g.addColorStop(1, rgb(mix(c, [255, 240, 180], 0.35)));
      ctx.fillStyle = g; ctx.fill(edge);
      ctx.strokeStyle = rgb(mix(c, [90, 50, 0], 0.4), 0.5); ctx.lineWidth = Math.max(0.4, rr * 0.05);
      for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 + l.seed; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * rr * 0.2, y + Math.sin(a) * rr * 0.2); ctx.lineTo(x + Math.cos(a) * rr * 0.85, y + Math.sin(a) * rr * 0.85); ctx.stroke(); }
      continue;
    }
    if (l.endcut) {
      // Bout de tronc cassé : bois clair, cernes, éclats.
      const r = Math.max(1, (trunkW * l.w) / 2), [w0, w1] = (sp.wood ?? ["#8a7050", "#b09670"]).map(hex);
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x, y, r * 1.05, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rgb(w0); ctx.beginPath(); ctx.arc(x, y, r * 0.92, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rgb(w1, 0.6); ctx.beginPath(); ctx.arc(x - r * 0.08, y - r * 0.08, r * 0.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = rgb(mix(w0, [50, 30, 10], 0.5), 0.55); ctx.lineWidth = Math.max(0.5, r * 0.04);
      for (let k = 0.2; k < 0.9; k += 0.17) { ctx.beginPath(); ctx.arc(x, y, r * k, 0, Math.PI * 2); ctx.stroke(); }
      continue;
    }
    if (l.moss) {
      // Coussin de mousse : petits points serrés, plus clairs au sommet.
      const lr = mulberry32((l.seed * 4294967296) >>> 0), rr = Math.max(1, Lp / 2);
      if (rr > 4) {
        // Assez grand pour se lire : un coussin au bord festonné, cerné d'encre, bombé vers la lumière.
        const n = 9 + Math.floor(rr / 3), pad = new Path2D(), at = (a) => rr * (0.82 + 0.16 * Math.sin(a * 3 + l.seed * 40) + 0.08 * Math.sin(a * 5 + l.seed * 90));
        for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, q = at(a), e = rr * (0.18 + lr() * 0.12); pad.moveTo(x + Math.cos(a) * q * 0.85 + e, y + Math.sin(a) * q * 0.85); pad.arc(x + Math.cos(a) * q * 0.85, y + Math.sin(a) * q * 0.85, e, 0, Math.PI * 2); }
        const heart = new Path2D(); for (let k = 0; k <= 24; k++) { const a = (k / 24) * Math.PI * 2, q = at(a) * 0.9; k ? heart.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q) : heart.moveTo(x + q, y); }
        ctx.strokeStyle = "rgba(24,34,14,0.8)"; ctx.lineWidth = Math.max(1, rr * 0.07); ctx.stroke(pad);
        ctx.fillStyle = "#46601f"; ctx.fill(pad); ctx.fill(heart);
        for (let k = 0; k < 60; k++) {
          const a = lr() * Math.PI * 2, d = Math.sqrt(lr()), q = at(a) * d * 0.95, lit = 0.5 - 0.5 * d * (Math.cos(a) * 0.62 + Math.sin(a) * 0.78);
          ctx.fillStyle = rgb(mix([58, 80, 26], [176, 190, 82], Math.min(1, lit * 0.8 + (lr() - 0.4) * 0.4)), 0.85);
          ctx.beginPath(); ctx.arc(x + Math.cos(a) * q, y + Math.sin(a) * q, Math.max(0.6, rr * (0.035 + lr() * 0.055)), 0, Math.PI * 2); ctx.fill();
        }
        continue;
      }
      for (let k = 0; k < 18; k++) {
        const a = lr() * Math.PI * 2, d = rr * Math.sqrt(lr());
        ctx.fillStyle = rgb(mix(hex(["#2a5a1c", "#4a8a2c", "#7ab446"][Math.floor(lr() * 3)]), [0, 0, 0], d / rr * 0.3), 0.9);
        ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, Math.max(0.5, rr * (0.12 + lr() * 0.12)), 0, Math.PI * 2); ctx.fill();
      }
      continue;
    }
    if (l.bracket) {
      // Champignon en console : demi-disque collé au flanc, zones concentriques.
      const c = hex(l.color), rr = Math.max(1, Lp / 2), a0 = l.ang - Math.PI / 2;
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x, y, rr * 1.1, a0, a0 + Math.PI); ctx.closePath(); ctx.fill();
      for (const [k, t] of [[1, 0], [0.72, 0.25], [0.45, 0.5]]) {
        ctx.fillStyle = rgb(mix(c, [60, 40, 20], t)); ctx.beginPath(); ctx.arc(x, y, rr * k, a0, a0 + Math.PI); ctx.closePath(); ctx.fill();
      }
      continue;
    }
    if (l.fruit || l.cap) {
      // Baie ou chapeau de champignon : disque encré, ombré du côté opposé à la lumière.
      const rr = Math.max(0.6, Lp / 2), c = hex(l.color);
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x, y, rr + Math.max(0.5, rr * 0.12), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rgb(mix(c, [0, 0, 0], 0.25)); ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rgb(c); ctx.beginPath(); ctx.arc(x - rr * 0.12, y - rr * 0.15, rr * 0.82, 0, Math.PI * 2); ctx.fill();
      if (l.cap) {
        // Chapeau : bord plus pâle, bosse au centre.
        ctx.strokeStyle = rgb(mix(c, [240, 225, 195], 0.4), 0.7); ctx.lineWidth = Math.max(0.5, rr * 0.1);
        ctx.beginPath(); ctx.arc(x, y, rr * 0.9, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = rgb(mix(c, [0, 0, 0], 0.15), 0.6); ctx.beginPath(); ctx.arc(x, y, rr * 0.3, 0, Math.PI * 2); ctx.fill();
      }
      if (l.cap && l.dots) {
        const lr = mulberry32((l.seed * 4294967296) >>> 0);
        ctx.fillStyle = "rgba(245,238,225,0.95)";
        for (let k = 0; k < 9; k++) { const a = lr() * Math.PI * 2, d = rr * 0.7 * Math.sqrt(lr()); ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, Math.max(0.4, rr * (0.07 + lr() * 0.06)), 0, Math.PI * 2); ctx.fill(); }
      }
      // Reflet : baie luisante ; fleurs (bruyère, ajonc) et chapeaux mats.
      if (!l.matte) {
        ctx.fillStyle = `rgba(255,255,255,${l.cap ? 0.25 : 0.55})`;
        ctx.beginPath(); ctx.arc(x - rr * 0.35, y - rr * 0.4, rr * (l.cap ? 0.35 : 0.25), 0, Math.PI * 2); ctx.fill();
      }
      continue;
    }
    if (l.plume) {
      // Plumeau de roseau : panicule soyeuse, penchée, faite de fins épillets.
      const lr = mulberry32((l.seed * 4294967296) >>> 0), c = hex(l.color);
      const ca = Math.cos(l.ang), sa = Math.sin(l.ang);
      ctx.lineCap = "round";
      for (let k = 0; k < 14; k++) {
        const t = lr(), along = Lp * (0.15 + 0.85 * t), side = (lr() - 0.5) * Lp * 0.35 * Math.sin(Math.PI * t);
        const bx = x + ca * along - sa * side, by = y + sa * along + ca * side;
        const len = Lp * (0.12 + lr() * 0.12), a2 = l.ang + (lr() - 0.5) * 0.9;
        ctx.strokeStyle = rgb(mix(c, [235, 220, 200], lr() * 0.45), 0.85); ctx.lineWidth = Math.max(0.7, Lp * 0.045);
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a2) * len, by + Math.sin(a2) * len); ctx.stroke();
      }
      ctx.strokeStyle = rgb(mix(c, [0, 0, 0], 0.3)); ctx.lineWidth = Math.max(0.6, Lp * 0.03);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + ca * Lp, y + sa * Lp); ctx.stroke();
      continue;
    }
    if (l.spike) {
      // Épi de massette : cigare brun velouté, et sa pointe fine.
      // Vu d'en haut, l'épi est presque debout : on n'en voit qu'un court cigare penché.
      const c = hex(l.color), ca = Math.cos(l.ang), sa = Math.sin(l.ang), r = Math.max(0.8, Lp * 0.16);
      const x1 = x + ca * Lp * 0.45, y1 = y + sa * Lp * 0.45;
      ctx.lineCap = "round";
      // Épi minuscule à l'écran (lavande vue de loin) : un bord de sa couleur, pas d'encre.
      ctx.strokeStyle = r < 1.5 ? rgb(mix(c, [0, 0, 0], 0.35)) : INK; ctx.lineWidth = r * 2 + Math.max(1, r * 0.4);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.strokeStyle = rgb(c); ctx.lineWidth = r * 2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.strokeStyle = rgb(mix(c, [255, 230, 200], 0.25)); ctx.lineWidth = r * 0.8;
      ctx.beginPath(); ctx.moveTo(x - sa * r * 0.4, y + ca * r * 0.4); ctx.lineTo(x1 - sa * r * 0.4, y1 + ca * r * 0.4); ctx.stroke();
      ctx.strokeStyle = rgb([120, 110, 70]); ctx.lineWidth = Math.max(0.5, r * 0.25);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 + ca * Lp * 0.2, y1 + sa * Lp * 0.2); ctx.stroke();
      continue;
    }
    if (l.tuft) {
      // Grappe de jonc : quelques capsules brunes serrées.
      const lr = mulberry32((l.seed * 4294967296) >>> 0), c = hex(l.color);
      for (let k = 0; k < 6; k++) {
        const a = lr() * Math.PI * 2, d = Lp * 0.5 * lr(), r = Math.max(0.6, Lp * (0.18 + lr() * 0.1));
        ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r + 0.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rgb(mix(c, [230, 200, 150], lr() * 0.3)); ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r, 0, Math.PI * 2); ctx.fill();
      }
      continue;
    }
    if (l.pad) {
      // Feuille de nénuphar : disque fendu jusqu'au centre, nervures rayonnantes, bord un peu relevé.
      const rr = Math.max(1, Lp / 2), notch = 0.22;
      const a0 = l.ang + notch, a1 = l.ang + Math.PI * 2 - notch;
      const pad = new Path2D();
      pad.moveTo(x, y); pad.arc(x, y, rr, a0, a1); pad.closePath();
      ctx.fillStyle = INK; ctx.save(); ctx.lineWidth = Math.max(1, rr * 0.08); ctx.strokeStyle = INK_A; ctx.stroke(pad); ctx.restore();
      const base = mix(cMid, l.shade > 0.5 ? cLight : cDark, Math.abs(l.shade - 0.5) * 0.6);
      ctx.fillStyle = rgb(base); ctx.fill(pad);
      const g = ctx.createRadialGradient(x - rr * 0.3, y - rr * 0.35, rr * 0.1, x, y, rr);
      g.addColorStop(0, rgb(cLight, 0.35)); g.addColorStop(1, rgb(cDark, 0.25));
      ctx.fillStyle = g; ctx.fill(pad);
      ctx.strokeStyle = rgb(mix(base, cLight, 0.5), 0.55); ctx.lineWidth = Math.max(0.5, rr * 0.03);
      ctx.beginPath();
      for (let k = 1; k < 12; k++) { const a = a0 + (a1 - a0) * k / 12; ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * rr * 0.9, y + Math.sin(a) * rr * 0.9); }
      ctx.stroke();
      continue;
    }
    if (l.cigar) {
      // Jeune feuille de bananier roulée en cigare, dressée : vue d'en haut, un cornet vert clair.
      const rr = Math.max(1.2, Lp / 2), g = ctx.createRadialGradient(x - rr * 0.3, y - rr * 0.3, rr * 0.1, x, y, rr);
      g.addColorStop(0, "#d8ee9a"); g.addColorStop(1, "#6aa03a");
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x, y, rr * 1.1, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(60,90,30,0.7)"; ctx.lineWidth = Math.max(0.6, rr * 0.12);
      ctx.beginPath(); for (let k = 0; k <= 16; k++) { const t = k / 16, a = l.ang + t * Math.PI * 3.5, r = rr * (1 - t * 0.85); const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py); } ctx.stroke();
      continue;
    }
    if (l.bloom && l.bud) {
      // Bouton d'hibiscus : pétales encore vrillés dans les sépales verts.
      const rr = Math.max(1, Lp / 2), c1 = hex(l.color), ca = Math.cos(l.ang), sa = Math.sin(l.ang);
      ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(x, y, rr * 1.15, rr * 0.7, l.ang, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rgb(c1); ctx.beginPath(); ctx.ellipse(x + ca * rr * 0.2, y + sa * rr * 0.2, rr * 0.9, rr * 0.5, l.ang, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = rgb(mix(c1, [0, 0, 0], 0.35)); ctx.lineWidth = Math.max(0.5, rr * 0.1);
      ctx.beginPath(); ctx.moveTo(x - ca * rr * 0.4, y - sa * rr * 0.4); ctx.lineTo(x + ca * rr, y + sa * rr); ctx.stroke();
      ctx.fillStyle = "#3a7a2a"; ctx.beginPath(); ctx.ellipse(x - ca * rr * 0.45, y - sa * rr * 0.45, rr * 0.45, rr * 0.55, l.ang, 0, Math.PI * 2); ctx.fill();
      continue;
    }
    if (l.bloom) {
      // Fleur d'hibiscus : cinq grands pétales obovales qui se chevauchent en hélice, veinés,
      // l'œil sombre au cœur, et la longue colonne d'étamines qui dépasse (pollen jaune, cinq
      // stigmates rouges).
      const lr = mulberry32((l.seed * 4294967296) >>> 0), c1 = hex(l.color), c2 = hex(l.color2 ?? l.color), rr = Math.max(1.6, Lp / 2);
      const eye = mix(c1, [70, 0, 10], 0.65);
      const petal = (a) => {
        const p = new Path2D(), ca = Math.cos(a), sa = Math.sin(a), nx = -sa, ny = ca, L = rr * (0.95 + lr() * 0.1), Wd = rr * 0.55;
        p.moveTo(x + ca * rr * 0.08, y + sa * rr * 0.08);
        p.bezierCurveTo(x + ca * L * 0.3 + nx * Wd * 0.9, y + sa * L * 0.3 + ny * Wd * 0.9, x + ca * L * 1.05 + nx * Wd * 0.75, y + sa * L * 1.05 + ny * Wd * 0.75, x + ca * L, y + sa * L);
        p.bezierCurveTo(x + ca * L * 1.05 - nx * Wd * 0.55, y + sa * L * 1.05 - ny * Wd * 0.55, x + ca * L * 0.35 - nx * Wd * 0.5, y + sa * L * 0.35 - ny * Wd * 0.5, x + ca * rr * 0.08, y + sa * rr * 0.08);
        return p;
      };
      for (let k = 0; k < 5; k++) {
        const a = l.ang + (k / 5) * Math.PI * 2, p = petal(a);
        ctx.strokeStyle = INK_A; ctx.lineWidth = Math.max(0.7, rr * 0.07); ctx.stroke(p);
        const g = ctx.createRadialGradient(x, y, rr * 0.05, x, y, rr * 1.05);
        g.addColorStop(0, rgb(eye)); g.addColorStop(0.28, rgb(mix(c1, eye, 0.3))); g.addColorStop(0.6, rgb(c1)); g.addColorStop(1, rgb(mix(c2, [255, 255, 255], 0.1)));
        ctx.fillStyle = g; ctx.fill(p);
        // Veines du pétale et ombre de celui qui le recouvre.
        ctx.save(); ctx.clip(p);
        ctx.strokeStyle = rgb(mix(c1, [60, 0, 10], 0.4), 0.35); ctx.lineWidth = Math.max(0.35, rr * 0.025);
        ctx.beginPath(); for (let v = -2; v <= 2; v++) { const b = a + v * 0.16; ctx.moveTo(x + Math.cos(a) * rr * 0.25, y + Math.sin(a) * rr * 0.25); ctx.lineTo(x + Math.cos(b) * rr * 0.95, y + Math.sin(b) * rr * 0.95); } ctx.stroke();
        ctx.fillStyle = "rgba(40,0,10,0.18)"; ctx.beginPath(); ctx.arc(x + Math.cos(a - 0.9) * rr * 0.5, y + Math.sin(a - 0.9) * rr * 0.5, rr * 0.45, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      // Colonne d'étamines.
      const ca = Math.cos(l.ang + 0.5), sa = Math.sin(l.ang + 0.5), ex = x + ca * rr * 0.95, ey = y + sa * rr * 0.95;
      ctx.strokeStyle = rgb(mix(c1, [255, 230, 200], 0.2)); ctx.lineWidth = Math.max(0.7, rr * 0.07); ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.fillStyle = "#f2cc3a";
      for (let k = 0; k < 7; k++) { const t = 0.55 + lr() * 0.35, o = (lr() - 0.5) * rr * 0.16; ctx.beginPath(); ctx.arc(x + ca * rr * t - sa * o, y + sa * rr * t + ca * o, Math.max(0.4, rr * 0.05), 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = "#b01020";
      for (let k = 0; k < 5; k++) { const a = l.ang + k * 1.256; ctx.beginPath(); ctx.arc(ex + Math.cos(a) * rr * 0.08, ey + Math.sin(a) * rr * 0.08, Math.max(0.4, rr * 0.045), 0, Math.PI * 2); ctx.fill(); }
      continue;
    }
    if (l.bract) {
      // Inflorescence d'héliconia : bractées en bateau, alternées en zigzag, rouges à pointe jaune.
      const c1 = hex(l.color), c2 = hex(l.color2 ?? l.color), ca = Math.cos(l.ang), sa = Math.sin(l.ang), n = 6;
      ctx.strokeStyle = rgb([60, 110, 50]); ctx.lineWidth = Math.max(0.6, Lp * 0.03);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + ca * Lp, y + sa * Lp); ctx.stroke();
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n, side = k % 2 ? 1 : -1, bx = x + ca * Lp * t, by = y + sa * Lp * t;
        const len = Lp * 0.42 * (1 - t * 0.4), a = l.ang + side * 0.95, tx = bx + Math.cos(a) * len, ty = by + Math.sin(a) * len;
        const nx = -Math.sin(a) * len * 0.5, ny = Math.cos(a) * len * 0.5;
        const b = new Path2D();
        b.moveTo(bx - ca * len * 0.2, by - sa * len * 0.2);
        b.quadraticCurveTo((bx + tx) / 2 + nx, (by + ty) / 2 + ny, tx, ty);
        b.quadraticCurveTo((bx + tx) / 2 - nx, (by + ty) / 2 - ny, bx + ca * len * 0.2, by + sa * len * 0.2);
        b.closePath();
        ctx.strokeStyle = INK_A; ctx.lineWidth = Math.max(0.7, len * 0.08); ctx.stroke(b);
        const g = ctx.createLinearGradient(bx, by, tx, ty);
        g.addColorStop(0, rgb(mix(c1, [0, 0, 0], 0.15))); g.addColorStop(0.7, rgb(c1)); g.addColorStop(1, rgb(c2));
        ctx.fillStyle = g; ctx.fill(b);
      }
      continue;
    }
    if (l.fiddle) {
      // Crosse de fougère : spirale brun-vert, velue.
      ctx.strokeStyle = INK_A; ctx.lineCap = "round";
      for (const [w, col] of [[Math.max(1.4, Lp * 0.22), INK_A], [Math.max(0.9, Lp * 0.14), rgb([120, 100, 50])]]) {
        ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath();
        for (let k = 0; k <= 20; k++) { const t = k / 20, a = l.ang + t * Math.PI * 3, r = Lp * 0.5 * (1 - t * 0.8); const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
        ctx.stroke();
      }
      continue;
    }
    if (l.flower) {
      // Fleur de nénuphar : deux couronnes de pétales pointus, cœur jaune.
      const lr = mulberry32((l.seed * 4294967296) >>> 0), c1 = hex(l.color), c2 = hex(l.color2 ?? l.color), rr = Math.max(1.5, Lp / 2);
      for (const [ring, k0, col] of [[1, 12, c2], [0.7, 10, c1]]) {
        for (let k = 0; k < k0; k++) {
          const a = l.ang + (k / k0) * Math.PI * 2 + (ring < 1 ? 0.3 : 0) + (lr() - 0.5) * 0.15;
          const r = rr * ring, w = r * 0.32;
          const tipx = x + Math.cos(a) * r, tipy = y + Math.sin(a) * r, nx = -Math.sin(a) * w, ny = Math.cos(a) * w;
          const pe = new Path2D();
          pe.moveTo(x, y); pe.quadraticCurveTo(x + Math.cos(a) * r * 0.5 + nx, y + Math.sin(a) * r * 0.5 + ny, tipx, tipy);
          pe.quadraticCurveTo(x + Math.cos(a) * r * 0.5 - nx, y + Math.sin(a) * r * 0.5 - ny, x, y);
          ctx.strokeStyle = INK_A; ctx.lineWidth = Math.max(0.6, rr * 0.04); ctx.stroke(pe);
          ctx.fillStyle = rgb(mix(col, [255, 255, 255], lr() * 0.25)); ctx.fill(pe);
        }
      }
      ctx.fillStyle = "#e8b83a"; ctx.beginPath(); ctx.arc(x, y, rr * 0.22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#f6d86a"; ctx.beginPath(); ctx.arc(x - rr * 0.05, y - rr * 0.05, rr * 0.12, 0, Math.PI * 2); ctx.fill();
      continue;
    }
    if (l.needle) {
      // Touffe de 5 aiguilles.
      const lr = mulberry32((l.seed * 4294967296) >>> 0);
      const tip = Math.min(1, Math.hypot(l.p[0], l.p[1]) / tree.R);
      let base = mix(mix(cDark, cLight, Math.min(1, 0.05 + h * 0.55 + tip * 0.2)), l.shade > 0.5 ? cLight : cDark, Math.abs(l.shade - 0.5) * 0.7);
      // Résineux : les branches tournées vers le soleil sont claires, celles de l'autre côté sombres.
      if (sp.form === "conifer") {
        const sun = -((l.p[0] / tree.R + Math.cos(l.ang) * 0.4) * 0.62 + (l.p[1] / tree.R + Math.sin(l.ang) * 0.4) * 0.78);
        base = sun > 0 ? mix(base, cLight, Math.min(0.75, sun * 0.8)) : mix(base, mix(cDark, [6, 14, 14], 0.5), Math.min(0.85, -sun * 1.1));
      }
      const ends = [];
      for (let k = 0; k < 5; k++) { const a = l.ang + (lr() - 0.5) * 1.3, d = Lp * (0.7 + lr() * 0.3); ends.push([x + Math.cos(a) * d, y + Math.sin(a) * d]); }
      ctx.strokeStyle = INK_A; ctx.lineWidth = Math.max(1.1, Lp * 0.06);
      ctx.beginPath(); for (const [ex, ey] of ends) { ctx.moveTo(x, y); ctx.lineTo(ex, ey); } ctx.stroke();
      ctx.strokeStyle = rgb(base); ctx.lineWidth = Math.max(0.6, Lp * 0.03);
      ctx.beginPath(); for (const [ex, ey] of ends) { ctx.moveTo(x, y); ctx.lineTo(ex, ey); } ctx.stroke();
      continue;
    }
    // Une feuille : limbe en deux moitiés (côté éclairé plus clair), contour encré ;
    // pétiole et nervure seulement si elle est assez grande à l'image.
    const ca = Math.cos(l.ang), sa = Math.sin(l.ang);
    const off = l.off ?? 0.14;
    const W = (u, v) => [x + ((u + off) * ca - v * l.f * sa) * Lp, y + ((u + off) * sa + v * l.f * ca) * Lp];
    const isMonstera = (l.shape ?? sp.leaf) === "monstera";
    const mon = isMonstera ? monsteraLeaf(l, Lp) : null;
    const { top, bot } = mon ?? leafShape(l, l.shape ?? sp.leaf, l.shape === "fern" ? (Lp < 10 ? 12 : 24) : Lp < 10 ? 8 : Lp < 22 ? 16 : 36);
    // Palette propre à la feuille (liane) ou celle de l'arbre.
    const [cD, cM, cL] = l.pal ? palOf(l.pal, tone) : [cDark, cMid, cLight];
    let base = mix(cD, cM, Math.min(1, 0.05 + h));
    // Houppier : la place de la feuille sur sa touffe règle sa lumière (tree-gen.js, domes).
    if (l.vol !== undefined) base = l.vol > 0 ? mix(cM, cL, l.vol * 0.85) : mix(cM, mix(cD, [8, 16, 14], 0.35), Math.min(1, -l.vol * 1.25));
    base = mix(base, l.shade > 0.5 ? cL : cD, Math.abs(l.shade - 0.5) * (l.vol === undefined ? 0.4 : 0.28));
    const litTop = sa * LIGHT[0] - ca * LIGHT[1] > 0;
    const big = Lp >= 10;
    if (big && off) { const p0 = W(-off, 0), p1 = W(0, 0); ctx.strokeStyle = INK; ctx.lineWidth = Math.max(0.8, Lp * 0.035); ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke(); }
    const outline = new Path2D(); let q = W(0, 0); outline.moveTo(q[0], q[1]);
    for (const [u, v] of top) { q = W(u, v); outline.lineTo(q[0], q[1]); }
    for (let i = bot.length - 1; i >= 0; i--) { q = W(bot[i][0], bot[i][1]); outline.lineTo(q[0], q[1]); }
    outline.closePath();
    // Feuille minuscule à l'écran : un trait d'encre la noierait (buissons à petites feuilles qui
    // virent au noir) ; son bord est sa propre couleur, assombrie.
    ctx.strokeStyle = Lp < 4 ? rgb(mix(base, [0, 0, 0], 0.4), 0.8) : INK_A; ctx.lineWidth = big ? Math.max(1, Lp * 0.05) : 0.9; ctx.stroke(outline);
    const half = (pts, col) => { const hp = new Path2D(); let p = W(0, 0); hp.moveTo(p[0], p[1]); for (const [u, v] of pts) { p = W(u, v); hp.lineTo(p[0], p[1]); } hp.closePath(); ctx.fillStyle = rgb(col); ctx.fill(hp); };
    half(top, litTop ? mix(base, cL, 0.3) : mix(base, cD, 0.2));
    half(bot, litTop ? mix(base, cD, 0.2) : mix(base, cL, 0.3));
    // Grande feuille vernie : un reflet le long de la nervure, côté lumière.
    if (big && (l.shape ?? sp.leaf) === "glossy") { const g0 = W(0.15, litTop ? -0.08 : 0.08), g1 = W(0.7, litTop ? -0.05 : 0.05); ctx.strokeStyle = "rgba(255,255,255,0.22)"; ctx.lineWidth = Math.max(0.6, Lp * 0.05); ctx.beginPath(); ctx.moveTo(g0[0], g0[1]); ctx.lineTo(g1[0], g1[1]); ctx.stroke(); }
    // Grandes feuilles tropicales, vues de près : bande claire le long de la nervure, nervures
    // secondaires, bords secs (bananier), trous (monstera).
    const kindL = l.shape ?? sp.leaf;
    if (Lp >= 14 && (kindL === "paddle" || kindL === "lance" || kindL === "monstera" || kindL === "glossy" || kindL === "heart")) {
      const lr = mulberry32((l.seed * 4294967296) >>> 0);
      const widthAt = (t, side) => { const arr = side < 0 ? top : bot, i = Math.min(arr.length - 1, Math.max(0, Math.round(t * (arr.length - 1)))); return Math.abs(arr[i][1]); };
      ctx.save(); ctx.clip(outline);
      // Marbrures : taches plus claires et plus sombres, comme sur une vraie feuille.
      for (let k = 0; k < 7; k++) {
        const [mx, my] = W(0.1 + lr() * 0.8, (lr() - 0.5) * l.W * 1.6), mr = Lp * (0.06 + lr() * 0.12);
        const g = ctx.createRadialGradient(mx, my, 0, mx, my, mr), light = lr() < 0.5;
        g.addColorStop(0, light ? "rgba(200,230,150,0.08)" : "rgba(10,25,5,0.14)"); g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g; ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
      }
      // Bande claire et vernie le long de la nervure.
      const g0 = W(0.02, 0), g1 = W(0.95, 0);
      ctx.strokeStyle = rgb(mix(base, cL, 0.7), 0.22); ctx.lineWidth = Lp * l.W * l.f * 0.55; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(g0[0], g0[1]); ctx.lineTo(g1[0], g1[1]); ctx.stroke();
      // Nervures : fines et serrées, presque droites (bananier, héliconia) ; peu nombreuses et
      // courbes (monstera, feuilles vernies).
      const parallel = kindL === "paddle" || kindL === "lance";
      if (mon) {
        // Monstera : une nervure claire au milieu de chaque lanière, et les trous le long de la
        // nervure centrale, entre les fentes.
        ctx.strokeStyle = rgb(mix(base, cL, 0.6), 0.5); ctx.lineWidth = Math.max(0.5, Lp * 0.008);
        ctx.beginPath();
        for (const [u0, u1, v1] of mon.veins) { const p0 = W(u0, 0), p1 = W(u1, v1), pm = W((u0 + u1) / 2 + 0.02, v1 * 0.45); ctx.moveTo(p0[0], p0[1]); ctx.quadraticCurveTo(pm[0], pm[1], p1[0], p1[1]); }
        ctx.stroke();
        for (const [hu, hv, hl, hw, ha] of mon.holes) {
          const [hx, hy] = W(hu, hv);
          ctx.fillStyle = "rgba(14,12,8,0.95)"; ctx.beginPath(); ctx.ellipse(hx, hy, hl * Lp, hw * Lp, l.ang + ha, 0, Math.PI * 2); ctx.fill();
        }
      }
      const step = parallel ? (kindL === "paddle" ? 0.022 : 0.04) : kindL === "monstera" ? 0.11 : 0.13;
      ctx.strokeStyle = rgb(mix(base, cL, 0.55), parallel ? 0.28 : 0.4);
      ctx.lineWidth = Math.max(0.4, Lp * (parallel ? 0.004 : 0.008));
      ctx.beginPath();
      for (let t = 0.06; !mon && t < 0.95; t += step) {
        for (const side of [-1, 1]) {
          const tt = parallel ? t : t + step * 0.4, w = widthAt(Math.min(1, tt + (parallel ? 0.05 : 0.12)), side);
          const p0 = W(tt, 0), p2 = W(Math.min(1, tt + (parallel ? 0.05 : 0.12)), side * w * 0.96);
          if (parallel) { ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p2[0], p2[1]); }
          else { const p1 = W(tt + 0.02, side * w * 0.55); ctx.moveTo(p0[0], p0[1]); ctx.quadraticCurveTo(p1[0], p1[1], p2[0], p2[1]); }
        }
      }
      ctx.stroke();
      // Bord séché du bananier (vieilles feuilles surtout).
      if (kindL === "paddle" && (l.pal || lr() < 0.6)) {
        ctx.strokeStyle = l.pal ? "rgba(96,64,26,0.75)" : "rgba(140,110,50,0.55)"; ctx.lineWidth = Math.max(0.8, Lp * (l.pal ? 0.03 : 0.014)); ctx.stroke(outline);
      }
      // Monstera : rangées de trous ovales près de la nervure.
      if (kindL === "monstera" && !mon) {
        const ang = Math.atan2(sa * l.f, ca);
        for (let k = 0; k < 8; k++) {
          const t = 0.2 + k * 0.08 + (lr() - 0.5) * 0.03, side = k % 2 ? 1 : -1, w = widthAt(t, side), [hx, hy] = W(t, side * w * (0.28 + lr() * 0.12));
          ctx.fillStyle = "rgba(16,12,8,0.92)"; ctx.beginPath(); ctx.ellipse(hx, hy, Lp * (0.03 + lr() * 0.02), Lp * 0.016, l.ang, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    }
    if (big) { const m0 = W(0.02, 0), m1 = W(0.88, 0); ctx.strokeStyle = rgb(mix(base, cL, 0.6), 0.6); ctx.lineWidth = Math.max(0.5, Lp * 0.025); ctx.beginPath(); ctx.moveTo(m0[0], m0[1]); ctx.lineTo(m1[0], m1[1]); ctx.stroke(); }
  }
  flushWood();
  if (stump && tree.stumpR) paintStumpTop(ctx, cx + OX, cy + OY, tree.stumpR * S, sp, seed);
  applyGrain(ctx, S, seed);
  }

  const out = { shadow, half: L.half, shadowW: L.shadow.w, shadowH: L.shadow.h };
  if (!wind) { draw(items, true); return { ...out, color }; }

  /* Morceaux rigides : chacun dans son image, juste à sa taille. */
  const groups = new Map();
  for (const it of items) {
    const id = sp.single ? 0 : (it.g ?? it.l).piece ?? 0;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(it);
  }
  if (tree.stumpR && !groups.has(0)) groups.set(0, []);
  const info = new Map((tree.pieces ?? []).map((q) => [q.id, q]));
  const pieces = [];
  for (const [id, list] of groups) {
    // Cadre : tout ce que dessine le morceau, encre et feuilles comprises.
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, zs = 0, n = 0, fx = 0, fy = 0, nf = 0;
    const grow = (x, y, r) => { x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); };
    for (const it of list) {
      if (it.g) {
        const r = Math.max(trunkW * Math.max(it.g.w, it.g.w2) / 2, 0.5) + 3;
        grow(cx + it.g.a[0] * S, cy + it.g.a[1] * S, r); grow(cx + it.g.b[0] * S, cy + it.g.b[1] * S, r);
      } else {
        const r = it.l.L * S * 1.45 + 3, x = cx + it.l.p[0] * S, y = cy + it.l.p[1] * S;
        grow(x, y, r);
        fx += x; fy += y; nf++;
      }
      zs += it.z; n++;
    }
    if (id === 0 && tree.stumpR) grow(cx, cy, tree.stumpR * S * 1.15 + 3);
    if (!Number.isFinite(x0)) continue;
    x0 = Math.floor(x0); y0 = Math.floor(y0);
    const w = Math.max(1, Math.ceil(x1) - x0), h = Math.max(1, Math.ceil(y1) - y0);
    const canvas = makeCanvas(w, h);
    ctx = canvas.getContext("2d");
    OX = -x0; OY = -y0;
    draw(list, id === 0);
    OX = 0; OY = 0;
    const at = info.get(id)?.at;
    const ax = at ? cx + at[0] * S : cx, ay = at ? cy + at[1] * S : cy;
    const mx = nf ? fx / nf : (x0 + x1) / 2, my = nf ? fy / nf : (y0 + y1) / 2;
    pieces.push({ canvas, x0, y0, w, h, ax, ay, lx: mx - ax, ly: my - ay, h3: n ? zs / n : 0, z: id === 0 ? -Infinity : (n ? zs / n : 0), id });
  }
  // Le morceau 0 (tronc, charpentières) en dessous, puis les branches de la plus basse à la plus haute.
  pieces.sort((a, b) => a.z - b.z);
  // Hauteurs de la couronne (cases) : bas (un cinquième des feuilles plus bas) et haut, pour
  // projeter l'ombre selon le soleil.
  const zs = (leaves ?? []).map((l) => l.p[2]).sort((a, b) => a - b);
  const zhi = zs.length ? zs[zs.length - 1] : tree.zmax, zlo = zs.length ? zs[Math.floor(zs.length * 0.2)] : tree.zmax * 0.5;
  return { ...out, pieces, rigid: !!sp.rigid, conifer: !!tree.pine, zlo, zhi };
}

/** Dessus d'une souche : écorce, bois coupé, cernes, fentes et mousse. */
function paintStumpTop(ctx, x, y, r, sp, seed) {
  const rand = mulberry32((seed * 31 + 7) >>> 0);
  const [b0, b1] = sp.bark.map(hex), [w0, w1] = sp.wood.map(hex);
  // Contour un peu irrégulier.
  const ring = (k) => { const p = new Path2D(); for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI * 2, rr = r * k * (1 + 0.05 * Math.sin(a * 3 + seed) + 0.03 * Math.sin(a * 7)); i ? p.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : p.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } p.closePath(); return p; };
  if (sp.broken) {
    // Chicot : tronc cassé par le vent, pas coupé. Vu d'en haut : la cassure, bois gris délavé
    // hérissé d'échardes, plus haute d'un côté (là où le tronc s'est arraché) avec de longues
    // lames qui dépassent ; cœur pourri, creux et sombre ; écorce qui part par plaques.
    const side = rand() * Math.PI * 2;
    const brk = new Path2D(), n = 26;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, toward = Math.cos(a - side);
      let q = r * (0.78 + rand() * 0.14);
      if (rand() < 0.3) q *= 0.75 + rand() * 0.15; // éclat arraché
      const px = x + Math.cos(a) * q, py = y + Math.sin(a) * q;
      i ? brk.lineTo(px, py) : brk.moveTo(px, py);
      void toward;
    }
    brk.closePath();
    // Écorce : anneau irrégulier, avec des plaques décollées (bois gris visible).
    ctx.fillStyle = INK; ctx.fill(ring(1.08));
    ctx.fillStyle = rgb(b0); ctx.fill(ring(1));
    for (let i = 0; i < 5; i++) {
      const a = rand() * Math.PI * 2, da = 0.25 + rand() * 0.4;
      ctx.fillStyle = rgb(mix(w0, [60, 56, 48], 0.3));
      ctx.beginPath(); ctx.arc(x, y, r * 0.99, a, a + da); ctx.arc(x, y, r * 0.8, a + da, a, true); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = rgb(mix(b1, b0, 0.5), 0.6); ctx.beginPath(); ctx.arc(x - r * 0.05, y - r * 0.06, r * 0.97, Math.PI * 0.9, Math.PI * 1.6); ctx.arc(x, y, r * 0.84, Math.PI * 1.6, Math.PI * 0.9, true); ctx.fill();
    // Cassure : bois clair, fibres en long dans le sens du tronc tombé.
    ctx.save(); ctx.lineWidth = Math.max(1, r * 0.05); ctx.strokeStyle = INK; ctx.stroke(brk); ctx.restore();
    const g = ctx.createLinearGradient(x - Math.cos(side) * r, y - Math.sin(side) * r, x + Math.cos(side) * r, y + Math.sin(side) * r);
    g.addColorStop(0, rgb(mix(w0, [40, 36, 30], 0.25))); g.addColorStop(1, rgb(w1));
    ctx.fillStyle = g; ctx.fill(brk);
    ctx.save(); ctx.clip(brk);
    ctx.strokeStyle = rgb(mix(w0, [30, 26, 20], 0.55), 0.55); ctx.lineWidth = Math.max(0.5, r * 0.025);
    const ca = Math.cos(side), sa = Math.sin(side);
    for (let i = 0; i < 16; i++) {
      const o = (rand() - 0.5) * 2 * r, l0 = -r * (0.3 + rand() * 0.7), l1 = r * (0.2 + rand() * 0.8);
      ctx.beginPath(); ctx.moveTo(x + ca * l0 - sa * o, y + sa * l0 + ca * o); ctx.lineTo(x + ca * l1 - sa * (o + (rand() - 0.5) * r * 0.1), y + sa * l1 + ca * (o + (rand() - 0.5) * r * 0.1)); ctx.stroke();
    }
    // Ombre des échardes hautes sur la cassure.
    ctx.fillStyle = "rgba(10,8,6,0.22)";
    ctx.beginPath(); ctx.ellipse(x - ca * r * 0.35, y - sa * r * 0.35, r * 0.6, r * 0.9, side, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // Crête : le bois resté debout du côté de l'arrachement, plus haut, plus clair, au bord
    // intérieur déchiqueté ; il porte son ombre sur la cassure plus basse.
    const crest = new Path2D(), a0 = side - 1.1 - rand() * 0.4, a1 = side + 1.1 + rand() * 0.4, m = 14;
    for (let i = 0; i <= m; i++) { const a = a0 + (a1 - a0) * (i / m); crest.lineTo(x + Math.cos(a) * r * 0.88, y + Math.sin(a) * r * 0.88); }
    for (let i = m; i >= 0; i--) { const a = a0 + (a1 - a0) * (i / m), q = r * (0.35 + rand() * 0.3) * (0.6 + 0.4 * Math.abs(i / m - 0.5) * 2); crest.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    crest.closePath();
    ctx.save(); ctx.clip(brk);
    ctx.fillStyle = "rgba(12,10,8,0.3)"; ctx.save(); ctx.translate(-Math.cos(side) * r * 0.12, -Math.sin(side) * r * 0.12); ctx.fill(crest); ctx.restore();
    ctx.lineWidth = Math.max(0.8, r * 0.03); ctx.strokeStyle = INK_A; ctx.stroke(crest);
    ctx.fillStyle = rgb(mix(w1, [255, 250, 236], 0.12)); ctx.fill(crest);
    ctx.strokeStyle = rgb(mix(w0, [30, 26, 20], 0.5), 0.45); ctx.lineWidth = Math.max(0.5, r * 0.02);
    ctx.save(); ctx.clip(crest);
    for (let i = 0; i < 12; i++) { const a = a0 + (a1 - a0) * rand(); ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * 0.3, y + Math.sin(a) * r * 0.3); ctx.lineTo(x + Math.cos(a + 0.05) * r * 0.9, y + Math.sin(a + 0.05) * r * 0.9); ctx.stroke(); }
    ctx.restore();
    ctx.restore();
    // Cœur pourri (pas toujours) : petit creux sombre dans la partie basse.
    if (rand() < 0.5) {
      const hx = x - Math.cos(side) * r * 0.3, hy = y - Math.sin(side) * r * 0.3, hole = new Path2D();
      for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI * 2, q = r * (0.1 + rand() * 0.07); const px = hx + Math.cos(a) * q, py = hy + Math.sin(a) * q; i ? hole.lineTo(px, py) : hole.moveTo(px, py); }
      hole.closePath();
      ctx.fillStyle = rgb([58, 40, 26]); ctx.fill(hole);
      ctx.save(); ctx.translate(r * 0.025, r * 0.025); ctx.fillStyle = rgb([24, 16, 10]); ctx.fill(hole); ctx.restore();
    }
    // Lichens gris-vert sur l'écorce.
    for (let i = 0; i < 14; i++) { const a = rand() * Math.PI * 2, d = r * (0.9 + rand() * 0.12); ctx.fillStyle = rgb(hex(["#7a8a5a", "#9aa478", "#5e6e44"][Math.floor(rand() * 3)]), 0.7); ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.03 + rand() * 0.04), 0, Math.PI * 2); ctx.fill(); }
    // Échardes : lames de bois gris dressées le long du bord, plus nombreuses et plus longues
    // du côté de l'arrachement ; vues d'en haut, de courts éclats pointus.
    for (let i = 0; i < 8 + Math.floor(rand() * 6); i++) {
      const a = side + (rand() - 0.5) * 2.2, near = Math.cos(a - side), b0r = r * (0.6 + rand() * 0.28);
      const len = r * (0.12 + rand() * 0.22) * (0.6 + 0.6 * Math.max(0, near)), w = r * (0.025 + rand() * 0.035);
      const dir = a + (rand() - 0.5) * 1.2 + (rand() < 0.35 ? Math.PI : 0);
      const bx = x + Math.cos(a) * b0r, by = y + Math.sin(a) * b0r, tx = bx + Math.cos(dir) * len, ty = by + Math.sin(dir) * len;
      const nx = -Math.sin(dir) * w, ny = Math.cos(dir) * w;
      const sp2 = new Path2D(); sp2.moveTo(bx + nx, by + ny); sp2.lineTo(tx, ty); sp2.lineTo(bx - nx, by - ny); sp2.closePath();
      ctx.save(); ctx.lineWidth = Math.max(0.6, r * 0.02); ctx.strokeStyle = INK_A; ctx.stroke(sp2); ctx.restore();
      ctx.fillStyle = rgb(mix(mix(w0, w1, rand()), [40, 36, 30], rand() * 0.25)); ctx.fill(sp2);
    }
    return;
  }
  ctx.fillStyle = INK; ctx.fill(ring(1.08));
  ctx.fillStyle = rgb(b0); ctx.fill(ring(1));
  ctx.fillStyle = rgb(b1, 0.5); ctx.save(); ctx.translate(-r * 0.05, -r * 0.06); ctx.fill(ring(0.97)); ctx.restore();
  ctx.fillStyle = rgb(w0); ctx.fill(ring(0.84));
  ctx.fillStyle = rgb(w1, 0.6); ctx.fill(ring(0.6));
  ctx.strokeStyle = rgb(mix(w0, [60, 35, 15], 0.45), 0.55); ctx.lineWidth = Math.max(0.6, r * 0.018);
  for (let k = 0.12; k < 0.84; k += 0.07 + rand() * 0.04) ctx.stroke(ring(k));
  // Fentes de séchage depuis le cœur.
  ctx.strokeStyle = rgb(mix(w0, [40, 20, 8], 0.6), 0.7); ctx.lineWidth = Math.max(0.7, r * 0.025);
  for (let i = 0; i < 3; i++) {
    const a = rand() * Math.PI * 2, l = r * (0.4 + rand() * 0.4);
    ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * 0.08, y + Math.sin(a) * r * 0.08); ctx.lineTo(x + Math.cos(a + 0.1) * l, y + Math.sin(a + 0.1) * l); ctx.stroke();
  }
  // Mousse sur le bord.
  const moss = sp.leaves;
  for (let i = 0; i < 40; i++) {
    const a = rand() * Math.PI * 2, d = r * (0.85 + rand() * 0.25);
    ctx.fillStyle = rgb(hex(rand() < 0.5 ? moss.mid : moss.light), 0.85);
    ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.04 + rand() * 0.05), 0, Math.PI * 2); ctx.fill();
  }
}

/** Aperçu de l'éditeur : ombre puis arbre, dans une seule image. */
export function previewImage(sprite) {
  const c = makeCanvas(sprite.shadowW, sprite.shadowH), x = c.getContext("2d");
  x.globalAlpha = SHADOW_DEFAULT;
  x.drawImage(sprite.shadow, 0, 0);
  x.globalAlpha = 1;
  x.drawImage(sprite.color, 0, 0);
  return c;
}
