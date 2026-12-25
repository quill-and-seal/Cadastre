/**
 * Banc d'essai des agglomérations hors de Foundry : génère une carte (graine fixe), la rend avec son
 * herbe et ses arbres, comme à l'export.
 *   node tools/town-lab.mjs <dossier> '<json>'
 * json : { kind, seed, state, enclosure, biome, ppc, view: [x, y, w, h] | "tout", w, h, at: [x, y], port (cadrer le quai), near (cadrer le premier objet de ce type), name, roofs }
 * kind « biome » avec biome, mw, mh (taille de la carte) et path : une étendue sauvage et son sentier.
 * Une liste de json rend plusieurs images. PLAYWRIGHT_FROM : où trouver playwright.
 */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, extname } from "node:path";

const root = new URL("..", import.meta.url).pathname, [out = ".", arg = "{}"] = process.argv.slice(2);
const TYPES = { ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".html": "text/html" };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(req.url.split("?")[0]);
  if (path === "/") { res.setHeader("content-type", "text/html"); return res.end("<!doctype html><meta charset=utf-8><body>"); }
  try { const body = await readFile(join(root, path)); res.setHeader("content-type", TYPES[extname(path)] ?? "application/octet-stream"); res.end(body); } catch { res.statusCode = 404; res.end(); }
}).listen(0);
await new Promise((ok) => server.once("listening", ok));

const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url)("playwright");
const browser = await chromium.launch(), page = await browser.newPage();
page.setDefaultTimeout(600000);
page.on("console", (m) => console.log(m.text()));
page.on("pageerror", (e) => console.log("ERREUR", e.stack));
await page.goto(`http://localhost:${server.address().port}/`);
for (const job of [JSON.parse(arg)].flat()) {
  const uri = await page.evaluate(async (o) => {
    const I = (p) => import(`/scripts/${p}`), t0 = performance.now(), ms = () => Math.round(performance.now() - t0);
    const { mulberry32, TERRAINS, BIOME_SOILS } = await I("catalog.js"), M = await I("model.js"), { generateSettlement } = await I("town.js"), { renderSVG } = await I("render.js"), { rasterizeCanvas } = await I("export.js");
    const { TREE_BY_TYPE, treeRadius } = await I("trees.js"), { treeSprites } = await I("tree-sprites.js"), { loadGroundTile } = await I("ground-tiles.js");
    const { grassZone, normalizeWind } = await I("wind.js"), { bladeField } = await I("grass.js"), { paintStillGrass } = await I("grass-gl.js");
    const { waterFlag, buildField, normalizeWater } = await I("water.js"), { paintStillWater } = await I("water-gl.js");
    const map = M.createMap({ name: "Banc", width: 40, height: 40 });
    // kind « biome » : une étendue sauvage, traversée par un sentier.
    const wild = () => {
      const rand = mulberry32(o.seed ?? 1), W = o.mw ?? 40, H = o.mh ?? 40;
      M.resizeMap(map, W, H);
      if (o.path !== false) M.addPath(map, [0, 0.25, 0.5, 0.75, 1].map((t, k) => ({ x: W * (0.5 + 0.06 * Math.sin(k * 2.1)), y: H * t })), { width: 2.4, terrain: "dirt" });
      applyBiome(map, o.biome, rand, { density: o.density ?? 1 });
      return { houses: 0 };
    };
    const { applyBiome } = await I("biomes.js");
    const res = o.kind === "biome" ? wild() : generateSettlement(map, mulberry32(o.seed ?? 1), { kind: "village", ...o, size: o.size ?? 1 });
    const t1 = ms(), ppc = o.ppc ?? 60, full = M.normalizeMap(JSON.parse(JSON.stringify(map)));
    if (o.port && map.finish?.coping) { const g = map.finish.coping[0].guide[1]; res.centre = g; }
    const seen = o.near && map.props.find((p) => p.type === o.near);
    if (seen) res.centre = [seen.x, seen.y];
    const vw = Math.min(map.width, o.w ?? 30), vh = Math.min(map.height, o.h ?? 20), at = o.at ?? (res.centre ? res.centre : [map.width / 2, map.height / 2]);
    const view = Array.isArray(o.view) ? o.view : o.view === "tout" ? [0, 0, map.width, map.height] : [Math.max(0, Math.min(map.width - vw, at[0] - vw / 2)), Math.max(0, Math.min(map.height - vh, at[1] - vh / 2)), vw, vh].map((n) => Math.round(n * 100) / 100);
    await Promise.all(TERRAINS.filter((t) => t.ground && (map.terrains[t.id]?.length || t.id === BIOME_SOILS[map.biome?.id])).map((t) => loadGroundTile(t.ground)));
    const arts = new Map(), tp = Math.max(24, Math.min(160, ppc));
    await Promise.all(map.props.map(async (p) => {
      const def = TREE_BY_TYPE.get(p.type), r = def?.proc && treeRadius(def, p.k);
      if (!r || p.x + r + 3 < view[0] || p.y + r + 3 < view[1] || p.x - r > view[0] + view[2] || p.y - r > view[1] + view[3]) return;
      const g = await treeSprites.get({ kind: def.proc, seed: p.s ?? 0, radius: r, rotation: def.spin ? 0 : p.a, ppc: tp, detail: ppc < 40 ? 0.4 : 1, preview: true, sun: 1.8 });
      g.url ??= await new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(g.blob); });
      arts.set(p.id, `<image href="${g.url}" x="${-g.half / tp}" y="${-g.half / tp}" width="${g.shadowW / tp}" height="${g.shadowH / tp}"${def.spin ? ` transform="rotate(${p.a})"` : ""}/>`);
    }));
    const t2 = ms(), wind = normalizeWind(map.wind), zone = grassZone(map), field = zone && bladeField(zone, wind), off = { ox: view[0] * ppc, oy: view[1] * ppc };
    const base = { scale: ppc, view }, ground = renderSVG(map, { ...base, part: "ground" }), top = renderSVG(map, { ...base, part: "top", treeArt: (p) => arts.get(p.id) ?? "", roofs: o.roofs !== false });
    const t3 = ms(), c = await rasterizeCanvas([ground, (ctx) => { const w = waterFlag(map); if (w) paintStillWater(ctx, buildField(w), normalizeWater(w.water), ppc, off); }, (ctx) => { if (field) paintStillGrass(ctx, field, wind, ppc, off); }, top]);
    console.log(`${o.name ?? o.kind} ${map.width}×${map.height}, ${res.houses} maisons ; génération ${t1} ms, plantes ${t2 - t1}, svg ${t3 - t2} (${Math.round((ground.length + top.length) / 1e5) / 10} Mo), image ${ms() - t3} ; relu à l'identique : ${JSON.stringify(full) === JSON.stringify(M.normalizeMap(full))}`);
    return c.toDataURL("image/jpeg", 0.92);
  }, job);
  writeFileSync(join(out, `${job.name ?? job.kind ?? "village"}.jpg`), Buffer.from(uri.split(",")[1], "base64"));
}
await browser.close();
server.close();
