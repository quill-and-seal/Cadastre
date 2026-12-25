import { test } from "node:test";
import assert from "node:assert/strict";
import { applyBiome, pruneBiome, BIOMES } from "../scripts/biomes.js";
import { createMap, normalizeMap, addPath, updatePath, addWall, eraseArea } from "../scripts/model.js";
import { mulberry32, PROPS } from "../scripts/catalog.js";
import { TREE_BY_TYPE } from "../scripts/trees.js";
import { WAR_LAYOUTS, WARLESS } from "../scripts/war.js";
import { trenchRings } from "../scripts/trench.js";
import { renderSVG } from "../scripts/render.js";
import { heightSVG } from "../scripts/height-export.js";
import { buildWallData } from "../scripts/walls.js";
import * as poly from "../scripts/poly.js";

const make = (biome, war, seed = 5, size = [48, 48]) => {
  const map = createMap({ width: size[0], height: size[1] });
  applyBiome(map, biome, mulberry32(seed), { war });
  return map;
};

for (const layout of WAR_LAYOUTS) {
  test(`${layout} : tranchées, cratères et objets, retouchables et enregistrables`, () => {
    for (const biome of ["plains", "taiga", "desert"]) {
      const map = make(biome, { layout });
      assert.equal(map.biome.war.layout, layout);
      const rings = trenchRings(map);
      assert.ok(poly.totalArea(rings) > 60, "des tranchées");
      assert.ok(map.props.filter((p) => p.type === "crater").length > 5, "des cratères");
      assert.ok(map.props.some((p) => p.type === "ladder"), "des échelles");
      for (const p of map.props) {
        if (["crater", "tank", "shrine", "mgnest", "splinter"].includes(p.type)) assert.ok(!poly.pointInRings(rings, p.x, p.y), `${p.type} hors des tranchées`);
        if (p.b && TREE_BY_TYPE.has(p.type)) assert.ok(!poly.pointInRings(rings, p.x, p.y), "rien ne pousse dans une tranchée");
      }
      assert.deepEqual(normalizeMap(JSON.parse(JSON.stringify(map))), map);
      const svg = renderSVG(map);
      assert.ok(!/NaN|undefined/.test(svg) && !/NaN|undefined/.test(heightSVG(map, (s) => s)));
    }
  });
}

test("même graine, même front ; tous les biomes, petites et grandes cartes", () => {
  assert.deepEqual(make("plains", {}, 3), make("plains", {}, 3));
  for (const b of BIOMES) {
    const map = make(b.id, { layout: "front" }, 9, [40, 26]);
    assert.equal(map.paths.some((q) => q.trench), !WARLESS.includes(b.id), b.id);
  }
  for (const size of [[8, 8], [20, 60], [130, 90]]) for (const layout of WAR_LAYOUTS) assert.ok(make("heath", { layout, level: 2, width: 4 }, 4, size).paths.length);
});

test("retirer la guerre rend le biome intact ; le front contourne l'eau et les pièces", () => {
  const map = createMap({ width: 48, height: 48 });
  map.terrains.water = poly.rectRings(18, 0, 26, 48);
  map.rooms = poly.rectRings(34, 6, 42, 14);
  const hand = addWall(map, [{ x: 34, y: 6 }, { x: 42, y: 6 }]);
  applyBiome(map, "plains", mulberry32(2), { war: { layout: "network" } });
  const rings = trenchRings(map);
  for (const zone of [map.terrains.water, map.rooms]) assert.equal(poly.totalArea(poly.intersection(rings, zone)), 0);
  // Ligne coupée par l'eau : pas d'échelle ni de brasero là où il n'y a plus de tranchée.
  const near = poly.offsetRings(rings, 0.4);
  for (const p of map.props) if (["ladder", "brazier"].includes(p.type)) assert.ok(poly.pointInRings(near, p.x, p.y), p.type);
  for (const p of map.props) if (!TREE_BY_TYPE.has(p.type)) assert.ok(!poly.pointInRings(map.terrains.water, p.x, p.y), p.type);
  // Une retouche ordinaire ne fait pas disparaître les objets de guerre.
  const before = map.props.filter((p) => !TREE_BY_TYPE.has(p.type)).length;
  pruneBiome(map);
  assert.equal(map.props.filter((p) => !TREE_BY_TYPE.has(p.type)).length, before);
  applyBiome(map, "plains", mulberry32(2));
  assert.ok(!map.paths.length && !map.terrains.churn && !map.biome.war);
  assert.ok(map.props.every((p) => TREE_BY_TYPE.has(p.type)));
  assert.deepEqual(map.walls.map((w) => w.id), [hand.id]);
});

test("murs Foundry d'une tranchée : ses deux bords, ouverts à l'échelle", () => {
  const map = createMap({ width: 30, height: 20 });
  const q = addPath(map, [{ x: 5, y: 10 }, { x: 25, y: 10 }], { width: 2, style: "trench" });
  assert.equal(buildWallData(map).length, 0);
  updatePath(map, q.id, { walled: true });
  const hits = (x, y) => buildWallData(map).some(({ c: [ax, ay, bx, by] }) => Math.abs(ay - y * 100) < 6 && Math.abs(by - y * 100) < 6 && Math.min(ax, bx) < x * 100 && Math.max(ax, bx) > x * 100);
  assert.ok(hits(15, 9) && hits(15, 11));
  map.props.push({ id: "p99", type: "ladder", x: 15, y: 9, a: 0, k: 1 });
  assert.ok(!hits(15, 9) && hits(15, 11) && hits(10, 9));
  // Gommée au milieu : deux tranchées, toujours murées. Redevenue un chemin : plus de murs.
  eraseArea(map, poly.rectRings(12, 5, 13, 15));
  assert.equal(map.paths.filter((p) => p.trench && p.walled).length, 2);
  for (const p of map.paths) updatePath(map, p.id, { style: "wire" });
  assert.ok(map.paths.every((p) => p.wire && !p.trench && !p.walled));
  assert.equal(buildWallData(map).length, 0);
});

test("objets de guerre : dessinés sans erreur pour toute graine, nommés dans les deux langues", async () => {
  const { readFile } = await import("node:fs/promises");
  for (const lang of ["fr", "en"]) {
    const names = JSON.parse(await readFile(new URL(`../lang/${lang}.json`, import.meta.url), "utf8")).CADASTRE;
    for (const p of PROPS) assert.ok(names.Props[p.id], `${lang} ${p.id}`);
    for (const id of ["churn", "churnsand", "churnsnow"]) assert.ok(names.Terrains[id]);
  }
  for (const p of PROPS.filter((q) => q.war)) for (const s of [0, 1, 2, 77777, 2 ** 20]) assert.ok(!/NaN|undefined/.test(p.make(s)), p.id);
});
