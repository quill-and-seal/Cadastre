/**
 * Banc d'essai des plantes : une planche de dessins, chacun à sa taille, sur un fond neutre.
 * node tools/plant-lab.mjs <image.jpg> '[["roots",2.5],["vine",3]]' [pixels par case] [graines]
 */
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url)("playwright");
const root = join(dirname(fileURLToPath(import.meta.url)), ".."), [out, list, ppc = "100", seeds = "3"] = process.argv.slice(2);
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(req.url.split("?")[0])).replace(/^(\.\.[/\\])+/, "");
  if (path === "/") { res.setHeader("content-type", "text/html"); res.end("<!doctype html>"); return; }
  try { res.setHeader("content-type", { ".js": "text/javascript", ".json": "application/json" }[extname(path)] ?? "application/octet-stream"); res.end(readFileSync(join(root, path))); } catch { res.statusCode = 404; res.end(); }
}).listen(0);
const browser = await chromium.launch(), page = await browser.newPage();
page.on("pageerror", (e) => console.log(e.stack));
await page.goto(`http://localhost:${server.address().port}/`);
const uri = await page.evaluate(async ([list, ppc, seeds]) => {
  const { buildTree } = await import("/scripts/tree-gen.js"), { paintTree, previewImage } = await import("/scripts/tree-paint.js");
  const rows = list.map(([kind, r]) => Array.from({ length: seeds }, (_, s) => { const t = performance.now(), img = previewImage(paintTree(buildTree(kind, s, r), ppc, { wind: false, sun: 1 })); console.log(kind, s, Math.round(performance.now() - t)); return img; }));
  const W = Math.max(...rows.map((q) => q.reduce((a, i) => a + i.width, 0))), H = rows.reduce((a, q) => a + Math.max(...q.map((i) => i.height)), 0);
  const c = document.createElement("canvas"), x = c.getContext("2d"); c.width = W; c.height = H; x.fillStyle = "#7a5c40"; x.fillRect(0, 0, W, H);
  let y = 0; for (const q of rows) { let u = 0; for (const i of q) { x.drawImage(i, u, y); u += i.width; } y += Math.max(...q.map((i) => i.height)); }
  return c.toDataURL("image/jpeg", 0.92);
}, [JSON.parse(list), Number(ppc), Number(seeds)]);
writeFileSync(out, Buffer.from(uri.split(",")[1], "base64"));
await browser.close(); server.close();
