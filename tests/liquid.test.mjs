import { test } from "node:test";
import assert from "node:assert/strict";
import { createMap, paintArea, addPath, addProp, addWall } from "../scripts/model.js";
import { applyBiome } from "../scripts/biomes.js";
import { mulberry32, TERRAINS } from "../scripts/catalog.js";
import { trenchRings } from "../scripts/trench.js";
import * as poly from "../scripts/poly.js";
import { MAT, SOIL_MAT, buildRelief, emptyRelief, roughen, raiseWall, heightAt, matAt, reliefPixels, reliefFromPixels } from "../scripts/relief.js";
import { Liquid, LIQUIDS, STEP, MARK, eventMarks } from "../scripts/liquid.js";

const flat = (mat, w = 12, h = 12) => roughen(emptyRelief(w, h, mat));
const settle = (l, seconds, from = 0) => { for (let t = 0; t < seconds; t += STEP) l.step(from + t); return l; };
/** Surface (cases carrées) où une grandeur dépasse un seuil. */
const area = (l, key, min) => l[key].reduce((n, v) => n + (v > min), 0) / l.rl.R ** 2;

test("relief : chaque sol du catalogue a sa matière", () => {
  for (const t of TERRAINS) assert.ok(t.id in SOIL_MAT, t.id);
});

test("relief : tranchées et cratères creusés, murs dressés, passerelles par-dessus", () => {
  const map = createMap({ width: 48, height: 48 });
  applyBiome(map, "broadleaf", mulberry32(5), { war: { layout: "front" } });
  const rl = buildRelief(map), rings = trenchRings(map);
  const crater = map.props.filter((p) => p.type === "crater").sort((a, b) => b.k - a.k)[0];
  assert.ok(heightAt(rl, crater.x, crater.y) < -0.3);
  const trench = map.paths.find((q) => q.trench && q.nodes.some((n) => n.x > 3 && n.x < 45 && n.y > 3 && n.y < 45)), n = trench.nodes.find((q) => q.x > 3 && q.x < 45 && q.y > 3 && q.y < 45);
  assert.ok(poly.pointInRings(rings, n.x, n.y) && heightAt(rl, n.x, n.y) < -0.9);
  // Au milieu, une planche de caillebotis ou la boue entre deux.
  const floor = Array.from({ length: 40 }, (_, k) => [n.x + (k % 8) * 0.1 - 0.4, n.y + Math.floor(k / 8) * 0.2 - 0.4]).map(([x, y]) => matAt(rl, x, y));
  assert.ok(floor.includes(MAT.MUD) && floor.every((m) => m === MAT.MUD || m === MAT.WOOD));
  assert.ok(rl.h.some((v) => v >= 2), "des murs");
});

test("relief : l'eau se creuse loin du bord, et l'image rend le même relief", () => {
  const map = createMap({ width: 20, height: 12 });
  addPath(map, [{ x: -1, y: 6 }, { x: 21, y: 6 }], { width: 4, terrain: "water" });
  addWall(map, [{ x: 2, y: 1 }, { x: 8, y: 1 }]);
  const rl = buildRelief(map);
  assert.equal(matAt(rl, 10, 6), MAT.WATER);
  assert.ok(heightAt(rl, 10, 6) < heightAt(rl, 10, 4.3) && heightAt(rl, 10, 4.3) < heightAt(rl, 10, 1.5));
  const back = reliefFromPixels(reliefPixels(rl), rl);
  assert.deepEqual(back.m, rl.m);
  assert.ok(rl.h.every((v, i) => Math.abs(v - back.h[i]) < 1.1e-3));
});

test("sang : le volume versé se retrouve, au sol et dans le sol", () => {
  for (const mat of [MAT.STONE, MAT.EARTH, MAT.SAND, MAT.SNOW, MAT.MUD]) {
    const l = new Liquid(flat(mat), "blood");
    l.pour(6, 6, 0.8, 5);
    settle(l, 60);
    assert.ok(Math.abs(l.volume().ground - 0.8) < 0.01, `matière ${mat} : ${l.volume().ground}`);
  }
});

test("sang : reste en flaque sur la pierre, est bu par le sable, imbibe la neige plus loin", () => {
  const run = (mat) => { const l = new Liquid(flat(mat), "blood"); l.pour(6, 6, 0.8, 5); return settle(l, 60); };
  const stone = run(MAT.STONE), sand = run(MAT.SAND), snow = run(MAT.SNOW);
  assert.ok(area(stone, "amt", 0.3) > 0.4 && area(stone, "stain", 0.01) === 0);
  assert.ok(area(sand, "amt", 0.3) < 0.1 && area(sand, "stain", 0.2) > 0.3);
  assert.ok(area(snow, "stain", 0.05) > area(sand, "stain", 0.05));
});

test("sang : descend dans le creux, s'arrête au mur", () => {
  const rl = emptyRelief(12, 12);
  for (let i = 0; i < rl.h.length; i++) { const x = (i % rl.W) / rl.R; if (x > 7) rl.h[i] = -1; }
  raiseWall(rl, [[4, 0], [4, 12]]);
  const l = new Liquid(rl, "blood");
  l.pour(6.6, 6, 3, 5);
  settle(l, 40);
  let low = 0, behind = 0;
  l.amt.forEach((v, i) => { const x = (i % rl.W) / rl.R; if (x > 7) low += v; if (x < 3.8) behind += v; });
  assert.ok(low / rl.R ** 2 > 1.2, "le creux se remplit");
  assert.equal(behind, 0);
});

test("eau : le sang s'y trouble, part avec le courant, puis se dilue", () => {
  const rl = emptyRelief(16, 8, MAT.WATER), l = new Liquid(rl, "blood", { current: (x, y, out) => { out[0] = 1; out[1] = 0; } });
  l.add(4, 4, 0.3, 0.3);
  const centre = () => { let s = 0, w = 0; l.cloud.forEach((v, i) => { s += v * ((i % rl.W) / rl.R); w += v; }); return s / w; };
  const x0 = centre(), v0 = l.volume();
  assert.equal(v0.ground, 0);
  settle(l, 5);
  assert.ok(centre() - x0 > 3.5 && centre() - x0 < 6.5, `${centre() - x0}`);
  settle(l, 60, 5);
  assert.ok(l.volume().water < v0.water * 0.1);
});

test("sang d'une berge : coule jusque dans l'eau", () => {
  const map = createMap({ width: 16, height: 10 });
  addPath(map, [{ x: -1, y: 6 }, { x: 17, y: 6 }], { width: 3, terrain: "water" });
  const l = new Liquid(buildRelief(map), "blood");
  l.pour(8, 4.25, 2, 3);
  let most = 0;
  for (let t = 0; t < 12; t += STEP) { l.step(t); most = Math.max(most, l.murk.size); }
  assert.ok(most > 0);
});

test("sang : une flaque fige, sèche par le bord, et l'éponge la retire", () => {
  const l = new Liquid(flat(MAT.STONE), "blood", { dry: 600 });
  l.pour(6, 6, 0.8, 5);
  settle(l, 40);
  const i = 72 * l.rl.W + 72;
  assert.ok(l.dryness(i, 40) < 0.1 && l.dryness(i, 2000) === 1);
  l.clean(6, 6, 3);
  assert.equal(l.volume().ground, 0);
});

test("eau versée : délave le sang, puis s'évapore", () => {
  const rl = flat(MAT.STONE), water = new Liquid(rl, "water", { dry: 60 }), dry = new Liquid(rl, "blood"), washed = new Liquid(rl, "blood", { puddle: water });
  for (const l of [dry, washed]) { l.pour(6, 6, 0.6, 2); settle(l, 15); }
  water.pour(6, 6, 4, 2, { start: 15 });
  for (let t = 15; t < 40; t += STEP) { water.step(t); dry.step(t); if (!washed.film.size) for (const c of washed.used) washed.film.set(c, 0); washed.step(t); }
  assert.ok(area(washed, "amt", 0.02) > area(dry, "amt", 0.02) * 1.2);
  for (let k = 0; k < 200; k++) water.evaporate(5);
  assert.equal(water.volume().ground, 0);
});

test("giclure : à l'opposé du coup, toujours la même, arrêtée par un mur", () => {
  const rl = emptyRelief(20, 12), ev = { k: "hit", x: 6, y: 6, a: 0, p: 0.8, r: 0.5, s: 42 };
  const a = eventMarks(ev, rl);
  assert.deepEqual(a, eventMarks(ev, rl));
  assert.ok(a.filter((m) => m.x > 6).length > a.length * 0.7);
  assert.ok(Math.max(...a.map((m) => m.x)) > 7.5);
  raiseWall(rl, [[7.2, 0], [7.2, 12]]);
  assert.ok(Math.max(...eventMarks(ev, rl).map((m) => m.x)) < 7.35);
});

test("déplacement : gouttes en chemin, corps traîné, empreintes qui s'effacent", () => {
  const rl = emptyRelief(20, 12), pts = [[2, 6], [10, 6], [10, 9]];
  assert.ok(eventMarks({ k: "drip", pts, p: 0.8, r: 0.5, s: 1 }, rl).filter((m) => m.type === MARK.DROP).length > 20);
  assert.ok(eventMarks({ k: "drip", pts, p: 1, r: 0.5, s: 1, drag: 1 }, rl).some((m) => m.type === MARK.SMEAR));
  const steps = eventMarks({ k: "step", pts, p: 0.9, r: 0.5, s: 1 }, rl);
  assert.ok(steps.length > 6 && steps.every((m) => m.type === MARK.BOOT) && steps.at(-1).k < steps[0].k);
  assert.deepEqual(eventMarks({ k: "step", pts: [[2, 2]], p: 1, r: 0.5, s: 1 }, rl), []);
});

test("liquides : tous ont leurs couleurs", () => {
  for (const [id, l] of Object.entries(LIQUIDS)) for (const k of ["thin", "deep", "crust", "dark", "murk"]) assert.equal(l[k].length, 3, `${id}.${k}`);
});
