/**
 * Dessin des liquides (liquid.js) par la carte graphique : un programme pour les blocs de film
 * (flaques, sol imbibé, eau trouble), un pour les marques (gouttes, empreintes, traînées).
 *
 * Mouillé, un liquide laisse voir le sol quand il est mince et s'assombrit quand il est épais ; son
 * bord bombé et sa surface accrochent la lumière du soleil de la scène. En séchant, le sang brunit
 * par les bords, perd son reflet et se craquelle. Sur la terre et le sable il est mat, dans la neige
 * il diffuse, dans l'herbe il se perd entre les brins.
 */
import { MAT } from "./relief.js";
import { LIQUIDS, CHUNK } from "./liquid.js";

const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
/** Craquelures : distance au bord des plaques. */
float cracks(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float a = 8.0, b = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), o = vec2(hash(i + g), hash(i + g + 17.3));
    float d = length(g + o - f);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return b - a;
}`;

const SHADE = `
uniform vec3 uThin[KINDS], uDeep[KINDS], uCrust[KINDS], uDark[KINDS];
uniform vec3 uSun;
uniform float uLight;
/** Couleur (prémultipliée) d'un film : épaisseur, sécheresse, pente, matité du sol. */
vec4 film(vec3 thin, vec3 deep, float t, float k, float dry, vec2 slope, float gloss) {
  float a = 1.0 - exp(-t * k);
  vec3 c = mix(thin, deep, smoothstep(0.1, 1.1, t));
  vec3 n = normalize(vec3(-slope, 1.0));
  vec3 h = normalize(uSun + vec3(0.0, 0.0, 1.0));
  float wet = (1.0 - dry) * gloss;
  float spec = pow(max(dot(n, h), 0.0), 120.0) * 0.85 + pow(max(dot(n, h), 0.0), 18.0) * 0.05;
  float sky = 0.02 + 0.10 * pow(1.0 - n.z, 1.5);
  c *= 0.82 + 0.3 * dot(n, uSun);
  vec3 shine = (vec3(1.0, 0.96, 0.9) * spec * uLight + vec3(0.62, 0.72, 0.85) * sky * uLight) * wet * a;
  return vec4(c * a + shine, a);
}`;

const kinds = Object.keys(LIQUIDS);
const consts = (s) => s.replaceAll("KINDS", String(kinds.length));

/* ---------- film ---------- */

export const FILM_FRAG = `
precision highp float;
varying vec2 vPos;
uniform sampler2D uTex, uGround;
uniform vec2 uOrigin;
uniform float uRes, uPPC, uTime, uK, uGloss, uSwell;
uniform vec3 uMurk;
${NOISE}${consts(SHADE)}
/** Lecture lissée (courbe cubique) : la grille ne se voit pas. */
vec4 soft(vec2 g) {
  vec2 p = g - 0.5, i = floor(p), f = p - i;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
  vec2 w3 = f * f * f / 6.0, w2 = 1.0 - w0 - w1 - w3, s0 = w0 + w1, s1 = w2 + w3;
  vec2 a = (i - 0.5 + w1 / s0) / ${CHUNK + 4}.0, b = (i + 1.5 + w3 / s1) / ${CHUNK + 4}.0;
  return (texture2D(uTex, vec2(a.x, a.y)) * s0.x + texture2D(uTex, vec2(b.x, a.y)) * s1.x) * s0.y
       + (texture2D(uTex, vec2(a.x, b.y)) * s0.x + texture2D(uTex, vec2(b.x, b.y)) * s1.x) * s1.y;
}
void main() {
  vec2 g = (vPos - uOrigin) * uRes + 2.0;
  // Le bord ondule un peu plus finement que la grille.
  vec2 warp = vec2(noise(vPos * 11.0), noise(vPos * 11.0 + 40.0)) - 0.5;
  vec2 q = g + warp * 0.9;
  vec4 v = soft(q);
  if (v.r + v.g + v.b < 0.004) discard;
  vec4 ground = texture2D(uGround, g / ${CHUNK + 4}.0);
  float matte = ground.r, snow = ground.g, grass = ground.b;
  float dry = v.a, fine = noise(vPos * 46.0), mid = noise(vPos * 17.0), px = clamp(uRes / uPPC, 0.02, 1.0);
  vec4 outc = vec4(0.0);

  // Eau trouble : un voile sous la surface, en volutes.
  float cloud = v.b * 2.0; cloud *= cloud;
  if (cloud > 0.002) {
    vec2 w = vPos * 3.2 + vec2(noise(vPos * 2.3 + uTime * 0.10), noise(vPos * 2.3 - uTime * 0.08)) * 1.7;
    float wisp = noise(w) * 0.6 + noise(w * 2.6 + 9.0) * 0.4;
    float c = cloud * mix(0.35 + 1.5 * wisp * wisp, 1.0, smoothstep(0.35, 1.2, cloud));
    float a = (1.0 - exp(-c * 6.0)) * 0.88;
    outc = vec4(uMurk * (1.0 - 0.45 * smoothstep(0.15, 1.2, c)) * a, a);
  }

  // Sol imbibé : mat, dans le grain du sol ; la neige rosit loin autour.
  float s = v.g * 2.0;
  if (s > 0.01) {
    float grain = mix(0.72 + 0.56 * mid * fine * 2.0, 1.0, snow * 0.7);
    float edge = mix(smoothstep(0.03, 0.22, s + (fine - 0.5) * 0.09), smoothstep(0.0, 0.5, s), snow);
    float a = (1.0 - exp(-s * grain * uK * mix(0.85, 0.75, snow))) * edge;
    a *= mix(0.9, 0.96, snow) * (1.0 - grass * 0.45 * smoothstep(0.35, 0.75, noise(vPos * vec2(60.0, 24.0))));
    vec3 c = mix(uThin[0] * mix(0.55, 1.25, snow), uDeep[0] * mix(1.0, 1.7, snow), smoothstep(0.2, 1.3, s));
    c = mix(c, mix(uCrust[0] * mix(0.62, 1.0, snow), uDark[0], smoothstep(0.2, 1.3, s)), dry);
    outc = vec4(c * a, a) + outc * (1.0 - a);
  }

  // Film libre.
  float h = v.r * 3.0, e = 0.14 + (mid - 0.5) * 0.07;
  float in0 = smoothstep(e - max(0.02, px * 0.35), e + max(0.02, px * 0.35), h);
  if (in0 > 0.0) {
    float t = 0.22 + smoothstep(e, e + 0.6, h) * min(1.15, 0.35 + h);
    float hx = soft(q + vec2(1.0, 0.0)).r - soft(q - vec2(1.0, 0.0)).r, hy = soft(q + vec2(0.0, 1.0)).r - soft(q - vec2(0.0, 1.0)).r;
    // Ménisque : la surface plonge au bord, elle est plane au milieu.
    float rim = 1.0 - smoothstep(0.0, 0.7, h - e);
    vec2 slope = vec2(hx, hy) * -2.2 * rim * uSwell;
    slope = -slope + (vec2(noise(vPos * 5.0), noise(vPos * 5.0 + 7.0)) - 0.5) * 0.10 * (1.0 + 2.0 * matte);
    vec4 f = film(mix(uThin[0], uCrust[0], dry), mix(uDeep[0], uDark[0], dry), t, uK, dry, -slope, uGloss * (1.0 - matte * 0.55));
    f.rgb *= 1.0 - 0.28 * matte * (1.0 - snow);
    // Le ciel se reflète par plaques sur une surface mouillée.
    f.rgb += vec3(0.50, 0.56, 0.62) * smoothstep(0.5, 0.85, noise(vPos * 1.7 + 3.0) * 0.65 + noise(vPos * 4.3) * 0.35) * smoothstep(0.3, 0.9, h) * (1.0 - dry) * uGloss * (1.0 - matte * 0.6) * 0.11 * uLight * f.a;
    // Sec : liseré sombre au bord, craquelures là où c'était épais.
    float ck = cracks(vPos * 11.0 + (vec2(noise(vPos * 19.0), noise(vPos * 19.0 + 5.0)) - 0.5) * 0.7);
    float gap = (1.0 - smoothstep(0.01, 0.05, ck)) * smoothstep(0.75, 1.0, dry) * smoothstep(0.6, 1.1, t) * smoothstep(0.35, 0.65, noise(vPos * 4.0));
    f.rgb *= 1.0 - 0.35 * dry * (1.0 - smoothstep(0.0, 0.28, h - e));
    f *= 1.0 - gap * 0.5;
    f *= in0 * (1.0 - grass * 0.4 * smoothstep(0.4, 0.8, noise(vPos * vec2(60.0, 24.0))));
    outc = f + outc * (1.0 - f.a);
  }
  if (outc.a < 0.003) discard;
  gl_FragColor = outc;
}`;

/* ---------- marques ---------- */

export const MARK_FLOATS = 16;

/** Range les marques pour la carte graphique. kindOf : indice du liquide ; ground : [matité, neige, herbe]. */
export function packMarks(marks, t0, ground, kind) {
  const f = new Float32Array(marks.length * MARK_FLOATS);
  marks.forEach((m, n) => {
    const g = ground(m.x, m.y);
    f.set([m.x, m.y, m.l, m.w, Math.cos(m.a), Math.sin(m.a), m.ox ?? m.x, m.oy ?? m.y, t0 + m.at, m.type, m.seed, m.k, g[0], g[1], g[2], kind + (m.u ? (m.u % 8) / 16 : 0)], n * MARK_FLOATS);
  });
  return f;
}
export const kindIndex = (id) => Math.max(0, kinds.indexOf(id));

export const MARK_VERT = `
precision highp float;
attribute vec2 aVertexPosition;
attribute vec4 aA, aB, aC, aD;
uniform mat3 projectionMatrix;
uniform mat3 translationMatrix;
uniform float uTime, uFly;
varying vec2 vUv, vPos;
varying vec4 vC, vD;
varying float vSize, vAir, vRound;
void main() {
  float age = uTime - aC.x;
  vec2 half_ = aA.zw, rot = aB.xy;
  float type = aC.y, margin = type < 0.5 ? 1.7 : 1.15;
  // En l'air : la goutte part de la blessure et file vers son point de chute.
  float way = max(0.03, length(aA.xy - aB.zw) / 6.0), air = clamp(-age / way, 0.0, 1.0);
  vec2 c = aA.xy;
  vAir = 0.0;
  if (type < 0.5 && age < 0.0 && air < 1.0 && uFly > 0.5) {
    c = mix(aA.xy, aB.zw, air);
    vAir = 1.0;
    half_ = vec2(abs(half_.y)) * vec2(1.5, 0.8) * (1.0 + 0.8 * sin(air * 3.1416));
  } else if (age < 0.0) half_ = vec2(0.0);
  vec2 l = aVertexPosition * half_ * margin;
  vPos = c + vec2(l.x * rot.x - l.y * rot.y, l.x * rot.y + l.y * rot.x);
  vUv = aVertexPosition * margin;
  vC = vec4(age, aC.yzw); vD = aD;
  vSize = max(abs(half_.x), abs(half_.y));
  vRound = abs(half_.y) / max(1e-5, abs(half_.x));
  gl_Position = vec4((projectionMatrix * translationMatrix * vec3(vPos, 1.0)).xy, 0.0, 1.0);
}`;

export const MARK_FRAG = `
precision highp float;
varying vec2 vUv, vPos;
varying vec4 vC, vD;
varying float vSize, vAir, vRound;
uniform float uPPC, uDry;
uniform float uKs[${kinds.length}];
${NOISE}${consts(SHADE)}
void main() {
  float type = vC.y, seed = vC.z, k = vC.w, aa = clamp(1.4 / max(1.0, uPPC * vSize), 0.015, 0.6);
  int kind = int(floor(vD.w + 0.001));
  float d, thick = 1.0;
  vec2 p = vUv;
  if (type < 0.5) {
    // Goutte : ronde à l'arrière, étirée en pointe vers l'avant ; petites pointes au bord.
    float ang = atan(p.y, p.x), pull = 1.0 - vRound, r = length(vec2(p.x * (p.x > 0.0 ? 1.0 - 0.3 * pull : 1.0), p.y * (1.0 + 0.9 * pull * max(-0.25, p.x))));
    float spikes = vAir > 0.5 ? 0.0 : (noise(vec2(cos(ang) * 1.6 + seed * 50.0, sin(ang) * 1.6 + seed * 91.0)) - 0.3) * 0.32 + pow(noise(vec2(cos(ang) * 4.5 + seed * 20.0, sin(ang) * 4.5 + seed * 37.0)), 4.0) * 0.7 * smoothstep(0.55, 0.95, vRound);
    d = r - (0.72 + spikes * (0.6 + 0.4 * vD.x));
    thick = smoothstep(0.0, -0.5, d) * 0.85 + 0.12;
  } else if (type < 1.5) {
    // Botte : semelle, talon, crampons.
    vec2 s = p - vec2(0.33, 0.0), h = p - vec2(-0.68, 0.0);
    float sole = length(s * vec2(1.55, 1.12 + 0.25 * p.x)) - 0.86, heel = max(abs(h.x) - 0.24, length(h * vec2(0.8, 1.35)) - 0.62);
    d = min(sole, heel);
    float tread = smoothstep(0.25, 0.45, abs(fract(p.x * 4.6) - 0.5) * 2.0);
    float gone = noise(p * 5.0 + seed * 60.0) * 0.6 + noise(p * 15.0 + seed * 31.0) * 0.4;
    thick = (0.22 + 0.62 * tread) * smoothstep(0.88 - k * 1.05, 1.12 - k * 0.85, gone);
  } else {
    // Traînée : stries dans le sens du déplacement.
    float u = fract(vD.w) * 16.0 + p.x * 0.5, y = p.y;
    float streak = noise(vec2(u * 0.55 + seed * 9.0, y * 9.0 + seed * 70.0)) * 0.6 + noise(vec2(u * 1.1, y * 26.0 + seed * 13.0)) * 0.4;
    d = max(abs(y) - 0.62 - 0.36 * noise(vec2(u * 0.9 + seed * 5.0, y > 0.0 ? 3.0 : 8.0)), abs(p.x) - 1.02);
    thick = smoothstep(1.02 - k, 1.45 - k * 0.7, streak) * 0.75 * smoothstep(0.0, -0.3, abs(y) - 1.0);
    // Deux morceaux voisins se recouvrent en fondu.
    thick *= smoothstep(1.13, 0.87, abs(p.x));
    aa = max(aa, 0.05);
  }
  float in0 = 1.0 - smoothstep(-aa, aa, d);
  if (in0 * thick < 0.004) discard;
  float matte = vD.x, snow = vD.y, grass = vD.z;
  float dry = uDry > 0.0 ? clamp(vC.x / uDry * 5.0 - thick * 0.5, 0.0, 1.0) : 0.0;
  vec3 thin = uThin[0], deep = uDeep[0], crust = uCrust[0], dark = uDark[0]; float kk = uKs[0];
  for (int i = 1; i < ${kinds.length}; i++) if (i == kind) { thin = uThin[i]; deep = uDeep[i]; crust = uCrust[i]; dark = uDark[i]; kk = uKs[i]; }
  // Bu par le sol : plus sombre, sans relief.
  thin *= mix(1.0, 0.6, matte * (1.0 - snow)) * (1.0 + snow * 0.3);
  vec2 slope = type < 0.5 ? p * 0.55 * smoothstep(-0.6, 0.0, d) : vec2(0.0);
  vec4 f = film(mix(thin, crust * mix(1.0, 0.7, matte), dry), mix(deep, dark, dry), thick * 0.8, kk, dry, slope, (1.0 - matte * 0.9) * (vAir > 0.5 ? 0.6 : 1.0));
  f *= in0 * mix(1.0, 0.72 + 0.4 * noise(vPos * 50.0), matte) * (1.0 - grass * 0.55 * smoothstep(0.4, 0.75, noise(vPos * vec2(60.0, 24.0))));
  gl_FragColor = f;
}`;

/* ---------- réglages communs ---------- */

const list = (key, ids) => new Float32Array(ids.flatMap((id) => LIQUIDS[id][key]));
/** Couleurs : celles d'un seul liquide (film), rangées en tête, ou de tous (marques). */
export function colorUniforms(id = null) {
  const ids = id ? [id, ...kinds.filter((k) => k !== id)] : kinds;
  return { uThin: list("thin", ids), uDeep: list("deep", ids), uCrust: list("crust", ids), uDark: list("dark", ids) };
}
export const opacities = () => new Float32Array(kinds.map((k) => LIQUIDS[k].k));

/** Direction de la lumière, d'après le soleil de la scène (sun.js). */
export function sunVector(sun) {
  const z = 1 / Math.max(0.2, sun.len), L = Math.hypot(1, z);
  return new Float32Array([-sun.dir[0] / L, -sun.dir[1] / L, z / L]);
}

/** Aspect du sol sous un liquide : matité, neige, herbe (0..1). */
const LOOK = { [MAT.STONE]: [0.05, 0, 0], [MAT.WOOD]: [0.25, 0, 0], [MAT.EARTH]: [0.7, 0, 0], [MAT.SAND]: [1, 0, 0], [MAT.MUD]: [0.35, 0, 0], [MAT.SNOW]: [0.8, 1, 0], [MAT.GRASS]: [0.5, 0, 1], [MAT.GRAVEL]: [0.6, 0, 0], [MAT.WATER]: [0, 0, 0] };
export const groundLook = (mat) => LOOK[mat] ?? LOOK[MAT.STONE];

/** Aspect du sol d'un bloc, aux mêmes points que Liquid.pixels. */
export function groundPixels(rl, c, cw) {
  const S = CHUNK + 4, px = new Uint8Array(S * S * 4), x0 = (c % cw) * CHUNK - 2, y0 = Math.floor(c / cw) * CHUNK - 2;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const g = groundLook(rl.m[Math.max(0, Math.min(rl.H - 1, y0 + y)) * rl.W + Math.max(0, Math.min(rl.W - 1, x0 + x))]), o = (y * S + x) * 4;
    px[o] = g[0] * 255; px[o + 1] = g[1] * 255; px[o + 2] = g[2] * 255; px[o + 3] = 255;
  }
  return px;
}

/** Vue du relief : creux bleus à sombres, bosses claires, courbes de niveau. */
export const RELIEF_FRAG = `
precision highp float;
varying vec2 vPos;
uniform sampler2D uRelief;
uniform vec2 uSize;
void main() {
  vec4 v = texture2D(uRelief, vPos / uSize);
  float h = v.r * 4.0 - 2.0;
  vec3 c = h < 0.0 ? mix(vec3(0.55, 0.53, 0.50), vec3(0.03, 0.05, 0.16), min(1.0, -h / 1.4)) : mix(vec3(0.55, 0.53, 0.50), vec3(1.0, 0.95, 0.82), min(1.0, h / 1.6));
  if (v.b > 0.5) c = mix(c, vec3(0.05, 0.35, 0.75), 0.6);
  gl_FragColor = vec4(c, 1.0) * 0.82;
}`;
