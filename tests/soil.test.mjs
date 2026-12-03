import { test } from "node:test";
import assert from "node:assert/strict";

test("sols au vent : zones des sols naturels, sans l'eau, les chemins ni les parois", async () => {
  const M = await import("../scripts/model.js");
  const P = await import("../scripts/poly.js");
  const { soilFlag } = await import("../scripts/soil.js");
  const map = M.createMap({ name: "t", width: 20, height: 20 });
  assert.equal(soilFlag(map), null);
  M.paintArea(map, P.rectRings(0, 0, 10, 20), "desert");
  M.paintArea(map, P.rectRings(10, 0, 10, 20), "stone");
  const full = P.totalArea(soilFlag(map).soils[0].rings);
  M.paintArea(map, P.rectRings(2, 2, 3, 3), "water");
  M.addCliff(map, [{ x: 0, y: 15 }, { x: 10, y: 15 }], { width: 2, seed: 1 });
  const flag = soilFlag(map);
  assert.deepEqual(flag.soils.map((s) => s.id), ["desert"], "les dalles ne bougent pas");
  const area = P.totalArea(flag.soils[0].rings);
  assert.ok(area < full - 9 - 10, `eau et paroi enlevées (${full} → ${area})`);
  assert.equal(flag.wind.soil, 0.6);
  // Sol du biome : partout où rien n'est peint.
  const B = await import("../scripts/biomes.js");
  const { mulberry32 } = await import("../scripts/catalog.js");
  const dune = M.createMap({ name: "d", width: 20, height: 20 });
  B.applyBiome(dune, "desert", mulberry32(1));
  const ds = soilFlag(dune).soils.find((s) => s.id === "desert");
  assert.ok(P.totalArea(ds.rings) > 300, "le désert couvre la carte");
});

test("sols au vent : crêtes des rides dans l'alpha de la tuile", async () => {
  const { crestAlpha } = await import("../scripts/soil.js");
  // Bandes verticales : clair en x = 0..1, sombre en x = 2..3 (tuile de 4×4 qui se répète).
  const S = 4, data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) data.fill(x < 2 ? 200 : 100, (y * S + x) * 4, (y * S + x) * 4 + 3);
  crestAlpha(data, S, 0, 1);        // vent vers l'est, un pixel plus loin
  const a = (x) => data[x * 4 + 3];
  assert.equal(a(1), 255, "clair juste avant le sombre : crête");
  assert.equal(a(0), 0);
  assert.equal(a(3), 0, "sombre avant clair : pas de crête");
});
