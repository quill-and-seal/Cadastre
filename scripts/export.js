/**
 * Export d'une carte en scène Foundry : image de fond rendue depuis le SVG,
 * envoyée dans les données du monde, puis scène et murs natifs.
 */
import { packRoofs, emberSpots } from "./roof-export.js";
import { lightData } from "./hearth.js";
import { MODULE_ID, MAX_TEXTURE, log } from "./constants.js";
import { renderSVG, defaultResolve } from "./render.js";
import { usedAssetSources, isAssetKey } from "./library.js";
import { windFlag, grassZone, normalizeWind } from "./wind.js";
import { bladeField } from "./grass.js";
import { paintStillGrass, releaseStillGrass } from "./grass-gl.js";
import { bladeField as bladeFieldLegacy } from "./grass-legacy.js";
import { paintStillGrass as paintStillGrassLegacy } from "./grass-gl-legacy.js";
import { legacyGrass } from "./wind-layer.js";
import { waterFlag, buildField, normalizeWater } from "./water.js";
import { soilFlag } from "./soil.js";
import { paintStillWater, releaseStillWater } from "./water-gl.js";
import { buildWallData, textureScale } from "./walls.js";
import { isEmpty } from "./model.js";
import { fireflySpots } from "./biomes.js";
import { TREE_BY_TYPE } from "./trees.js";
import { packTrees, TREE_PAGE, treePpc } from "./tree-pack.js";
import { buildRelief, reliefPixels, shadePixels, fineFactor, grainOf, maskOf, GRAIN } from "./relief.js";
import { MAX_HEIGHT, MAX_DEPTH } from "./height-export.js";
import { makeCanvas } from "./tree-paint.js";
import { TERRAINS, BIOME_SOILS } from "./catalog.js";
import { churnSoil } from "./trench.js";
import { loadGroundTile } from "./ground-tiles.js";
import { GROUND_PPC } from "./ground.js";
import { pieceGrid, progressPanel, LOW_SIDE } from "./progressive-layer.js";
import { exportPyramid, vellumActive, fingerprint, changedAreas, PRINT_PPC, TILES_VERSION } from "./pyramid-export.js";


/** Fond d'une scène de case entière (Atlas) : plus petit, il se charge vite ; une case y fait des dizaines de mètres. */
export const REGION_TEXTURE = 4096;
export const REGION_SIDES = [2048, 3072, 4096];
/** Finesse au plus du fond en tuiles d'une scène de case complète (pixels par case de 20 m et plus). */
export const REGION_FINE_PPC = 64;

/** Réglage : côté de l'image d'une scène de case (Atlas). Plus petit = chargement plus rapide. */
export function registerRegionQuality() {
  game.settings.register(MODULE_ID, "regionTexture", {
    name: "CADASTRE.Settings.RegionTexture",
    hint: "CADASTRE.Settings.RegionTextureHint",
    scope: "world",
    config: true,
    type: Number,
    choices: Object.fromEntries(REGION_SIDES.map((n) => [n, `CADASTRE.Settings.RegionTextures.${n}`])),
    default: 3072
  });
}

/** Côté de l'image d'une scène de case : le réglage s'il existe, sinon 3072. */
export function regionSide() {
  try {
    const v = Number(game.settings.get(MODULE_ID, "regionTexture"));
    if (REGION_SIDES.includes(v)) return v;
  } catch { /* réglage absent (tests) */ }
  return 3072;
}
const CROWNS = {
  oak: ["#2c6339", "#3c7d46", "#5f9f58"], beech: ["#2f6a34", "#428a44", "#6aab5a"], birch: ["#4a7a34", "#6a9a44", "#9cc46a"],
  pine: ["#1c4a30", "#28603c", "#3f7c4c"], spruce: ["#183f2c", "#245538", "#36704a"], palm: ["#3a6a28", "#5a8a34", "#8ab450"],
  willow: ["#4a6a34", "#6a8a44", "#94b06a"], acacia: ["#3a4a1c", "#6a7a2c", "#a8b458"]
};

/**
 * Arbres d'une scène de case entière, peints dans le fond (pas de calque animé, pas de pages
 * d'arbres à charger) : ombre, couronne et reflet, un disque par arbre.
 */
export function paintRegionTrees(ctx, map, s, { ox = 0, oy = 0 } = {}) {
  // Vue de loin : les couronnes se fondent en une canopée. Peu de tracés (un par couleur) au lieu
  // d'un dessin par arbre : ombre portée d'un seul tenant, liseré sombre sur le seul contour de la
  // masse, puis le vert de fond, les touffes et les reflets.
  const trees = [];
  for (const p of map.props) {
    const def = TREE_BY_TYPE.get(p.type);
    if (!def?.proc) continue;
    trees.push({ x: p.x * s - ox, y: p.y * s - oy, r: (def.w * p.k * s) / 2, pal: CROWNS[def.proc] ?? CROWNS.oak, v: p.s ?? 0 });
  }
  if (!trees.length) return;
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const discs = (list, f) => {
    const path = new Path2D();
    for (const t of list) { const [x, y, r] = f(t); if (r > 0.2) { path.moveTo(x + r, y); path.arc(x, y, r, 0, Math.PI * 2); } }
    return path;
  };
  // Ombre : peinte opaque à part, puis posée une seule fois en transparence (pas de taches plus
  // sombres là où les ombres se croisent).
  const sh = document.createElement("canvas"); sh.width = W; sh.height = H;
  const sx = sh.getContext("2d");
  sx.fillStyle = "#0a140a"; sx.fill(discs(trees, (t) => [t.x + t.r * 0.45, t.y + t.r * 0.55, t.r * 1.05]));
  ctx.save(); ctx.globalAlpha = 0.32; ctx.drawImage(sh, 0, 0); ctx.restore();
  sh.width = sh.height = 0;
  // La canopée est peinte à part, puis ombrée par grandes taches avant d'être posée.
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const main = ctx;
  ctx = cv.getContext("2d");
  // Liseré : disques un peu plus grands, recouverts ensuite ; il ne reste que le contour.
  ctx.fillStyle = "#14240f"; ctx.fill(discs(trees, (t) => [t.x, t.y, t.r + Math.max(0.8, t.r * 0.12)]));
  const byPal = new Map();
  for (const t of trees) { if (!byPal.has(t.pal)) byPal.set(t.pal, []); byPal.get(t.pal).push(t); }
  for (const [pal, list] of byPal) { ctx.fillStyle = pal[0]; ctx.fill(discs(list, (t) => [t.x, t.y, t.r])); }
  for (const [pal, list] of byPal) { ctx.fillStyle = pal[1]; ctx.fill(discs(list, (t) => [t.x - t.r * 0.18, t.y - t.r * 0.2, t.r * (t.v % 3 ? 0.7 : 0.55)])); }
  ctx.globalAlpha = 0.7;
  for (const [pal, list] of byPal) { ctx.fillStyle = pal[2]; ctx.fill(discs(list.filter((t) => t.v % 2), (t) => [t.x - t.r * 0.38, t.y - t.r * 0.4, t.r * 0.3])); }
  ctx.globalAlpha = 1;
  // Grandes taches claires et sombres (houppiers groupés vus de loin), sur la canopée seulement.
  const rAvg = trees.reduce((sum, t) => sum + t.r, 0) / trees.length, cell = Math.max(4, rAvg * 2.2);
  const nw = Math.ceil(W / cell) + 1, nh = Math.ceil(H / cell) + 1, lo = document.createElement("canvas");
  lo.width = nw; lo.height = nh;
  const lx = lo.getContext("2d"), img = lx.createImageData(nw, nh);
  let seed = (map.props.length * 2654435761) >>> 0;
  const rnd = () => ((seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 1) >>> 0) / 4294967296);
  for (let k = 0; k < nw * nh; k++) {
    const v = rnd() - 0.5, o = k * 4;
    if (v > 0) { img.data[o] = 190; img.data[o + 1] = 220; img.data[o + 2] = 120; } else { img.data[o] = 6; img.data[o + 1] = 26; img.data[o + 2] = 10; }
    img.data[o + 3] = Math.round(Math.abs(v) * 2 * (v > 0 ? 80 : 130));
  }
  lx.putImageData(img, 0, 0);
  ctx.globalCompositeOperation = "source-atop";
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  ctx.filter = `blur(${Math.round(cell * 0.6)}px)`;
  ctx.drawImage(lo, 0, 0, nw * cell, nh * cell);
  ctx.filter = "none";
  ctx.globalCompositeOperation = "source-over";
  main.drawImage(cv, 0, 0);
  cv.width = cv.height = lo.width = lo.height = 0;
}

const FilePickerCls = () => foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
const SceneCls = () => CONFIG.Scene.documentClass;

/** Image d'un SVG, décodée par le navigateur. */
async function svgImage(svg) {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Dessine des couches l'une sur l'autre dans un canvas et renvoie l'image (WebP, PNG si le
 * navigateur refuse). Une couche est un SVG, ou une fonction qui dessine dans le canvas
 * (eau et herbe animées, figées pour l'image). La taille est celle du premier SVG.
 * @param {string|(string|((ctx:CanvasRenderingContext2D)=>void))[]} layers
 */
export async function rasterize(layers) {
  const canvas = await rasterizeCanvas(layers);
  const toBlob = (type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));
  const webp = await toBlob("image/webp", 0.92);
  if (webp?.type === "image/webp") return { blob: webp, ext: "webp" };
  return { blob: await toBlob("image/png"), ext: "png" };
}

/** Comme rasterize, mais renvoie le canvas (fond découpé en tuiles). */
export async function rasterizeCanvas(layers) {
  if (!Array.isArray(layers)) layers = [layers];
  let ctx = null;
  for (const layer of layers) {
    if (typeof layer === "string") {
      const img = await svgImage(layer);
      if (!ctx) {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        ctx = canvas.getContext("2d");
      }
      ctx.drawImage(img, 0, 0);
    } else if (layer && ctx) {
      try {
        layer(ctx);
      } catch (error) {
        log("Couche animée non dessinée dans l'image", error);
      }
    }
  }
  return ctx.canvas;
}

/** Lit une image et la renvoie en data URI. */
async function toDataURI(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * Un SVG transformé en image par le navigateur ne charge aucune ressource externe :
 * les images d'assets utilisées sont donc intégrées au SVG avant le rendu.
 * Une image introuvable est laissée vide (et signalée) plutôt que de bloquer l'export.
 * @returns {Promise<{resolve:(src:string)=>string, missing:string[]}>}
 */
export async function inlineAssets(map) {
  const table = new Map();
  const missing = [];
  await Promise.all(usedAssetSources(map).map(async (src) => {
    try {
      table.set(src, await toDataURI(defaultResolve(src)));
    } catch (error) {
      log("Image d'asset introuvable", src, error);
      missing.push(src);
    }
  }));
  return { resolve: (src) => table.get(src) ?? "", missing };
}

const slug = (s) => (s || "carte").normalize("NFD").replace(/[̀-ͯ]/g, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "carte";

/** Envoie l'image dans worlds/<monde>/cadastre/ ; un nom horodaté évite que le navigateur garde l'ancienne en cache. */
async function uploadImage(blob, ext, name, suffix = "") {
  const FP = FilePickerCls();
  const dir = `worlds/${game.world.id}/${MODULE_ID}`;
  try {
    await FP.createDirectory("data", dir);
  } catch {
    // Le dossier existe déjà.
  }
  const file = new File([blob], `${slug(name)}${suffix}-${Date.now()}.${ext}`, { type: blob.type });
  const res = await FP.upload("data", dir, file, {}, { notify: false });
  if (res === false || res?.status === "error") throw new Error(res?.message ?? "upload");
  return res?.path ?? `${dir}/${file.name}`;
}

/**
 * Pose le fond de scène. En v14 le fond appartient au niveau (Level) de la scène ;
 * les versions précédentes le gardent sur la scène elle-même.
 */
async function setBackground(scene, src) {
  const levels = scene.levels;
  if (levels) {
    const level = (scene.initialLevel && levels.get(scene.initialLevel)) ?? levels.contents?.[0];
    if (level) await level.update({ "background.src": src });
    else await scene.createEmbeddedDocuments("Level", [{ name: scene.name, background: { src } }]);
  } else {
    await scene.update({ "background.src": src });
  }
}

async function refreshThumbnail(scene) {
  try {
    const data = await scene.createThumbnail();
    if (data?.thumb) await scene.update({ thumb: data.thumb });
  } catch (error) {
    log("Vignette non générée", error);
  }
}

const canvasBlob = async (canvas, type, quality) => (canvas.convertToBlob
  ? canvas.convertToBlob({ type, quality })
  : new Promise((resolve) => canvas.toBlob(resolve, type, quality)));

/**
 * Image opaque (fond de scène, morceaux) en JPEG : le navigateur l'encode des dizaines de fois
 * plus vite qu'en WebP, pour un poids voisin à cette qualité. Les zones transparentes prennent la
 * couleur de fond de la scène, celle que Foundry montrerait dessous.
 */
export async function opaqueBlob(canvas, quality = 0.92, background = null) {
  if (background) {
    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }
  const jpeg = await canvasBlob(canvas, "image/jpeg", quality);
  if (jpeg?.type === "image/jpeg") return { blob: jpeg, ext: "jpg" };
  return { blob: await canvasBlob(canvas, "image/png"), ext: "png" };
}

/** Arbres générés, avec la progression affichée. */
async function exportTrees(map) {
  // sun = 0 : silhouettes vues d'en haut, la scène les projette selon l'heure du soleil.
  const ppc = treePpc(map.gridSize), sun = 0;
  const total = map.props.filter((p) => TREE_BY_TYPE.get(p.type)?.proc).length;
  if (!total) return packTrees(map, ppc, { sun });
  const label = (done) => game.i18n.format("CADASTRE.Export.Trees", { done, total });
  const note = ui.notifications?.info?.(label(0), { progress: true });
  try {
    return await packTrees(map, ppc, { sun, onProgress: (done) => note?.update?.({ pct: done / total, message: label(done) }) });
  } finally {
    note?.remove?.();
  }
}

/** Envoie les pages d'arbres ; renvoie le drapeau de scène du calque des arbres. */
async function uploadTrees(map, trees) {
  const upload = async (list, suffix, quality) => {
    // Pages encodées en même temps (le navigateur les répartit sur ses cœurs).
    return Promise.all(list.map(async (p, i) => {
      // Seule la partie remplie de la page est gardée.
      const h = Math.max(1, p.used);
      const c = makeCanvas(TREE_PAGE, h);
      c.getContext("2d").drawImage(p.color, 0, 0);
      const blob = await canvasBlob(c, "image/webp", quality);
      c.width = c.height = 0;
      return { color: await uploadImage(blob, "webp", map.name, `-${suffix}${i}`), w: TREE_PAGE, h };
    }));
  };
  // Ombres : posées dans la scène entre l'herbe et les arbres (plus dans l'image de fond).
  const [pages, shadowPages] = await Promise.all([upload(trees.pages, "arbres", 0.95), upload(trees.shadowPages, "ombres", 0.9)]);
  const shadows = { ppc: trees.shadowPpc, pages: shadowPages };
  // Drapeau compact : un modèle par dessin (morceaux en tableaux), chaque plante n'en garde
  // que la position, le numéro de modèle et sa rotation d'affichage.
  const r2 = (n) => Math.round(n * 100) / 100;
  const models = trees.models.map((m) => ({ ...m, pieces: m.pieces.map((q) => [q.page, q.u, q.v, q.w, q.h, q.ox, q.oy, q.ax, q.ay, q.lx, q.ly, q.hz, q.id]) }));
  const items = trees.items.map((t) => [r2(t.x), r2(t.y), t.m, t.spin || 0]);
  return { v: 4, wind: normalizeWind(map.wind), pages, shadows, models, items };
}

/**
 * De quoi peindre le fond d'une carte, en entier ou par portion : images d'assets intégrées, herbe
 * et eau figées, motifs des sols. Partagé par l'aperçu et les tuiles fines.
 * @returns {Promise<{resolve, missing:string[], water, layersAt:Function, render:(s:number, view:number[]|null, look:object)=>Promise<HTMLCanvasElement>}>}
 *   layersAt(s, view, groundPpc, { cast, paint }) : couches à « s » pixels par case ; render : les rend
 */
export async function backgroundPainter(map, { region = false, keepGrass = null, keepWater = null } = {}) {
  const { resolve, missing } = await inlineAssets(map);
  // L'herbe en traits, figée, est peinte par-dessus le rendu SVG : la même que le calque animé.
  const grassWind = normalizeWind(map.wind);
  const legacy = legacyGrass();
  const field = region ? null : (legacy ? bladeFieldLegacy : bladeField)(grassZone(map), grassWind);
  // L'eau, figée, aussi : la même que celle que le calque anime.
  const water = waterFlag(map);
  const waterField = water ? buildField(water) : null;
  // Herbe et eau figées : un seul contexte WebGL (brins et eau envoyés une fois) pour toutes les
  // bandes du fond en tuiles, au lieu d'un par bande.
  const waterSettings = water ? normalizeWater(water.water) : null;
  // Sols peints (litière, aiguilles) : leur tuile doit être prête avant le rendu.
  const biomeSoil = map.biome && BIOME_SOILS[map.biome.id];
  const grounds = TERRAINS.filter((t) => t.ground && (map.terrains[t.id]?.length || t.id === biomeSoil || (t.id === churnSoil(map.biome?.id) && map.paths.some((q) => q.trench)))).map((t) => t.ground);
  await Promise.all(grounds.map((g) => loadGroundTile(g)));
  // Sol, puis eau et herbe figées, puis chemins, objets et murs par-dessus. « view » : portion de
  // la carte (en cases) pour un fond découpé, rendue à « s » pixels par case.
  const layersAt = (s, view = null, groundPpc = undefined, { cast = true, paint = {} } = {}) => {
    const ox = view ? view[0] * s : 0, oy = view ? view[1] * s : 0;
    return [
      renderSVG(map, { scale: s, resolve, part: "ground", view, groundPpc, cast, ...paint }),
      (ctx) => { if (waterField) paintStillWater(ctx, waterField, waterSettings, s, { ox, oy, keep: keepWater }); },
      (ctx) => { if (field) (legacy ? paintStillGrassLegacy(ctx, field, grassWind, s, { ox, oy }) : paintStillGrass(ctx, field, grassWind, s, { ox, oy, keep: keepGrass })); },
      renderSVG(map, { scale: s, resolve, part: "top", treeArt: () => "", view, groundPpc, cast, ...paint }),
      (ctx) => { if (region) paintRegionTrees(ctx, map, s, { ox, oy }); }
    ];
  };
  const render = async (s, view, look) => {
    // Motif des sols peints aussi fin que la portion rendue.
    const groundPpc = s <= GROUND_PPC ? undefined : Math.min(512, Math.ceil(s / GROUND_PPC) * GROUND_PPC);
    if (groundPpc) await Promise.all(grounds.map((g) => loadGroundTile(g, groundPpc)));
    return rasterizeCanvas(layersAt(s, view, groundPpc, look));
  };
  return { resolve, missing, water, layersAt, render };
}

/**
 * @param {object} map
 * @param {{scene?:Scene|null, sourceId?:string}} [options]  scene : scène à mettre à jour, sinon une nouvelle est créée
 * @returns {Promise<{scene:Scene, created:boolean, reduced:boolean, missing:string[]}>}
 */
export async function exportMap(map, options = {}) {
  const keepGrass = {}, keepWater = {}, release = () => { releaseStillGrass(keepGrass); releaseStillWater(keepWater); };
  let out = null;
  try {
    out = await exportScene(map, options, keepGrass, keepWater);
  } finally {
    if (!out?.bake) release();
  }
  // Tuiles fines (Vellum) : cuites après coup, la scène s'ouvre sans les attendre. « tiles » : leur fin.
  const { bake, ...res } = out;
  if (bake) res.tiles = bake(res.scene).catch((error) => log("Tuiles fines non exportées", error)).finally(release);
  return res;
}

/** Tuiles en cours de cuisson, par carte : un nouvel export de la même carte arrête l'ancien. */
const baking = new Map();

async function exportScene(map, { scene = null, sourceId = null, full = false }, keepGrass, keepWater) {
  if (isEmpty(map)) throw new Error(game.i18n.localize("CADASTRE.Export.Empty"));

  // Scène d'une case entière (Atlas, une case y fait plus de 1,5 m) : tout dans une image plus
  // petite, ni calques animés (herbe, sols, eau, lucioles, arbres) ni tuiles fines, pour charger vite.
  // full : scène de case complète, rendue comme une carte ordinaire (herbe, eau, arbres animés).
  const region = !full && !!(map.scale && map.scale > 1.5);
  const { sceneWidth, sceneHeight, scale, reduced } = textureScale(map, region ? regionSide() : MAX_TEXTURE);
  const bg = await backgroundPainter(map, { region, keepGrass, keepWater });
  const { resolve, missing, water } = bg;
  // Arbres générés et leurs ombres : dans la scène, hors de l'image de fond.
  const trees = region ? { items: [] } : await exportTrees(map);
  // Ombres : la carte des hauteurs d'où la scène les tire selon l'heure du soleil (shade-layer.js).
  // Avant l'image : si elle manque, l'image garde ses ombres peintes.
  let shadeFlag = null, sources = {};
  if (!region) try {
    sources = await reliefSources(map, resolve);
    const rl = buildRelief(map, { detail: Math.min(2, fineFactor(map.width, map.height)), masks: sources.masks, shade: true });
    const { px, top, span } = shadePixels(rl, map.rooms);
    // La grille déborde un peu de la carte : c'est son étendue à elle qui compte (W / R).
    shadeFlag = { v: 2, src: await uploadPixels(px, rl, map.name, "-hauteurs"), width: rl.W / rl.R, height: rl.H / rl.R, maxHeight: MAX_HEIGHT, maxDepth: MAX_DEPTH, top, span };
  } catch (error) {
    log("Ombres du relief non exportées", error);
  }
  const cast = !shadeFlag;
  // Toits : posés par leur calque, qui les efface quand un jeton entre. Une scène de case les garde peints.
  // Flammes et fumées : par Ember s'il est actif, sinon peintes.
  const live = !region && !!emberApi(), roofs = region ? null : packRoofs(map, Math.min(150, map.gridSize * 1.5), { flames: !live });
  const paint = { roofs: region, flames: !live };
  const look = { cast, paint };
  const layersAt = (s, view = null, groundPpc = undefined) => bg.layersAt(s, view, groundPpc, look);
  const preview = await rasterizeCanvas(layersAt(scale));

  // Fond fin découpé en tuiles (Vellum) : seulement s'il apporte plus que le fond habituel.
  let fine = 100;
  try { fine = Number(game.settings.get(MODULE_ID, "backgroundPpc")) || 100; } catch { /* réglage absent */ }
  // Scène de case complète (une case y fait 20 m ou plus) : 300 px par case donneraient des
  // dizaines de milliers de tuiles pour un détail qu'on ne voit pas à cette échelle.
  if (map.scale && map.scale > 1.5) fine = Math.min(fine, REGION_FINE_PPC);
  let src, progressiveFlag = null;
  let bake = null;
  if (!region && vellumActive() && fine > scale * 1.2) {
    const key = `${slug(map.name)}-${sourceId ?? scene?.id ?? foundry.utils.randomID()}`;
    // Réexport partiel : empreinte de la carte comparée à celle du dernier export de la scène.
    const print = await rasterizeCanvas(layersAt(PRINT_PPC));
    const tiles = { version: TILES_VERSION, key, ppc: fine, width: map.width, height: map.height, print: fingerprint(print, map.width, map.height) };
    print.width = print.height = 0;
    const dirty = changedAreas(scene?.getFlag(MODULE_ID, "tiles"), tiles);
    log(dirty ? `Réexport partiel : ${dirty.count} case(s) changée(s)` : "Export complet des tuiles");
    // La scène est prête tout de suite avec le fond habituel ; les tuiles fines cuisent ensuite, et
    // Vellum les prend quand elles sont toutes envoyées.
    const { blob, ext } = await opaqueBlob(preview, 0.92, map.background);
    src = await uploadImage(blob, ext, map.name);
    bake = async (target) => {
      const token = {};
      baking.set(key, token);
      const label = (done, total) => game.i18n.format("CADASTRE.Export.Tiles", { done, total });
      const note = ui.notifications?.info?.(label(0, "…"), { progress: true });
      try {
        const out = await exportPyramid({
          map, ppc: fine, preview, previewScale: scale, key, dirty, background: map.background,
          render: (s, view) => bg.render(s, view, look),
          cancelled: () => baking.get(key) !== token,
          onProgress: (done, total) => note?.update?.({ pct: done / total, message: label(done, total) })
        });
        if (!out) return log("Tuiles abandonnées : la carte a été réexportée");
        log(`Tuiles : ${out.sent} envoyée(s), ${out.skipped} inchangée(s), ${out.failed} en échec`);
        // Une tuile manquante : le fond habituel reste, et le prochain export refait tout.
        if (out.failed || !target || !game.scenes?.get?.(target.id) && game.scenes?.get) return;
        await setBackground(target, out.src);
        await target.setFlag(MODULE_ID, "tiles", tiles);
      } finally {
        if (baking.get(key) === token) baking.delete(key);
        note?.remove?.();
        preview.width = preview.height = 0;
      }
    };
  } else if (region) {
    // Chargement progressif : fond flou minuscule, puis l'image nette en morceaux (progressive-layer.js).
    const cut = async (sx, sy, sw, sh, dw, dh, quality) => {
      const c = document.createElement("canvas");
      c.width = dw; c.height = dh;
      c.getContext("2d").drawImage(preview, sx, sy, sw, sh, 0, 0, dw, dh);
      const out = await opaqueBlob(c, quality, map.background);
      c.width = c.height = 0;
      return out;
    };
    const iw = preview.width, ih = preview.height, f = Math.min(1, LOW_SIDE / Math.max(iw, ih));
    const low = await cut(0, 0, iw, ih, Math.max(1, Math.round(iw * f)), Math.max(1, Math.round(ih * f)), 0.75);
    src = await uploadImage(low.blob, low.ext, map.name, "-flou");
    const grid = pieceGrid(iw, ih);
    const panel = progressPanel(game.i18n.localize("CADASTRE.Progressive.Saving"), grid);
    let pieces;
    try {
      pieces = await Promise.all(grid.map(async (p, i) => {
        const out = await cut(p.x, p.y, p.w, p.h, p.w, p.h, 0.88);
        const piece = { ...p, src: await uploadImage(out.blob, out.ext, map.name, `-m${i}`) };
        panel.mark(i);
        return piece;
      }));
    } catch (error) {
      panel.remove();
      throw error;
    }
    progressiveFlag = { v: 1, iw, ih, pieces };
  } else {
    const { blob, ext } = await opaqueBlob(preview, 0.92, map.background);
    src = await uploadImage(blob, ext, map.name);
  }
  if (!bake) preview.width = preview.height = 0;
  const treeFlag = trees.items.length ? await uploadTrees(map, trees) : null;
  const roofFlag = roofs ? await uploadRoofs(map, roofs) : null;
  // Relief : la carte de profondeur sur laquelle coulent les liquides (liquid-layer.js).
  let reliefFlag = null;
  if (!region) try {
    const F = fineFactor(map.width, map.height), rl = buildRelief(map, { detail: F, ...sources });
    reliefFlag = { v: 2, F, src: await uploadPixels(reliefPixels(rl), rl, map.name, "-relief"), W: rl.W, H: rl.H, width: map.width, height: map.height };
  } catch (error) {
    log("Relief non exporté", error);
  }

  const sceneData = {
    width: sceneWidth,
    height: sceneHeight,
    padding: 0,
    backgroundColor: map.background,
    // Table de figurines : une case = un pouce.
    // Échelle d'une scène de case entière (Atlas) : la distance d'une case, en mètres.
    grid: { size: map.gridSize, type: CONST.GRID_TYPES?.SQUARE ?? 1, ...(map.inches ? { distance: 1, units: "in" } : map.scale && map.scale !== 1.5 ? { distance: map.scale, units: "m" } : {}) }
  };

  let created = false;
  if (scene) {
    await scene.update(sceneData);
    const old = scene.walls.filter((w) => w.getFlag(MODULE_ID, "generated")).map((w) => w.id);
    if (old.length) await scene.deleteEmbeddedDocuments("Wall", old);
  } else {
    scene = await SceneCls().create({
      ...sceneData,
      name: map.name || game.i18n.localize("CADASTRE.Manager.Untitled"),
      navigation: false,
      flags: { [MODULE_ID]: { source: sourceId } }
    });
    created = true;
  }

  await setBackground(scene, src);
  const walls = buildWallData(map);
  if (walls.length) await scene.createEmbeddedDocuments("Wall", walls);
  // Foyers et chandelles : de vraies lumières ; un feu en plein air a déjà la sienne avec Ember.
  if (!region) await placeLights(scene, lightData(map, map.gridSize, { skip: (o) => live && o.flame && !o.indoor }));
  // Eau vivante : animée dans la scène par le calque du module (water-layer.js).
  if (water && !region) await scene.setFlag(MODULE_ID, "water", water);
  else if (scene.getFlag(MODULE_ID, "water")) await scene.unsetFlag(MODULE_ID, "water");
  // L'ancien courant (avant la 0.1.8) est remplacé par l'eau vivante.
  if (scene.getFlag(MODULE_ID, "currents")) await scene.unsetFlag(MODULE_ID, "currents");
  // Vent dans l'herbe : animé par le calque du module (wind-layer.js).
  const wind = region ? null : windFlag(map);
  if (wind) await scene.setFlag(MODULE_ID, "wind", wind);
  else if (scene.getFlag(MODULE_ID, "wind")) await scene.unsetFlag(MODULE_ID, "wind");
  // Sols naturels au vent : animés par leur calque (soil-layer.js).
  const soil = region ? null : soilFlag(map);
  if (soil) await scene.setFlag(MODULE_ID, "soil", soil);
  else if (scene.getFlag(MODULE_ID, "soil")) await scene.unsetFlag(MODULE_ID, "soil");
  // Arbres générés : animés par le calque du module (tree-layer.js).
  // Tuiles fines : posées à la fin de leur cuisson (exportMap).
  if (scene.getFlag(MODULE_ID, "tiles")) await scene.unsetFlag(MODULE_ID, "tiles");
  if (progressiveFlag) await scene.setFlag(MODULE_ID, "progressive", progressiveFlag);
  else if (scene.getFlag(MODULE_ID, "progressive")) await scene.unsetFlag(MODULE_ID, "progressive");
  if (shadeFlag) await scene.setFlag(MODULE_ID, "shade", shadeFlag);
  else if (scene.getFlag(MODULE_ID, "shade")) await scene.unsetFlag(MODULE_ID, "shade");
  if (reliefFlag) await scene.setFlag(MODULE_ID, "relief", reliefFlag);
  else if (scene.getFlag(MODULE_ID, "relief")) await scene.unsetFlag(MODULE_ID, "relief");
  if (treeFlag) await scene.setFlag(MODULE_ID, "trees", treeFlag);
  else if (scene.getFlag(MODULE_ID, "trees")) await scene.unsetFlag(MODULE_ID, "trees");
  if (roofFlag) await scene.setFlag(MODULE_ID, "roofs", roofFlag);
  else if (scene.getFlag(MODULE_ID, "roofs")) await scene.unsetFlag(MODULE_ID, "roofs");
  // Lucioles du marais : animées par leur calque (firefly-layer.js).
  // Avec Ember actif, ce sont ses lucioles (preset « fireflies ») qui sont posées.
  const flies = region ? null : fireflySpots(map);
  const ember = await emberEmitters(scene, flies, live ? emberSpots(map) : [], map.gridSize);
  if (flies && !ember) await scene.setFlag(MODULE_ID, "fireflies", { v: 1, pts: flies });
  else if (scene.getFlag(MODULE_ID, "fireflies")) await scene.unsetFlag(MODULE_ID, "fireflies");
  await refreshThumbnail(scene);
  return { scene, created, reduced, missing, bake };
}

/** Envoie les pages de toits ; renvoie le drapeau de scène de leur calque. */
async function uploadRoofs(map, { ppc, pages, items }) {
  const src = await Promise.all(pages.map(async (page, i) => {
    const c = await rasterizeCanvas(page.svg), blob = await canvasBlob(c, "image/webp", 0.92);
    c.width = c.height = 0;
    return uploadImage(blob, "webp", map.name, `-toits${i}`);
  }));
  return { v: 1, ppc, pages: src, items };
}

/** Envoie une carte du relief (pixels calculés) en PNG, sans perte. */
async function uploadPixels(px, { W, H }, name, suffix) {
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  c.getContext("2d").putImageData(new ImageData(px, W, H), 0, 0);
  const blob = await new Promise((done) => c.toBlob(done, "image/png"));
  c.width = c.height = 0;
  return uploadImage(blob, "png", name, suffix);
}

/** Pixels d'une image, réduite à n × n. null : illisible. */
async function squarePixels(src, n, fit = false) {
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true });
    c.width = c.height = n;
    // fit = [w, h] : image d'objet, centrée sans déformation dans son rectangle étiré au carré.
    const w = fit ? img.naturalWidth / fit[0] : 1, h = fit ? img.naturalHeight / fit[1] : 1, k = n / Math.max(w, h);
    g.drawImage(img, (n - w * k) / 2, (n - h * k) / 2, w * k, h * k);
    const px = g.getImageData(0, 0, n, n).data;
    c.width = c.height = 0;
    return px;
  } catch (error) {
    log("Image illisible pour le relief", error);
    return null;
  }
}

/** Ce que le relief lit dans les images : grain des sols peints, silhouettes des objets de la bibliothèque. */
export async function reliefSources(map, resolve) {
  const grain = new Map(), masks = new Map(), n = 384;
  const churn = (map.paths ?? []).some((q) => q.trench) ? churnSoil(map.biome?.id) : null, base = map.biome && BIOME_SOILS[map.biome.id];
  await Promise.all(TERRAINS.filter((t) => GRAIN[t.id] && t.ground && (map.terrains?.[t.id]?.length || t.id === base || t.id === churn || map.paths?.some((q) => q.terrain === t.id || q.edge === t.id))).map(async (t) => {
    const uri = await loadGroundTile(t.ground), px = uri && await squarePixels(uri, n);
    if (px) grain.set(t.id, grainOf(px, n, t.w));
  }));
  await Promise.all([...new Set((map.props ?? []).map((p) => p.type).filter(isAssetKey))].map(async (type) => {
    const def = map.assets?.[type.slice(6)], px = def?.src && await squarePixels(resolve(def.src), 96, [def.w, def.h]);
    if (px) masks.set(type, maskOf(px, 96));
  }));
  return { grain, masks };
}

/** Lumières posées par Cadastre : celles d'un export précédent sont remplacées, celles du MJ restent. */
async function placeLights(scene, list) {
  try {
    const old = (scene.lights ?? []).filter((l) => l.getFlag(MODULE_ID, "generated")).map((l) => l.id);
    if (old.length) await scene.deleteEmbeddedDocuments("AmbientLight", old);
    if (!list.length) return;
    // Portées en unités de la scène (mètres ou pieds par case).
    const unit = scene.grid?.distance || 1, ox = scene.dimensions?.sceneX ?? 0, oy = scene.dimensions?.sceneY ?? 0;
    await scene.createEmbeddedDocuments("AmbientLight", list.map((l) => ({ ...l, x: l.x + ox, y: l.y + oy, config: { ...l.config, dim: l.config.dim * unit, bright: l.config.bright * unit }, flags: { [MODULE_ID]: { generated: true } } })));
  } catch (error) {
    log("Lumières non posées", error);
  }
}

/** L'API du module Ember, s'il est actif. */
function emberApi() {
  const m = game.modules.get("ember-particles");
  return m?.active && m.api?.createEmitter ? m.api : null;
}

/**
 * Émetteurs d'Ember (module ember-particles), s'il est actif : des lucioles là où celles du marais se
 * regroupent, et les feux et fumées de la carte (emberSpots). Ceux d'un export précédent (marqués
 * cadastre) sont remplacés. Une lumière Foundry pour les feux, pas pour les lucioles.
 * @returns {Promise<boolean>}  true : Ember s'en charge
 */
async function emberEmitters(scene, flies, fires, size) {
  const api = emberApi();
  if (!api) return false;
  try {
    const old = Object.entries(api.getEmitters(scene) ?? {}).filter(([, e]) => e?.cadastre).map(([id, e]) => e.id ?? id);
    for (const id of old) await api.deleteEmitter(id, scene);
    const ox = scene.dimensions?.sceneX ?? 0, oy = scene.dimensions?.sceneY ?? 0, px = (o) => ({ x: Math.round(ox + o.x * size), y: Math.round(oy + o.y * size) });
    // walls : non, sinon les murs de la maison enfermeraient les flammes de son toit.
    for (const o of fires) await api.createEmitter({ ...o, ...px(o), cadastre: true, walls: false, tokens: false, blowout: false }, scene);
    // Lucioles, par carrés de 7 cases : un émetteur au centre de chaque groupe d'au moins 3.
    const cells = new Map();
    for (const [x, y] of flies ?? []) {
      const k = `${Math.floor(x / 7)},${Math.floor(y / 7)}`, c = cells.get(k) ?? { x: 0, y: 0, n: 0 };
      c.x += x; c.y += y; c.n++;
      cells.set(k, c);
    }
    for (const c of cells.values()) {
      if (c.n < 3) continue;
      await api.createEmitter({
        preset: "fireflies", label: "Cadastre — lucioles", cadastre: true, ...px({ x: c.x / c.n, y: c.y / c.n }),
        radius: 2.6, density: Math.min(1.6, 0.6 + c.n / 12), light: "off"
      }, scene);
    }
    return true;
  } catch (error) {
    log("Effets d'Ember non posés", error);
    return false;
  }
}
