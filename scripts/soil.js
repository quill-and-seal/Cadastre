/**
 * Sols au vent : les sols naturels bougent un peu, avec les mêmes rafales que l'herbe.
 *   blé                                : les épis ploient, des vagues claires courent sur le champ
 *   désert, sable, neige               : de petits grains se détachent des crêtes et voyagent
 *   litière, aiguilles, jungle         : le tapis frémit, une feuille glisse de temps en temps
 *   savane, lande, terre, gravier,
 *   éboulis, grès                      : un peu de poussière (et les herbes sèches ploient)
 *   boue                               : des reflets d'humidité s'allument et s'éteignent
 * Le calque redessine le sol par-dessus l'image de fond, sans répétition visible de la tuile ;
 * de loin, les petits détails s'effacent et ne sont plus calculés.
 *
 * Rien ici ne dépend de Foundry : l'éditeur (soil-preview.js) et la scène (soil-layer.js)
 * dessinent avec le même programme.
 */
import * as poly from "./poly.js";
import { TERRAINS, BIOME_SOILS } from "./catalog.js";
import { normalizeWind, standingZone } from "./wind.js";
import { paintGround, GROUND_PPC } from "./ground.js";
import { makeCanvas } from "./tree-paint.js";

/** Effet de chaque sol naturel. kind : 0 blé, 1 grains, 2 feuilles, 3 poussière, 4 reflets. */
export const SOIL_FX = {
  wheat: { kind: 0 },
  desert: { kind: 1 }, sand: { kind: 1 }, snow: { kind: 1, grain: [0.97, 0.98, 1] },
  litter: { kind: 2 }, needles: { kind: 2, thin: 1 }, jungle: { kind: 2 },
  savanna: { kind: 3, sway: 1 }, heath: { kind: 3, sway: 0.6 },
  dirt: { kind: 3 }, gravel: { kind: 3 }, scree: { kind: 3 }, sandstone: { kind: 3 },
  mud: { kind: 4 }
};

/** Couleur des grains qui voyagent (sable et poussière : sombres et discrets). */
const DARK_GRAIN = [0.55, 0.43, 0.28];

/**
 * Sols naturels de la carte et leur zone animée : le sol moins l'eau, les chemins, murs, pièces,
 * objets posés (dans l'image de fond, le calque ne passe pas dessus) et les parois des falaises.
 * Enlever trop ne gêne pas : là, c'est l'image de fond (le même sol, figé) qui se voit.
 */
export function soilFlag(map) {
  const cliffs = [];
  for (const c of map.cliffs ?? []) {
    const pts = c.nodes.map((n) => [n.x, n.y]);
    if (pts.length >= 2) cliffs.push(...poly.strokeRings(c.closed ? [...pts, pts[0]] : pts, c.width * 1.35 + 0.6));
  }
  // Sol du biome : toute la carte sous les sols peints.
  const base = map.biome && BIOME_SOILS[map.biome.id];
  let under = [];
  if (base in SOIL_FX) {
    const painted = Object.values(map.terrains ?? {}).filter((r) => r?.length).reduce((u, r) => poly.union(u, r), []);
    under = poly.difference(poly.rectRings(0, 0, map.width, map.height), painted);
  }
  const soils = [];
  for (const id of Object.keys(SOIL_FX)) {
    let rings = map.terrains?.[id] ?? [];
    if (id === base) rings = poly.union(rings, under);
    if (!rings.length) continue;
    rings = standingZone(map, rings, 0.1);
    if (rings.length && cliffs.length) rings = poly.difference(rings, cliffs);
    // Recul sous le fondu des sols voisins (FEATHER) : leur bord doux reste visible.
    if (rings.length) rings = poly.offsetRings(rings, -0.3);
    if (rings.length) soils.push({ id, rings });
  }
  if (!soils.length) return null;
  return { v: 1, width: map.width, height: map.height, wind: normalizeWind(map.wind), soils };
}

/** Emprise d'une zone (cases), avec la marge du flou de son bord. */
export function ringsBox(rings) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of rings) for (const [x, y] of poly.ringPoints(r)) {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return [x0 - 0.5, y0 - 0.5, x1 + 0.5, y1 + 0.5];
}

/** Côté d'image en puissance de 2 (WebGL 1 : sinon une texture ne se répète pas). */
const pot = (n) => 2 ** Math.ceil(Math.log2(Math.max(1, n)));

/**
 * Masque d'une zone : blanc dedans, bord flou (fondu avec l'image de fond). Une image pour toute
 * la carte, à 8 pixels par case au plus (4096 de côté au plus).
 */
export function soilMask(rings, width, height) {
  const res = Math.max(1, Math.min(8, 4096 / Math.max(width, height)));
  const canvas = makeCanvas(Math.ceil(width * res), Math.ceil(height * res)), ctx = canvas.getContext("2d");
  ctx.filter = `blur(${(0.25 * res).toFixed(2)}px)`;
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  for (const r of rings) {
    poly.ringPoints(r).forEach(([x, y], i) => (i ? ctx.lineTo(x * res, y * res) : ctx.moveTo(x * res, y * res)));
    ctx.closePath();
  }
  ctx.fill("evenodd");
  return canvas;
}

/**
 * Tuile d'un sol, à la même finesse et avec la même graine que l'image de fond, agrandie à une
 * puissance de 2. Grains : le canal alpha dit où est une crête de ride pour ce vent (le sable y
 * est plus clair que juste sous le vent) ; ailleurs il est plein.
 * Les pixels sont rendus bruts (non prémultipliés) : un canevas abîmerait la couleur là où
 * l'alpha est faible.
 * @returns {Promise<{data:Uint8Array, size:number, tile:number}>}  tile : côté de la tuile, en cases
 */
export async function soilTile(id, wind) {
  const t = TERRAINS.find((x) => x.id === id);
  let src, tile;
  if (t?.ground) {
    src = paintGround(t.ground, GROUND_PPC, 1);
    tile = src.width / GROUND_PPC;
  } else {
    // Sols dessinés en SVG (terre, sable) : rendus une fois sur une petite carte.
    const [{ createMap, paintArea }, { renderSVG }] = await Promise.all([import("./model.js"), import("./render.js")]);
    tile = t.w;
    const map = createMap({ name: "", width: tile, height: tile });
    paintArea(map, poly.rectRings(-1, -1, tile + 2, tile + 2), id);
    const url = URL.createObjectURL(new Blob([renderSVG(map, { scale: 128 })], { type: "image/svg+xml" }));
    try {
      src = new Image();
      src.src = url;
      await src.decode();
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const S = pot(Math.max(src.width, src.height)), canvas = makeCanvas(S, S), ctx = canvas.getContext("2d");
  ctx.drawImage(src, 0, 0, S, S);
  const data = new Uint8Array(ctx.getImageData(0, 0, S, S).data.buffer);
  if (SOIL_FX[id].kind === 1) crestAlpha(data, S, ((wind?.dir ?? 0) * Math.PI) / 180, (0.12 / tile) * S);
  return { data, size: S, tile };
}

/**
 * Écrit dans l'alpha d'une tuile (RGBA, S×S, qui se répète) la force de crête : de combien le
 * pixel est plus clair que celui à `step` pixels sous le vent (direction `a`, en radians).
 * Calculé ici une fois plutôt que deux lectures par grain dans le programme.
 */
export function crestAlpha(data, S, a, step) {
  const lum = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) lum[i] = (data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]) / 765;
  const dx = Math.round(Math.cos(a) * step), dy = Math.round(Math.sin(a) * step);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const j = ((y + dy + S) % S) * S + ((x + dx + S) % S);
      data[(y * S + x) * 4 + 3] = Math.round(Math.min(1, Math.max(0, (lum[y * S + x] - lum[j]) / 0.04)) * 255);
    }
  }
}

/** Uniformes propres à un sol. intensity : réglage de la carte (0..1). */
export function soilUniforms(id, tile, wind, width, height) {
  const fx = SOIL_FX[id], a = (wind.dir * Math.PI) / 180;
  return {
    uKind: fx.kind, uTile: tile, uThin: fx.thin ?? 0, uSway: fx.sway ?? 0,
    uGrain: new Float32Array(fx.grain ?? DARK_GRAIN),
    uWind: new Float32Array([Math.cos(a), Math.sin(a)]), uForce: wind.strength, uSpeed: wind.speed,
    uI: wind.soil, uMapSize: new Float32Array([width, height]),
    uTime: 0, uPPC: 100, uDetail: 1
  };
}

/** Deux triangles couvrant un rectangle (cases). */
export function boxTriangles([x0, y0, x1, y1]) {
  return new Float32Array([x0, y0, x1, y0, x0, y1, x0, y1, x1, y0, x1, y1]);
}

/**
 * Programme des pixels (GLSL ES 1.0 : WebGL 1 et 2, PIXI). vPos : position en cases (le programme
 * des sommets de l'eau, SURFACE_VERT). Sortie prémultipliée par l'alpha du masque.
 */
export const SOIL_FRAG = `
precision highp float;
varying vec2 vPos;
uniform sampler2D uTex;
uniform sampler2D uMask;
uniform vec2 uMapSize, uWind;
uniform vec3 uGrain;
uniform float uKind, uTime, uI, uForce, uSpeed, uPPC, uTile, uThin, uSway, uDetail;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ return 0.55*n(p) + 0.3*n(p*2.1+3.7) + 0.15*n(p*4.3+9.1); }
// Anti-répétition (méthode d'Inigo Quilez) : un bruit lent et tourné choisit, région par région, un
// décalage de la tuile, avec un raccord flou ; le motif ne tourne pas (rangs, rides gardent leur
// sens). Plus de grandes variations de clarté, sur une vingtaine de cases.
vec4 tex(vec2 p){
  vec2 uv = p / uTile;
  float k = fbm(mat2(0.8, -0.6, 0.6, 0.8) * uv * 0.6 + 2.3) * 12.0;
  float i = floor(k), f = smoothstep(0.25, 0.75, fract(k));
  float edge = 1.0 - abs(2.0 * f - 1.0), blur = 1.8 * edge * edge;
  vec4 c = mix(texture2D(uTex, uv + sin(vec2(3.0, 7.0) * i), blur), texture2D(uTex, uv + sin(vec2(3.0, 7.0) * (i + 1.0)), blur), f);
  return vec4(c.rgb * (0.88 + 0.24 * fbm(p * 0.05 + 11.0)), c.a);
}
// Rafale à un point (le long, en travers du vent) : grandes taches qui avancent avec le vent.
float gust(vec2 lc, float sp){ return smoothstep(0.38, 0.78, fbm(vec2(lc.x - uTime * sp, lc.y * 0.6) * 0.16)) * (0.35 + 0.65 * uForce); }
void main(){
  float m = texture2D(uMask, vPos / uMapSize).a;
  if (m < 0.004) discard;
  vec2 p = vPos, w = uWind, q = vec2(-w.y, w.x);
  float sp = (1.0 + 3.0 * uForce) * (0.5 + uSpeed), t = uTime;
  float al = dot(p, w), ac = dot(p, q);
  float g = gust(vec2(al, ac), sp);
  // Petits détails (grains, feuilles, reflets) : effacés de loin (comme l'herbe), et pas calculés.
  float near = smoothstep(20.0, 40.0, uPPC) * uDetail;
  vec3 col;
  if (uKind < 0.5) {
    // Blé : les épis ploient et frémissent, des vagues claires courent sur le champ.
    float sway = g * (0.7 + 0.3 * sin(t * 5.0 + fbm(p * 1.3) * 6.0));
    col = tex(p - w * sway * 0.07 * uI - q * 0.012 * uI * near * sin(t * 7.0 + p.x * 3.1 + p.y * 2.3) * g).rgb;
    float lit = smoothstep(0.45, 0.85, fbm(vec2((al - t * sp * 1.25) * 0.9, ac * 0.28))) * g;
    col = mix(col, col * vec3(1.22, 1.18, 1.05) + vec3(0.05, 0.04, 0.0), lit * 0.75 * uI);
    col *= 1.0 - 0.08 * uI * g * (1.0 - lit);
  } else if (uKind < 1.5) {
    col = tex(p).rgb;
    // Grains qui se détachent des crêtes (alpha de la tuile) et voyagent doucement avec le vent.
    float acc = 0.0, vv = 0.35 + 0.55 * uForce;
    if (near > 0.0) for (int a = 0; a < 8; a++) for (int b = -1; b <= 1; b++) {
      vec2 cid = vec2(floor(al / 0.22) - float(a), floor(ac / 0.22) + float(b));
      float r1 = h(cid), r2 = h(cid + 7.1), r3 = h(cid + 13.7);
      if (r1 > 0.7) continue;
      vec2 src = (cid + vec2(r2, r3)) * 0.22;
      float crest = texture2D(uTex, (w * src.x + q * src.y) / uTile).a;
      if (crest < 0.05) continue;
      float k0 = crest * gust(src, sp);
      for (int k = 0; k < 4; k++) {
        float fk = float(k);
        float age = fract(t * vv / 1.6 * (0.8 + 0.4 * r2) + r1 * 5.0 + fk / 4.0) * 1.6;
        float lat = (h(cid + fk * 3.3) - 0.5) * 0.25 * age + sin(age * 3.0 + r3 * 6.28) * 0.04;
        float size = 0.016 + 0.008 * h(cid + fk);
        float life = smoothstep(0.0, 0.15, age) * (1.0 - smoothstep(0.88, 1.6, age));
        acc = max(acc, smoothstep(size, size * 0.4, length(vec2(al, ac) - vec2(src.x + age, src.y + lat))) * life * k0);
      }
    }
    col = mix(col, uGrain, acc * 0.7 * uI * near);
  } else if (uKind < 2.5) {
    // Litière : le tapis frémit dans les rafales, quelques feuilles glissent en tournant.
    col = tex(p - (w * 0.5 + q) * 0.014 * uI * near * g * sin(t * 9.0 + fbm(p * 3.0) * 12.0)).rgb;
    float vv = 0.12 + 0.3 * uForce;
    if (near > 0.0) for (int a = 0; a < 3; a++) for (int b = -1; b <= 1; b++) {
      vec2 cid = vec2(floor(al / 0.5) - float(a), floor(ac / 0.5) + float(b));
      float r1 = h(cid), r2 = h(cid + 7.1), r3 = h(cid + 13.7);
      if (r1 > 0.22) continue;
      vec2 src = (cid + vec2(r2, r3)) * 0.5;
      float age = fract(t * vv / 0.7 * (0.7 + 0.6 * r2) + r1 * 9.0) * 0.7;
      vec2 gp = vec2(src.x + age, src.y + sin(age * 4.0 + r3 * 6.0) * 0.05);
      float ang = r3 * 6.28 + age * (r2 - 0.5) * 6.0;
      vec2 d = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * (vec2(al, ac) - gp);
      vec2 ax = uThin > 0.5 ? vec2(0.11, 0.009) : vec2(0.055, 0.028);
      float k0 = smoothstep(0.0, 0.2, age) * (1.0 - smoothstep(0.42, 0.7, age)) * gust(src, sp) * uI * near;
      vec3 lc = tex(w * src.x + q * (src.y + 0.3)).rgb * (0.85 + 0.4 * r2);
      col = mix(col, col * 0.6, smoothstep(1.25, 0.8, length((d - vec2(0.012, -0.015)) / ax)) * 0.5 * k0);
      col = mix(col, mix(lc * 0.7, lc * 1.25, smoothstep(-0.02, 0.02, d.y)), smoothstep(1.0, 0.75, length(d / ax)) * k0);
    }
  } else if (uKind < 3.5) {
    // Sol sec : herbes sèches qui ploient un peu (savane, lande), poussière au ras du sol.
    col = tex(p - w * g * (0.7 + 0.3 * sin(t * 5.0 + fbm(p * 1.3) * 6.0)) * uSway * 0.035 * uI).rgb;
    col = mix(col, col * 1.12, smoothstep(0.5, 0.85, fbm(vec2((al - t * sp * 1.25) * 0.9, ac * 0.28))) * g * uSway * 0.5 * uI);
    float acc = 0.0, vv = 0.4 + 0.6 * uForce;
    if (near > 0.0) for (int a = 0; a < 5; a++) for (int b = -1; b <= 1; b++) {
      vec2 cid = vec2(floor(al / 0.3) - float(a), floor(ac / 0.3) + float(b));
      float r1 = h(cid), r2 = h(cid + 7.1), r3 = h(cid + 13.7);
      if (r1 > 0.25) continue;
      vec2 src = (cid + vec2(r2, r3)) * 0.3;
      float k0 = gust(src, sp);
      for (int k = 0; k < 3; k++) {
        float fk = float(k);
        float age = fract(t * vv / 1.2 * (0.8 + 0.4 * r2) + r1 * 5.0 + fk / 3.0) * 1.2;
        float size = 0.016 + 0.008 * h(cid + fk);
        float life = smoothstep(0.0, 0.15, age) * (1.0 - smoothstep(0.6, 1.2, age));
        acc = max(acc, smoothstep(size, size * 0.4, length(vec2(al, ac) - vec2(src.x + age, src.y + (h(cid + fk * 3.3) - 0.5) * 0.3 * age))) * life * k0);
      }
    }
    col = mix(col, col * 0.55, acc * 0.7 * uI * near);
  } else {
    // Boue : petits reflets d'humidité qui s'allument et s'éteignent lentement (sans vent).
    col = tex(p).rgb;
    float acc = 0.0;
    if (near > 0.0) for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) {
      vec2 c = floor(p / 0.35) + vec2(float(a), float(b));
      float r1 = h(c), r2 = h(c + 7.1), r3 = h(c + 13.7);
      if (r1 > 0.35) continue;
      float pulse = pow(max(0.0, sin(t * (0.4 + 0.5 * r2) + r1 * 40.0)), 10.0);
      acc = max(acc, smoothstep(0.02 + 0.02 * r3, 0.0, length(p - (c + vec2(r2, r3)) * 0.35)) * pulse);
    }
    col = mix(col, vec3(1.0, 0.98, 0.9), acc * 0.55 * uI * near);
  }
  gl_FragColor = vec4(col * m, m);
}`;
