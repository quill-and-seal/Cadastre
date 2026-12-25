/**
 * Scène pilote de la charte visuelle : un port en anse, intact ou attaqué.
 * Demande playwright (PLAYWRIGHT_FROM : dossier où il est installé, s'il est global).
 *   node tools/pilot-harbor.mjs <dossier de sortie> [pixels par case] [intact|attaque]
 * Le rendu passe par renderSVG, comme l'éditeur et l'export.
 */
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { createMap, addProp, normalizeMap } from "../scripts/model.js";
import { renderSVG } from "../scripts/render.js";

const W = 36, H = 28, C = [17, 29], R = 15.5, rad = Math.PI / 180;
const Q = (t, r) => [C[0] + r * Math.sin(t * rad), C[1] - r * Math.cos(t * rad)];

export function harbor(war) {
  const map = createMap({ name: war ? "Port attaqué" : "Port", width: W, height: H, gridSize: 100, background: "#4a392b" });
  const guide = Array.from({ length: 181 }, (_, k) => Q(-90 + k, R));
  const put = (type, [x, y], a = 0, { k = 1, s = 1, hurt = false } = {}) => { const id = addProp(map, type, x, y, a, k, s); const p = map.props.find((q) => q.id === (id?.id ?? id)) ?? map.props.at(-1); if (war && hurt) p.hurt = 1; };
  const hits = war ? [{ x: Q(-27, 18)[0], y: Q(-27, 18)[1], r: 1.15 }, { x: Q(13.5, 19.6)[0], y: Q(13.5, 19.6)[1], r: 1.0 }, { x: Q(33, 17)[0], y: Q(33, 17)[1], r: 1.35 }, { x: Q(-51, 18.6)[0], y: Q(-51, 18.6)[1], r: 0.8 }] : [];
  const pier = { a: 90 - 14 + 0, t: -14 }, start = Q(-14, R + 0.1), dir = [Math.sin(14 * rad), Math.cos(14 * rad)], on = (u, v = 0) => [start[0] + dir[0] * u - dir[1] * v, start[1] + dir[1] * u + dir[0] * v];
  const deg = Math.atan2(dir[1], dir[0]) / rad;
  const deckHits = war ? [{ x: on(5.1, 0.7)[0], y: on(5.1, 0.7)[1], r: 1.0 }, { x: on(8.6, -1)[0], y: on(8.6, -1)[1], r: 0.85 }] : [];
  const jetty = Q(54, R + 0.2), jd = [-Math.sin(54 * rad), Math.cos(54 * rad)], jet = (u, v = 0) => [jetty[0] + jd[0] * u - jd[1] * v, jetty[1] + jd[1] * u + jd[0] * v];
  const small = Q(-39, R + 0.1), sd = [Math.sin(39 * rad), Math.cos(39 * rad)];

  const F = map.finish = {
    sea: {
      guide, area: [...Array.from({ length: 121 }, (_, k) => Q(-90 + k * 1.5, R - 0.2)), [33, 29], [1, 29]], wall: 1.1,
      wrecks: war ? [{ x: 8.9, y: 22, r: 0.75 }, { x: 19.9, y: 22.5, r: 0.4 }] : [],
      stains: war ? [{ k: "blood", x: 12.9, y: 18.5, r: 1.7 }, { k: "blood", x: 11.2, y: 21.6, r: 1.9 }, { k: "blood", x: 14, y: 22.8, r: 1.3 }, { k: "blood", x: 21.6, y: 18, r: 1.5, sy: 1.2 }, { k: "oil", x: 21.6, y: 21.2, r: 1.0 }, { k: "oil", x: 22.6, y: 17.2, r: 0.55 }, { k: "oil", x: 8.8, y: 18.7, r: 0.7 }] : []
    },
    paving: [
      { guide, from: 0.6, to: 6.4, hits, seed: 4 },
      { guide, from: 6.4, to: 7.0, course: 0.6, len: [0.9, 1.5], tones: ["#93826b", "#877760", "#9d8c74"], hits, seed: 5 },
      { guide, from: 7.0, to: 19, course: 0.5, len: [0.5, 0.8], tones: ["#9d8a6e", "#8f7d63", "#a8957a", "#857358"], hits, seed: 6 },
      { guide: [jet(-0.6, 1.25), jet(5.2, 1.25)], from: 0, to: 2.5, course: 0.42, seed: 7 }
    ],
    coping: [{ guide, width: 0.62, drop: 0.5, hits, seed: 3 }, { guide: [jet(5.1, -1.35), jet(0.1, -1.35)], width: 0.4, drop: 0.34, seed: 8 }, { guide: [jet(0.1, 1.35), jet(5.1, 1.35)], width: 0.4, drop: 0.34, seed: 9 }],
    decks: [
      { x: start[0], y: start[1], a: deg, length: 13, width: 2.5, hits: deckHits, seed: 11 },
      { x: small[0], y: small[1], a: Math.atan2(sd[1], sd[0]) / rad, length: 4.4, width: 1.5, hits: war ? [{ x: small[0] + sd[0] * 3.3, y: small[1] + sd[1] * 3.3, r: 0.8 }] : [], seed: 12 }
    ],
    towers: [{ x: jet(5.6)[0], y: jet(5.6)[1], r: 1.9, hurt: war, seed: 5 }],
    roofs: [], marks: [], over: [], soot: [], fires: [], smoke: [], lights: [],
    grade: war ? { color: "#bfb5bd", edge: "#7f788f" } : { color: "#f3e6d6", edge: "#b3a7a8" }
  };

  // Maisons en couronne autour de l'anse.
  const house = (t, r, o) => { const [x, y] = Q(t, r); F.roofs.push({ x, y, a: t, ...o, holes: war ? (o.holes ?? []) : [] }); return (u, v) => [x + u * Math.cos(t * rad) - v * Math.sin(t * rad), y + u * Math.sin(t * rad) + v * Math.cos(t * rad)]; };
  const h1 = house(-46, 26.2, { w: 8.4, d: 7, style: "shingle", chimneys: [{ x: -2.4, y: 0.9 }], dormers: [{ x: 2.4 }], seed: 21, holes: [{ x: 0.4, y: 1.5, r: 1.0 }] });
  const h2 = house(-24, 26.4, { w: 8.2, d: 7.4, style: "tile", hip: 2.6, chimneys: [{ x: 1.9, y: -0.9 }], seed: 22, holes: [{ x: 0.7, y: 1.9, r: 1.35, hot: true }] });
  const h3 = house(-3, 26.0, { w: 7, d: 6.6, style: "slate", dormers: [{ x: -1.8 }, { x: 1.8 }], chimneys: [{ x: 0, y: -0.7 }], seed: 23, holes: [{ x: 2.2, y: 0.4, r: 0.75 }] });
  const h4 = house(22, 26.6, { w: 9, d: 7.6, style: "tile", chimneys: [{ x: 3.1, y: 1.1 }], dormers: [{ x: 1.2 }], seed: 24, holes: [{ x: -2.4, y: 1.7, r: 1.45, hot: true }] });
  const h5 = house(45, 26.2, { w: 8.6, d: 7, style: "slate", hip: 2.4, chimneys: [{ x: -1.6, y: 0.6 }], seed: 25, holes: [{ x: 1.2, y: 1.6, r: 0.9 }] });

  // Le long des façades.
  for (const [t, s] of [[-24, 1], [-3, 2], [22, 3]]) put("hstep", Q(t, 21.9), t + 180, { s });
  const stalls = [[-33, 20.3, 0, -6], [-15.2, 20.4, 1, 5], [28.8, 20.7, 3, -5], [-8.2, 20.9, 5, -3], [5.5, 20.8, 2, 7]];
  for (const [t, r, s, da] of stalls) put("hstall", Q(t, r + 0.5), t + 180 + (war ? da : 0), { s, hurt: true });
  // Sur le quai.
  put("hcrane", Q(3.4, 17.6), 183.4, { s: 5, hurt: true });
  put("hcrates", Q(-43, 20.4), -40, { s: 7, hurt: true }); put("hbarrels", Q(-20.6, 21.2), 10, { s: 8, hurt: true }); put("hcrates", Q(14.6, 21.6), 20, { s: 9 }); put("hbarrels", Q(35.5, 21.4), 40, { s: 10 }); put("hcrates", Q(41.5, 20.6), 35, { s: 13, hurt: true });
  put("hsacks", Q(11.4, 18), 30, { s: 11, hurt: true }); put("hnet", Q(-33.5, 17), -30, { s: 12, hurt: true }); put("hnet", Q(46, 17.6), 50, { s: 15 });
  put("hcart", Q(21.5, 18.4), war ? 58 : 24, { s: 14, hurt: true });
  put("hbasket", Q(-38, 19), 0, { s: 4, hurt: true }); put("hbasket", Q(-12, 18.9), 40, { s: 5, hurt: true }); put("hbasket", Q(44, 19.4), 0, { s: 7 });
  put("hanchor", Q(51, 19.6), 80, { s: 1 }); put("hrope", Q(-23.6, 16.9), 0, { s: 2 }); put("hrope", Q(27, 16.8), 0, { s: 6 }); put("hrope", on(9.8, 0.6), 0, { s: 9 });
  put("hplanter", Q(-55, 21.4), 35, { s: 1 }); put("hplanter", Q(11.6, 23.6), 10, { s: 2, hurt: true }); put("hplanter", Q(56, 21), 146, { s: 3 });
  for (const t of [-48, -30, -21, -6, 9, 20.5, 45.5, 55]) put("hbollard", Q(t, 16.45), t * 3, { s: 3 });
  const lamps = [[-42, 1], [-17.5, 0], [-1.8, 0], [16.6, 1], [37.2, 0], [52, 0]];
  for (const [t, h] of lamps) { put("hlamp", Q(t, 17.0), t, { s: Math.abs(Math.round(t)), hurt: !!h }); if (!(war && h)) F.lights.push({ x: Q(t, 17)[0], y: Q(t, 17)[1], r: 2.1, k: "lamp", o: war ? 0.8 : 0.35 }); }
  // Bateaux.
  const ship = on(8.7, -3.75); put("hcog", ship, deg - 90 + 180, { s: 3, hurt: true });
  put("hrowboat", [small[0] + sd[0] * 2.2 - 1.7, small[1] + sd[1] * 2.2 + 1.25], -39 + 180 + 4, { s: 4 }); put("hrowboat", on(6.2, 2.45), deg - 90 + (war ? 13 : 2), { s: 6, hurt: true }); put("hrowboat", Q(78, 13.3), -14, { s: 9, k: 0.95 });
  if (war) {
    put("hmast", on(8.4, -0.4), deg - 58, { s: 5 });
    for (const [p, s] of [[Q(-27, 19.5), 1], [Q(31, 18.9), 2], [h2(2.2, 4.4), 3], [h4(-3.4, 4.6), 4], [[21.4, 19.7], 6], [[9.3, 21.7], 7]]) put("hdebris", p, s * 50, { s });
    put("hsword", Q(-22, 18.9), 70); put("hsword", Q(15.8, 18.1), -35); put("hspear", Q(-5, 18.8), 62, { s: 2, hurt: true }); put("hspear", Q(37, 19), -20, { s: 3 }); put("hshield", Q(-20.4, 18), 20, { s: 0, hurt: true }); put("hshield", Q(17.6, 20.1), 80, { s: 5, hurt: true }); put("hhelmet", Q(-7.8, 18.1), 0, { s: 2 }); put("hhelmet", Q(28, 18.2), 50, { s: 4 }); put("hsword", on(3, 0.3), 25); put("hshield", on(2.2, -0.7), 0, { s: 2 });
    F.marks.push(...hits.map((h, k) => ({ k: "impact", ...h, seed: 31 + k })),
      { k: "drag", pts: [Q(-21.5, 18.3), Q(-16, 18.6), Q(-11.5, 19.7), Q(-8, 21)], w: 0.62, seed: 1 }, { k: "drag", pts: [Q(16.4, 18.6), Q(12, 21.3), Q(10.6, 23.4), Q(11, 27)], w: 0.6, seed: 2 }, { k: "drag", pts: [on(0.2, 0.2), on(2, 0), on(4, 0.3)], w: 0.45, seed: 3 }, { k: "drag", pts: [Q(29, 19), Q(24, 20.4), Q(20, 20.4)], w: 0.4, seed: 4 },
      { k: "pool", x: Q(-22, 18.3)[0], y: Q(-22, 18.3)[1], r: 0.62, seed: 5 }, { k: "pool", x: Q(16.6, 18.6)[0], y: Q(16.6, 18.6)[1], r: 0.7, seed: 6 }, { k: "pool", x: Q(-6.5, 18.4)[0], y: Q(-6.5, 18.4)[1], r: 0.48, seed: 7, dir: 0.3 }, { k: "pool", x: Q(29.4, 19)[0], y: Q(29.4, 19)[1], r: 0.45, seed: 8 }, { k: "pool", x: on(0.4, 0.2)[0], y: on(0.4, 0.2)[1], r: 0.42, seed: 9 }, { k: "pool", x: Q(-40, 17.9)[0], y: Q(-40, 17.9)[1], r: 0.36, seed: 10, dir: 2 }, { k: "pool", x: Q(48, 18.6)[0], y: Q(48, 18.6)[1], r: 0.4, seed: 11 });
    const sp = (u, v) => { const a = (deg + 90) * rad, x = v, y = u; return [ship[0] + x * Math.cos(a) - y * Math.sin(a), ship[1] + x * Math.sin(a) + y * Math.cos(a)]; };
    F.over.push({ k: "pool", x: sp(2.6, 0.6)[0], y: sp(2.6, 0.6)[1], r: 0.42, seed: 21 }, { k: "pool", x: sp(-3.3, -0.2)[0], y: sp(-3.3, -0.2)[1], r: 0.36, seed: 22 });
    // Feux : foyers des toits, étal, pont du navire. Chacun apporte suie, fumée et lumière.
    const burn = ([x, y], r, { len = 6, glow = 4.2, a = -0.75, seed = 1, n = 1, ash = 1.7 } = {}) => { for (let k = 0; k < n; k++) { const e = n > 1 ? r * (0.95 + (k % 2) * 0.25) : 0, b = (k * 6.28) / n + seed; F.fires.push({ x: x + Math.cos(b) * e, y: y + Math.sin(b) * e, r: r * (n > 1 ? 0.4 + (k % 3) * 0.2 : 1), a: a - 0.3, seed: seed * 7 + k }); } F.soot.push({ x: x + 0.3 * r, y: y - 0.5 * r, r: r * ash * 1.5, top: true }); F.lights.push({ x, y, r: glow, o: 1 }); F.smoke.push({ x: x + r * 0.5, y: y - r * 0.9, r: r * 0.95, len, a, seed }); };
    burn(h2(0.7, 1.95), 1.1, { n: 5, len: 6.5, glow: 5.5, seed: 1 }); burn(h4(-2.4, 1.75), 1.2, { n: 5, len: 7, glow: 6, seed: 2 }); burn(h5(1.2, 1.7), 0.55, { n: 2, len: 4, glow: 3.4, seed: 3 }); burn(h1(0.4, 1.6), 0.5, { n: 2, len: 4.5, glow: 3.2, seed: 4 });
    burn(sp(-1.3, -0.75), 0.75, { n: 4, len: 5.5, glow: 4.4, a: -0.55, seed: 5 }); burn(Q(-9.8, 21.9), 0.45, { n: 2, len: 3, glow: 3, seed: 6 }); burn(Q(29.6, 21.6), 0.42, { n: 2, len: 2.6, glow: 2.8, seed: 7 }); burn(jet(5.6, 0.3), 0.4, { n: 1, len: 3.4, glow: 3.4, seed: 8, ash: 1.1 });
    F.soot.push(...hits.map((h) => ({ x: h.x, y: h.y, r: h.r * 1.25 })), ...deckHits.map((h) => ({ x: h.x, y: h.y, r: h.r * 1.5 })), { x: h2(-2, 4.2)[0], y: h2(-2, 4.2)[1], r: 1.5 }, { x: h4(-1, 4.4)[0], y: h4(-1, 4.4)[1], r: 1.7 });
  } else {
    F.smoke.push({ x: h1(-2.4, 0.9)[0], y: h1(-2.4, 0.9)[1], r: 0.3, len: 2.6, seed: 1 }, { x: h4(3.1, 1.1)[0], y: h4(3.1, 1.1)[1], r: 0.3, len: 2.8, seed: 2 });
  }
  return normalizeMap(map);
}

if (process.argv[1]?.endsWith("pilot-harbor.mjs")) {
  const [out = ".", ppc = "100", only] = process.argv.slice(2);
  const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url)("playwright");
  const browser = await chromium.launch();
  for (const state of only ? [only] : ["intact", "attaque"]) {
    const s = +ppc, svg = renderSVG(harbor(state === "attaque"), { scale: s });
    writeFileSync(join(out, `port-${state}.svg`), svg);
    const page = await browser.newPage({ viewport: { width: W * s, height: H * s } });
    page.setDefaultTimeout(300000);
    await page.setContent(`<body style="margin:0;background:#000">${svg.replace("<svg ", '<svg style="display:block" ')}</body>`);
    await page.screenshot({ path: join(out, `port-${state}.png`) });
    await page.close();
    console.log(state, Math.round(svg.length / 1024) + " Ko");
  }
  await browser.close();
}
