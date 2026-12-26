/**
 * Banc d'essai de l'export hors de Foundry : le vrai exportMap, sur un Foundry factice, puis la scène
 * recomposée avec PixiJS, les ombres du soleil et le calque des toits, un jeton dehors puis dedans.
 *   node tools/scene-lab.mjs <dossier> <pixi-legacy.min.js> '{"kind":"village","seed":3,"state":"attacked","ember":true}'
 * PLAYWRIGHT_FROM : où trouver playwright.
 */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, extname } from "node:path";

const root = new URL("..", import.meta.url).pathname, [out, pixi, arg = "{}"] = process.argv.slice(2), o = JSON.parse(arg);
const TYPES = { ".js": "text/javascript", ".json": "application/json" };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(req.url.split("?")[0]);
  if (path === "/") { res.setHeader("content-type", "text/html"); return res.end("<!doctype html><meta charset=utf-8><body style='margin:0'><script src=/pixi.js></script>"); }
  try { const body = await readFile(path === "/pixi.js" ? pixi : join(root, path)); res.setHeader("content-type", TYPES[extname(path)] ?? "application/octet-stream"); res.end(body); } catch { res.statusCode = 404; res.end(); }
}).listen(0);
await new Promise((ok) => server.once("listening", ok));

const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url)("playwright");
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
page.setDefaultTimeout(600000);
page.on("console", (m) => console.log(m.text()));
page.on("pageerror", (e) => console.log("ERREUR", e.stack));
await page.goto(`http://localhost:${server.address().port}/`);
await page.evaluate(async (o) => {
  const T0 = performance.now(), files = new Map(), emitters = {}, hooks = {};
  const flags = {}, scene = {
    id: "s", name: "Banc", dimensions: { sceneX: 0, sceneY: 0 }, walls: [], lights: [], grid: { distance: 1.5 }, flags,
    getFlag: (m, k) => flags[k], setFlag: async (m, k, v) => { flags[k] = JSON.parse(JSON.stringify(v)); }, unsetFlag: async (m, k) => { delete flags[k]; },
    update: async (d) => Object.assign(scene, d), createEmbeddedDocuments: async (t, d) => { (t === "AmbientLight" ? scene.lights : scene.walls).push(...d.map((w) => ({ ...w, getFlag: () => true }))); }, deleteEmbeddedDocuments: async (t) => { (t === "AmbientLight" ? scene.lights : scene.walls).length = 0; }, createThumbnail: async () => null
  };
  let n = 0;
  const api = { getEmitters: () => emitters, createEmitter: async (d) => { emitters[++n] = d; }, deleteEmitter: async (id) => { delete emitters[id]; } };
  class Picker { static createDirectory() {} static upload(a, dir, file) { const path = `${dir}/${file.name}`; files.set(path, file); console.log(`${Math.round(performance.now() - T0)} ms  ${file.name.replace(/-\d+\./, ".")}  ${Math.round(file.size / 1e5) / 10} Mo`); return { path }; } }
  Object.assign(globalThis, {
    Hooks: { on: (k, f) => (hooks[k] ??= []).push(f), once() {}, callAll: (k, ...a) => hooks[k]?.forEach((f) => f(...a)) },
    CONST: { GRID_TYPES: { SQUARE: 1 } }, CONFIG: { Scene: { documentClass: { create: async (d) => Object.assign(scene, { width: d.width, height: d.height }) } } }, ui: {}, FilePicker: Picker,
    foundry: { utils: { randomID: () => "x", hasProperty: () => true }, applications: { apps: { FilePicker: Object.assign(Picker, { implementation: Picker }) } } },
    game: { world: { id: "w" }, user: { isGM: false }, i18n: { localize: (k) => k, format: (k) => k }, settings: { get: () => undefined, register() {} }, modules: { get: (id) => (o.ember && id === "ember-particles" ? { active: true, api } : undefined) } }
  });
  const I = (p) => import(`/scripts/${p}`), { mulberry32 } = await I("catalog.js"), M = await I("model.js"), { generateSettlement } = await I("town.js"), { exportMap } = await I("export.js");
  const { registerRoofs } = await I("roof-layer.js"), { registerShade } = await I("shade-layer.js");
  const map = M.createMap({ name: "Banc", width: 40, height: 40 });
  // kind « biome » : une étendue sauvage et son sentier ; seul l'export est mesuré.
  const wild = async () => {
    const rand = mulberry32(o.seed ?? 1), W = o.mw ?? 40, H = o.mh ?? 40;
    M.resizeMap(map, W, H);
    M.addPath(map, [0, 0.5, 1].map((t, k) => ({ x: W * (0.5 + 0.06 * Math.sin(k * 2.1)), y: H * t })), { width: 2.4, terrain: "dirt" });
    (await I("biomes.js")).applyBiome(map, o.biome, rand);
    return { houses: 0 };
  };
  const res = o.kind === "biome" ? await wild() : generateSettlement(map, mulberry32(o.seed ?? 1), { kind: "village", size: 1, ...o });
  if (o.grid) map.gridSize = o.grid;
  let t = performance.now();
  await exportMap(map);
  const first = Math.round(performance.now() - t), count = Object.keys(emitters).length;
  if (o.again) await exportMap(map, { scene });
  console.log(`export ${map.width}×${map.height}, ${res.houses} maisons : ${first} ms`);
  if (o.kind === "biome") return console.log(`${flags.trees?.items.length} plantes, ${flags.trees?.models.length} dessins, ${flags.trees?.pages.length} page(s) à ${flags.trees?.ppc} px/case ; ${Object.keys(flags).join(", ")}`);
  console.log(`toits ${flags.roofs?.items.length} sur ${flags.roofs?.pages.length} page(s) à ${flags.roofs?.ppc} px/case, drapeau ${Math.round(JSON.stringify(flags.roofs ?? "").length / 1000)} ko ; émetteurs ${count}, puis ${Object.keys(emitters).length} au réexport (${Object.values(emitters).filter((e) => e.preset === "bonfire").length} feux) ; lumières ${scene.lights.length} ; murs bas ${scene.walls.filter((w) => w.sight === 0).length}`);

  // La scène, telle que Foundry la montre : fond, jeton, toits.
  const tex = async (path) => PIXI.Texture.from(await createImageBitmap(files.get(path)));
  const app = new PIXI.Application({ width: 1200, height: 800, preserveDrawingBuffer: true, background: 0 });
  document.body.append(app.view);
  const primary = new PIXI.Container(), S = map.gridSize;
  app.stage.addChild(primary);
  const bg = new PIXI.Sprite(await tex(scene["background.src"])), token = new PIXI.Graphics();
  bg.width = map.width * S; bg.height = map.height * S;
  token.beginFill(0x3f7fd0).lineStyle(8, 0xffffff).drawCircle(0, 0, S * 0.42);
  primary.addChild(bg, token);
  const roof = flags.roofs.items.map((q) => ({ q, d: Math.hypot(q.x - res.centre[0], q.y - res.centre[1]) })).filter(({ q }) => q.w > 300).sort((a, b) => a.d - b.d)[0].q;
  const c = [0, 1].map((k) => (Math.min(...roof.ring.map((p) => p[k])) + Math.max(...roof.ring.map((p) => p[k]))) / 2), k = 1200 / ((o.view ?? 26) * S);
  app.stage.scale.set(k);
  app.stage.position.set(600 - c[0] * S * k, 400 - c[1] * S * k);
  const me = { center: { x: 0, y: 0 }, isOwner: true, controlled: false };
  const sight = new PIXI.Graphics();
  globalThis.foundry.canvas = { loadTexture: tex };
  globalThis.canvas = { scene, app, primary, stage: app.stage, ready: true, dimensions: { size: S, sceneX: 0, sceneY: 0, sceneWidth: map.width * S, sceneHeight: map.height * S }, tokens: { placeables: [me] }, effects: { visionSources: { size: 1 } }, visibility: { vision: { sight }, testVisibility: () => true } };
  globalThis.move = (inside) => { const y = inside ? c[1] : Math.max(...roof.ring.map((p) => p[1])) + 1.2; me.center = { x: c[0] * S, y: y * S }; token.position.set(c[0] * S, y * S); };
  move(false);
  registerShade(); // avant les toits : les ombres sont dessous
  registerRoofs();
  Hooks.callAll("canvasReady");
  globalThis.report = () => console.log(`toits visibles ${primary.children.at(-1).children.filter((s) => s.alpha > 0).length}, contours ajoutés à la vue ${sight.children[0]?.geometry.graphicsData.length}`);
}, o);
for (const [inside, name] of o.kind === "biome" ? [] : [[false, "dehors"], [true, "dedans"]]) {
  await page.evaluate((v) => globalThis.move(v), inside);
  await page.waitForTimeout(2500);
  await page.evaluate(() => globalThis.report());
  writeFileSync(join(out, `${o.name ?? "scene"}-${name}.jpg`), await page.screenshot({ type: "jpeg", quality: 90 }));
}
await browser.close();
server.close();
