import { test } from "node:test";
import assert from "node:assert/strict";
import { createMap, addProp, addPath, addWall } from "../scripts/model.js";
import { applyBiome } from "../scripts/biomes.js";
import { mulberry32, PROPS } from "../scripts/catalog.js";
import { depthShapes, stampSVG, pathPoints, matrixOf } from "../scripts/depth-svg.js";
import { MAT, buildRelief, coarsen, fineFactor, emptyRelief, raiseWall, heightAt, matAt, grainOf, maskOf, detailPixels, reliefPixels, reliefFromPixels, shadePixels } from "../scripts/relief.js";
import { MAX_HEIGHT, MAX_DEPTH } from "../scripts/height-export.js";
import { renderSVG } from "../scripts/render.js";
import { Liquid, STEP, eventMarks, MARK } from "../scripts/liquid.js";
import { Ground } from "../scripts/mud.js";

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);

test("dessin → relief : transformations, tracés, dessus plats, bombés, rainures", () => {
  const m = matrixOf("translate(2 1) rotate(90) scale(2)");
  near(m[0], 0); near(m[1], 2); near(m[4], 2);
  assert.deepEqual(pathPoints("M1 1h2v-.5l-1 0Z")[0], { pts: [[1, 1], [3, 1], [3, 0.5], [2, 0.5]], closed: true });
  const [s] = depthShapes(`<g transform="scale(2)"><g transform="translate(1 0)"><rect data-z="0.5~0.1" x="0" y="0" width="1" height="1" fill="#000"/></g></g><rect x="0" y="0" width="9" height="9"/>`);
  assert.deepEqual(s.parts[0].pts, [[2, 0], [4, 0], [4, 2], [2, 2]]);
  assert.equal(s.z, 1);
  const rl = stampSVG(emptyRelief(4, 4, MAT.EARTH, 4), `<rect data-z="0.4" data-m="wood" x="1" y="1" width="2" height="2"/><path data-z="+-0.1" d="M1 2h2" fill="none" stroke="#000" stroke-width="0.2"/>`, { mats: { wood: MAT.WOOD } });
  near(heightAt(rl, 1.5, 1.5), 0.4); near(heightAt(rl, 2, 2.01), 0.3); near(heightAt(rl, 0.5, 0.5), 0);
  assert.equal(matAt(rl, 1.5, 1.5), MAT.WOOD);
});

test("chaque objet du catalogue a un relief", () => {
  for (const p of PROPS) {
    const flat = createMap({ width: 10, height: 10 }), map = createMap({ width: 10, height: 10 });
    addProp(map, p.id, 5, 5, 0, 1, 3);
    const a = buildRelief(flat, { detail: 4 }), b = buildRelief(map, { detail: 4 });
    assert.ok(b.h.some((v, i) => Math.abs(v - a.h[i]) > 0.02), p.id);
  }
});

test("relief fin : planches et sacs d'une tranchée, joints des pavés, caisse à sa hauteur", () => {
  const map = createMap({ width: 24, height: 24 });
  map.terrains.cobble = [[0, 0, 24, 0, 24, 8, 0, 8]];
  addPath(map, [{ x: 0, y: 16 }, { x: 24, y: 16 }], { width: 2.6, style: "trench" });
  addProp(map, "crate", 4, 4, 0, 1, 1);
  const rl = buildRelief(map, { detail: 4 });
  near(heightAt(rl, 4.1, 3.85), 0.45, 0.06);
  const line = (y, x0, x1) => Array.from({ length: 400 }, (_, k) => heightAt(rl, x0 + ((x1 - x0) * k) / 400, y)), spread = (l) => Math.max(...l) - Math.min(...l);
  assert.ok(spread(line(6.5, 10, 14)) > 0.02, "joints");
  assert.ok(line(16, 2, 22).some((v) => v > -1.12) && line(16, 2, 22).some((v) => v < -1.18), "caillebotis au-dessus de la boue");
  assert.ok(line(14.5, 2, 22).filter((v) => v > 0.25).length > 100, "sacs au bord");
});

test("relief du calcul : un mur et une fente restent, l'image fine rend les hauteurs", () => {
  const F = fineFactor(20, 20), rl = emptyRelief(20, 20, MAT.STONE, F);
  assert.equal(F, 4);
  assert.equal(fineFactor(300, 300), 2);
  raiseWall(rl, [[2, 3], [17, 14]]);
  const c = coarsen(rl, F);
  assert.equal(c.W, 240);
  const l = new Liquid(c, "water");
  l.pour(10, 7, 3, 2);
  for (let t = 0; t < 20; t += STEP) l.step(t);
  const side = (i) => ((i % c.W) / c.R - 2) * 11 - (Math.floor(i / c.W) / c.R - 3) * 15 > 0;
  const kept = side(Math.floor(7 * c.R) * c.W + Math.floor(10 * c.R));
  assert.ok(l.amt.every((v, i) => !v || c.h[i] > 1 || side(i) === kept), "rien ne traverse");
  const back = reliefFromPixels(reliefPixels(rl), { v: 2, F, W: rl.W, H: rl.H, width: 20, height: 20 });
  near(back.R, rl.R);
  assert.ok(back.h.every((v, i) => Math.abs(v - rl.h[i]) < 1.1e-3));
  assert.equal(detailPixels(rl, c)[0], 128);
});

test("grain des sols peints et silhouettes d'images", () => {
  const n = 64, px = new Uint8ClampedArray(n * n * 4).fill(255);
  for (let i = 0; i < n * n; i++) if (i % n % 16 < 3) px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = 30;
  const g = grainOf(px, n, 4);
  assert.ok(g.v[n * 10 + 1] < -0.3 && g.v[n * 10 + 5] > 0.2);
  for (let i = 0; i < n * n; i++) px[i * 4 + 3] = Math.hypot((i % n) - 32, Math.floor(i / n) - 32) < 20 ? 255 : 0;
  const m = maskOf(px, n);
  assert.equal(m.d[0], 0);
  near(m.d[32 * n + 32], 20 / 64, 0.03);
});

const wetted = (mat, id = "water", q = 3) => {
  const rl = emptyRelief(10, 10, mat), g = new Ground(rl, { dry: 100 }), l = new Liquid(rl, id, { dry: 100 });
  l.pour(5, 5, q, 4);
  for (let t = 0; t < 25; t += STEP) { l.step(t); if (Math.round(t / STEP) % 5 === 0) g.soak([l], STEP * 5); }
  return { rl, g, l };
};

test("boue : la terre et l'herbe trempées en deviennent, pas la pierre, le sable ni l'huile", () => {
  for (const mat of [MAT.EARTH, MAT.GRASS]) { const { rl, g } = wetted(mat); assert.ok(g.muddy(5, 5) > 0.5); assert.equal(matAt(rl, 5, 5), MAT.MUD); assert.equal(g.muddy(1, 1), 0); }
  assert.ok(wetted(MAT.EARTH, "blood").g.muddy(5, 5) > 0.35, "le sang aussi");
  for (const [mat, id] of [[MAT.STONE, "water"], [MAT.SAND, "water"], [MAT.EARTH, "oil"]]) assert.equal(wetted(mat, id).g.muddy(5, 5), 0);
});

test("boue : elle sèche, redevient terre et garde ses ornières", () => {
  const { rl, g, l } = wetted(MAT.EARTH), h0 = heightAt(rl, 5, 5);
  g.tread([[4, 5], [6, 5]], 0.5);
  assert.ok(heightAt(rl, 5, 5) < h0 - 0.01);
  l.evaporate(1e4);
  g.soak([l], 1e4, Infinity);
  assert.equal(g.muddy(5, 5), 0);
  assert.equal(matAt(rl, 5, 5), MAT.EARTH);
  assert.ok(g.mud[5 * rl.R * rl.W + 5 * rl.R] > 0.45 && heightAt(rl, 5, 5) < h0 - 0.01);
});

test("corps traîné : sillon selon le sol, rien sur la pierre, nettoyage exact", () => {
  const depth = {};
  for (const mat of Object.values(MAT)) {
    const rl = emptyRelief(8, 4, mat), g = new Ground(rl);
    g.drag([[1, 2], [7, 2]], 0.5);
    depth[mat] = -heightAt(rl, 4, 2);
    if (depth[mat] > 0) assert.ok(rl.h.some((v) => v > 0), "bourrelets");
    g.clean();
    assert.ok(rl.h.every((v) => Math.abs(v) < 1e-6));
  }
  assert.ok(depth[MAT.SNOW] > depth[MAT.SAND] && depth[MAT.SAND] > depth[MAT.EARTH] && depth[MAT.EARTH] > 0);
  assert.ok(depth[MAT.STONE] === 0 && depth[MAT.WATER] === 0);
  // Un liquide suit le sillon.
  const rl = emptyRelief(8, 4, MAT.EARTH); new Ground(rl).drag([[1, 2], [7, 2]], 0.5);
  const l = new Liquid(rl, "water"); l.pour(3, 2, 1.2, 3);
  for (let t = 0; t < 10; t += STEP) l.step(t);
  let along = 0, across = 0;
  l.amt.forEach((v, i) => { if (v + l.stain[i] > 0.1) { along = Math.max(along, Math.abs((i % rl.W) / rl.R - 3)); across = Math.max(across, Math.abs(Math.floor(i / rl.W) / rl.R - 2)); } });
  assert.ok(along > across * 1.5, `${along} ${across}`);
});

test("pas dans la boue : empreintes enfoncées sur tout le trajet", () => {
  const marks = eventMarks({ k: "walk", pts: [[1, 1], [9, 1]], r: 0.5, v: 6, s: 4 }, emptyRelief(10, 2));
  assert.ok(marks.length > 15 && marks.every((m) => m.type === MARK.PRINT));
});

test("carte de guerre et canyon : relief fin sans valeur folle", () => {
  for (const [id, war] of [["taiga", { layout: "ruins" }], ["canyonrock", null]]) {
    const map = createMap({ width: 30, height: 30 });
    applyBiome(map, id, mulberry32(4), { war });
    addWall(map, [{ x: 1, y: 1 }, { x: 6, y: 1 }]);
    const rl = buildRelief(map, { detail: 2 });
    assert.ok(rl.h.every((v) => v > -3 && v < 4));
  }
});

test("ombres : hauteurs et creux lus par la carte graphique, sans arbres ni fond de l'eau", () => {
  const map = createMap({ width: 24, height: 24 });
  map.terrains.water = [[0, 0, 24, 0, 24, 6, 0, 6]];
  map.rooms = [[16, 8, 22, 8, 22, 12, 16, 12]];
  addPath(map, [{ x: 0, y: 18 }, { x: 24, y: 18 }], { width: 2.6, style: "trench" });
  addProp(map, "tree-oak", 6, 10, 0, 1, 1);
  addProp(map, "crate", 12, 10, 0, 1, 1);
  const rl = buildRelief(map, { detail: 2, shade: true }), { px, top, span } = shadePixels(rl, map.rooms);
  const at = (x, y) => { const i = (Math.floor(y * rl.R) * rl.W + Math.floor(x * rl.R)) * 4; return { h: (px[i] / 255) * MAX_HEIGHT - (px[i + 2] / 255) * MAX_DEPTH, room: px[i + 1] === 255 }; };
  near(at(12.1, 9.85).h, 0.45, 0.06);
  assert.ok(at(5, 18).h < -1, "fond de la tranchée");
  assert.ok(at(12, 2).h > -0.15, "l'eau compte à sa surface");
  near(at(6, 10).h, 0, 0.02);
  assert.ok(at(18, 10).room && !at(12, 10).room);
  assert.ok(top < 1 && span > top + 1);
});

test("ombres peintes : dans l'éditeur, retirées de l'image quand la scène pose les siennes", () => {
  const map = createMap({ width: 24, height: 24 });
  applyBiome(map, "plains", mulberry32(5), { war: { layout: "front" } });
  const full = renderSVG(map), bare = renderSVG(map, { cast: false });
  assert.ok(full.includes("data-cast") && !bare.includes("data-cast"));
  const count = (s) => s.split("<path ").length;
  assert.equal(count(full) - count(bare), full.split("data-cast").length - 1);
});
