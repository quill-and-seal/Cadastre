/**
 * Ombres de la scène, au soleil de l'heure réglée (sun.js) : un calque entre l'herbe et les arbres.
 *  - relief, objets et murs : une carte des hauteurs (exportée avec la scène) ; la carte graphique cherche,
 *    pour chaque point, ce qui se dresse entre lui et le soleil ;
 *  - arbres : le calque des arbres y pose l'ombre de chacun (tree-layer.js), qui suit le vent.
 * Le tout est aplati puis rendu transparent d'un bloc (deux ombres qui se croisent ne
 * s'additionnent pas), et gommé au-dessus de l'eau animée : c'est l'eau qui se dessine à l'ombre,
 * d'après un petit masque des ombres (shadow-mask.js), refait quand le soleil change.
 */
import { MODULE_ID, log } from "./constants.js";
import { sunState } from "./sun.js";
import { setShadowMask } from "./shadow-mask.js";
import { diagMemory } from "./diagnostic.js";

/** Au-dessus de l'herbe (même rang, ordre 1), sous les arbres (ordre 2). */
const SORT_LAYER = 100, SORT = 1.5;
/** Intensités des ombres (réglage « Intensité des ombres des arbres »). */
export const SHADOW_LEVELS = [0.35, 0.6, 0.8, 1];
/** Finesse du masque lu par l'eau, et de la gomme de l'eau (pixels par case). */
const MASK_PPC = 16, ERASE_PPC = 16;
/** Ombres du relief, dessinées une fois par heure du soleil : pixels par case et côté au plus. */
const BAKE_PPC = 40, BAKE_SIDE = 4096;
/** Flou de leur bord (écart-type, en cases) : il efface les marches de la carte des hauteurs. */
const BAKE_SOFT = 0.06;
/** Couleur des ombres (comme tree-paint.js). */
export const SHADE_COLOR = 0x100e12;
/** Opacité d'une ombre pleine, à l'intensité la plus forte. */
const SHADE_BODY = 0.72;
const SHADE_RGB = [(SHADE_COLOR >> 16) / 255, ((SHADE_COLOR >> 8) & 255) / 255, (SHADE_COLOR & 255) / 255];
const FLAT_FRAG = `
varying vec2 vTextureCoord;
uniform sampler2D uSampler;
uniform vec3 uColor;
uniform float uAlpha;
void main() {
  float a = texture2D(uSampler, vTextureCoord).a * uAlpha;
  gl_FragColor = vec4(uColor * a, a);
}`;

let shade = null;

/** Intensité réglée (0..1). */
export function shadowLevel() {
  try { return Number(game.settings.get(MODULE_ID, "treeShadow")) || SHADOW_LEVELS[3]; } catch { return SHADOW_LEVELS[3]; }
}

const HEIGHT_VERT = `
precision highp float;
attribute vec2 aVertexPosition;
uniform mat3 projectionMatrix;
uniform mat3 translationMatrix;
varying vec2 vPos;
void main() {
  vPos = aVertexPosition;
  gl_Position = vec4((projectionMatrix * translationMatrix * vec3(aVertexPosition, 1.0)).xy, 0.0, 1.0);
}`;

/**
 * Ombres du relief : ce qui, entre le point et le soleil, est plus haut que le rayon (murs, objets,
 * sacs, bords des tranchées), puis les pentes qui tournent le dos au soleil (cratères, talus).
 * Hauteur = rouge × uMax − bleu × uDepth. Scènes d'avant la 0.2.34 : pas de creux, uDepth = 0.
 */
const HEIGHT_FRAG = `
precision highp float;
varying vec2 vPos;
uniform sampler2D uHeight;
uniform vec2 uSize;
uniform vec2 uDir;
uniform float uLen, uMax, uDepth, uTop, uReach;
// Hors de la carte, le bord se prolonge : une tranchée coupée par le bord reste ouverte.
float H(vec2 p) {
  vec4 t = texture2D(uHeight, clamp(p / uSize, 0.0, 1.0));
  return t.r * uMax - t.b * uDepth;
}
void main() {
  // Intérieur d'une pièce (vert) : à l'abri du soleil.
  if (texture2D(uHeight, vPos / uSize).g > 0.5) { gl_FragColor = vec4(0.0); return; }
  // Le bord d'un mur compte comme son sommet : lissé vers le sol, il se ferait de l'ombre à lui-même.
  const float b = 0.05;
  float h0 = max(H(vPos), max(max(H(vPos + vec2(b, 0.0)), H(vPos - vec2(b, 0.0))), max(H(vPos + vec2(0.0, b)), H(vPos - vec2(0.0, b))))), sh = 0.0;
  // Pas serrés près du point (un sac, un bord), plus larges au loin ; pénombre qui s'élargit.
  // Départ décalé d'un point à l'autre (attaché à la carte) : sans lui, les pas dentellent le bord.
  vec2 c = floor(vPos * 64.0);
  float off = fract(52.9829189 * fract(dot(c, vec2(0.06711056, 0.00583715))));
  for (int i = 0; i < 64; i++) {
    float s = uReach * pow((float(i) + 0.3 + 0.7 * off) / 64.0, 1.5), need = h0 + s / uLen + 0.012;
    // Plus rien d'assez haut plus loin.
    if (sh > 0.99 || need > uTop) break;
    sh = max(sh, smoothstep(need, need + 0.03 + 0.03 * s, H(vPos - uDir * s)));
  }
  if (uDepth > 0.0) {
    const float e = 0.08;
    vec2 g = vec2(H(vPos + vec2(e, 0.0)) - H(vPos - vec2(e, 0.0)), H(vPos + vec2(0.0, e)) - H(vPos - vec2(0.0, e))) / (2.0 * e);
    float lit = (1.0 + uLen * dot(g, uDir)) / sqrt(1.0 + dot(g, g));
    // Une paroi à pic n'est pas une pente : son ombre portée suffit. Ni le pied ou le bord d'un mur.
    const float n = 0.2;
    float hc = H(vPos), jump = max(max(abs(H(vPos + vec2(n, 0.0)) - hc), abs(H(vPos - vec2(n, 0.0)) - hc)), max(abs(H(vPos + vec2(0.0, n)) - hc), abs(H(vPos - vec2(0.0, n)) - hc)));
    sh = max(sh, 0.6 * clamp(1.0 - lit, 0.0, 1.0) * (1.0 - smoothstep(1.5, 3.0, length(g))) * (1.0 - smoothstep(0.6, 1.0, jump)));
  }
  sh *= 0.92;
  gl_FragColor = vec4(vec3(${((SHADE_COLOR >> 16) / 255).toFixed(3)}, ${(((SHADE_COLOR >> 8) & 255) / 255).toFixed(3)}, ${((SHADE_COLOR & 255) / 255).toFixed(3)}) * sh, sh);
}`;

/** Flou en un sens (uStep : un pas, en cases), sur l'image des ombres. */
const BLUR_FRAG = `
precision highp float;
varying vec2 vPos;
uniform sampler2D uMap;
uniform vec2 uSize;
uniform vec2 uStep;
void main() {
  vec4 sum = vec4(0.0);
  float total = 0.0;
  for (int i = -4; i <= 4; i++) {
    float w = exp(-float(i * i) / 8.0);
    sum += texture2D(uMap, (vPos + uStep * float(i)) / uSize) * w;
    total += w;
  }
  gl_FragColor = sum / total;
}`;

/** Longueur d'ombre la plus grande à chercher (cases) : du plus haut au plus bas de la carte. */
const reachOf = (span, sun) => Math.min(8, span * sun.len);

/**
 * Calque des ombres de la scène affichée (créé à la demande).
 * @returns {{root, content, trees, size:number, ox:number, oy:number}|null}
 *   trees : où le calque des arbres pose ses ombres
 */
export function shadeLayer() {
  if (shade && !shade.root.destroyed) return shade;
  if (!canvas?.ready && !canvas?.dimensions) return null;
  const d = canvas.dimensions;
  const parent = canvas.primary ?? canvas.stage;
  if (!d || !parent) return null;
  const root = new PIXI.Container();
  root.eventMode = "none";
  root.vellumIgnore = true;
  root._vellumPatch = true;
  Object.assign(root, { elevation: 0, sortLayer: SORT_LAYER, sort: SORT });
  // Aplati puis peint d'une seule couleur, à l'intensité réglée : les morceaux d'arbres (verts)
  // deviennent des ombres, et deux ombres qui se croisent ne s'additionnent pas.
  const filter = new PIXI.Filter(undefined, FLAT_FRAG, { uColor: new Float32Array(SHADE_RGB), uAlpha: shadowLevel() * SHADE_BODY });
  filter.resolution = Math.max(0.5, (canvas.app?.renderer?.resolution ?? 1) * 0.75);
  root.filters = [filter];
  const content = root.addChild(new PIXI.Container());
  const heights = content.addChild(new PIXI.Container());
  const trees = content.addChild(new PIXI.Container());
  parent.addChild(root);
  parent.sortDirty = true;
  shade = {
    root, content, heights, trees, filter, mesh: null, baked: null, maskRt: null, eraser: null, maskTimer: 0,
    size: d.size, ox: d.sceneX ?? d.sceneRect?.x ?? 0, oy: d.sceneY ?? d.sceneRect?.y ?? 0,
    width: Math.round((d.sceneWidth ?? 0) / d.size), height: Math.round((d.sceneHeight ?? 0) / d.size)
  };
  let waterLevel = 0;
  try { waterLevel = Number(game.settings.get(MODULE_ID, "waterLevel")); } catch { /* réglage absent */ }
  if (waterLevel) setEraser(canvas.scene?.getFlag(MODULE_ID, "water")?.rings);
  applySun();
  return shade;
}

/** Intensité changée : appliquée tout de suite. */
export function refreshShadeLevel() {
  if (!shade) return;
  const level = shadowLevel() * sunState().light;
  shade.filter.uniforms.uAlpha = level * SHADE_BODY;
  if (shade.mask) shade.mask.level = level;
}

/** Soleil changé : objets et murs suivent ; le calque des arbres lit sunState() à chaque image. */
function applySun() {
  if (!shade) return;
  const sun = sunState();
  const u = shade.mesh?.shader.uniforms;
  if (u) {
    u.uDir = new Float32Array(sun.dir);
    u.uLen = sun.len;
    u.uReach = reachOf(shade.span, sun);
    bakeHeights();
  }
  refreshShadeLevel();
  scheduleMask();
}

/** Masque des ombres pour l'eau, refait un peu après le dernier changement. */
export function scheduleMask() {
  if (!shade) return;
  clearTimeout(shade.maskTimer);
  shade.maskTimer = setTimeout(drawMask, 250);
}

function drawMask() {
  if (!shade || shade.root.destroyed) return;
  const { size, ox, oy, width, height } = shade;
  const renderer = canvas.app?.renderer;
  if (!renderer || !width || !height) return;
  const ppc = Math.min(MASK_PPC, 4096 / Math.max(width, height));
  const w = Math.ceil(width * ppc), h = Math.ceil(height * ppc);
  if (!shade.maskRt || shade.maskRt.width !== w || shade.maskRt.height !== h) {
    shade.maskRt?.destroy(true);
    shade.maskRt = PIXI.RenderTexture.create({ width: w, height: h, scaleMode: PIXI.SCALE_MODES?.LINEAR ?? 1 });
  }
  const k = ppc / size;
  try {
    // Le contenu seul (sans la gomme de l'eau), hors de l'écran : toute la carte.
    // Ombres des arbres placées partout (pas seulement à l'écran), le temps du dessin.
    for (const f of shade.beforeMask ?? []) f();
    const nodes = shade.trees.children.flatMap((g) => g.children);
    const shown = nodes.map((c) => c.visible);
    for (const c of nodes) c.visible = true;
    renderer.render(shade.content, { renderTexture: shade.maskRt, transform: new PIXI.Matrix(k, 0, 0, k, -ox * k, -oy * k), clear: true });
    nodes.forEach((c, i) => { c.visible = shown[i]; });
  } catch (error) {
    log("Masque des ombres non dessiné", error);
    return;
  }
  shade.mask = { texture: shade.maskRt, rect: [0, 0, width, height], level: shadowLevel() * sunState().light };
  setShadowMask(shade.mask);
}

/**
 * Gomme de l'eau animée : sur l'eau, l'ombre n'est pas posée par-dessus, c'est l'eau qui se dessine
 * à l'ombre (sans reflets, plus sombre). Image de l'eau (îles comprises), en dernier dans le calque.
 */
function setEraser(rings) {
  if (!shade) return;
  shade.eraser?.destroy(true);
  shade.eraser = null;
  if (!rings?.length) return;
  const { size, ox, oy } = shade;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of rings) for (let i = 0; i < r.length; i += 2) {
    x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); y0 = Math.min(y0, r[i + 1]); y1 = Math.max(y1, r[i + 1]);
  }
  if (!(x1 > x0 && y1 > y0)) return;
  const ppc = Math.min(ERASE_PPC, 4096 / Math.max(x1 - x0, y1 - y0));
  const c = document.createElement("canvas");
  c.width = Math.ceil((x1 - x0) * ppc) + 2; c.height = Math.ceil((y1 - y0) * ppc) + 2;
  const x = c.getContext("2d");
  x.beginPath();
  for (const r of rings) {
    for (let i = 0; i < r.length; i += 2) {
      const px = (r[i] - x0) * ppc + 1, py = (r[i + 1] - y0) * ppc + 1;
      if (i) x.lineTo(px, py); else x.moveTo(px, py);
    }
    x.closePath();
  }
  x.fillStyle = "#fff";
  x.fill("evenodd");
  const sprite = new PIXI.Sprite(PIXI.Texture.from(c));
  sprite.position.set(ox + (x0 - 1 / ppc) * size, oy + (y0 - 1 / ppc) * size);
  sprite.scale.set(size / ppc);
  sprite.blendMode = PIXI.BLEND_MODES?.ERASE ?? 26;
  shade.eraser = shade.root.addChild(sprite);
}

/**
 * Ombres du relief : dessinées une fois pour toute la carte, puis adoucies ; refaites seulement
 * quand le soleil change, au lieu d'être cherchées à chaque image.
 */
function bakeHeights() {
  const renderer = canvas.app?.renderer, mesh = shade?.mesh;
  if (!renderer || !mesh) return;
  const [W, H] = shade.extent, ppc = Math.min(BAKE_PPC, BAKE_SIDE / Math.max(W, H)), w = Math.ceil(W * ppc), h = Math.ceil(H * ppc);
  const target = () => PIXI.RenderTexture.create({ width: w, height: h, scaleMode: PIXI.SCALE_MODES?.LINEAR ?? 1 });
  if (!shade.baked) {
    shade.baked = shade.heights.addChild(new PIXI.Sprite(target()));
    shade.baked.position.set(shade.ox, shade.oy);
    shade.baked.scale.set(shade.size / ppc);
    diagMemory("ombres des objets", shade.heightBytes + w * h * 4);
  }
  const out = shade.baked.texture, tmp = target(), size = new Float32Array([w / ppc, h / ppc]);
  // Un pas = une demi fois l'écart-type ; jamais plus fin qu'un demi-pixel.
  const step = Math.max(BAKE_SOFT, 1 / ppc) / 2, transform = new PIXI.Matrix(ppc, 0, 0, ppc, 0, 0);
  const uniforms = { uMap: out, uSize: size, uStep: new Float32Array([step, 0]) };
  const blur = new PIXI.Mesh(mesh.geometry, PIXI.Shader.from(HEIGHT_VERT, BLUR_FRAG, uniforms), undefined, PIXI.DRAW_MODES.TRIANGLES);
  try {
    renderer.render(mesh, { renderTexture: out, transform, clear: true });
    renderer.render(blur, { renderTexture: tmp, transform, clear: true });
    blur.shader.uniforms.uMap = tmp;
    blur.shader.uniforms.uStep = new Float32Array([0, step]);
    renderer.render(blur, { renderTexture: out, transform, clear: true });
  } catch (error) {
    log("Ombres du relief non dessinées", error);
  }
  blur.destroy();
  tmp.destroy(true);
}

function dropHeights() {
  shade.mesh?.destroy();
  if (shade.baked && !shade.baked.destroyed) shade.baked.destroy({ texture: true, baseTexture: true });
  shade.mesh = shade.baked = null;
}

/** Objets et murs : carte des hauteurs exportée avec la scène. */
async function loadHeights(flag) {
  if (!shade || !flag?.src) return;
  const loadTex = foundry.canvas?.loadTexture ?? globalThis.loadTexture;
  let tex;
  try { tex = await loadTex(flag.src); } catch (error) { log("Carte des hauteurs non chargée", error); return; }
  if (!tex || !shade || shade.root.destroyed) return;
  tex.baseTexture.scaleMode = PIXI.SCALE_MODES?.LINEAR ?? 1;
  tex.baseTexture.mipmap = PIXI.MIPMAP_MODES?.OFF ?? 0;
  const W = flag.width, H = flag.height;
  const geometry = new PIXI.Geometry().addAttribute("aVertexPosition", new Float32Array([0, 0, W, 0, W, H, 0, 0, W, H, 0, H]), 2);
  const sun = sunState();
  shade.span = flag.span ?? flag.maxHeight ?? 4;
  const uniforms = {
    uHeight: tex, uSize: new Float32Array([W, H]), uDir: new Float32Array(sun.dir),
    uLen: sun.len, uMax: flag.maxHeight ?? 4, uDepth: flag.maxDepth ?? 0, uTop: flag.top ?? flag.maxHeight ?? 4, uReach: reachOf(shade.span, sun)
  };
  const mesh = new PIXI.Mesh(geometry, PIXI.Shader.from(HEIGHT_VERT, HEIGHT_FRAG, uniforms), undefined, PIXI.DRAW_MODES.TRIANGLES);
  if (shade.mesh) dropHeights();
  shade.mesh = mesh;
  shade.extent = [W, H];
  shade.heightBytes = (tex.baseTexture.realWidth ?? 0) * (tex.baseTexture.realHeight ?? 0) * 4;
  bakeHeights();
  scheduleMask();
}

function teardown() {
  if (!shade) return;
  clearTimeout(shade.maskTimer);
  setShadowMask(null);
  shade.maskRt?.destroy(true);
  dropHeights();
  if (!shade.root.destroyed) shade.root.destroy({ children: true });
  diagMemory("ombres des objets", 0);
  shade = null;
}

/** Objets et murs de la scène : leur carte des hauteurs, si elle a été exportée. */
function refresh() {
  if (shade) dropHeights();
  const flag = canvas.scene?.getFlag(MODULE_ID, "shade");
  if (!flag?.src || !shadeLayer()) return;
  loadHeights(flag);
}

export const refreshShade = () => refresh();

/** Tout refaire (animation de l'eau changée : la gomme de l'eau suit). */
export function rebuildShade() {
  teardown();
  refresh();
}

export function registerShade() {
  game.settings.register(MODULE_ID, "treeShadow", {
    name: "CADASTRE.Settings.TreeShadow",
    hint: "CADASTRE.Settings.TreeShadowHint",
    scope: "world",
    config: true,
    type: Number,
    choices: Object.fromEntries(SHADOW_LEVELS.map((n, i) => [n, `CADASTRE.Settings.TreeShadows.${i}`])),
    default: SHADOW_LEVELS[3],
    onChange: () => refreshShadeLevel()
  });
  Hooks.on("canvasReady", () => refresh());
  Hooks.on("canvasTearDown", () => teardown());
  Hooks.on("cadastreSun", () => applySun());
  Hooks.on("updateScene", (scene, changes) => {
    if (scene.id === canvas.scene?.id && foundry.utils.hasProperty(changes, `flags.${MODULE_ID}.shade`)) refresh();
  });
}
