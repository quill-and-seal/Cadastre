import { test } from "node:test";
import assert from "node:assert/strict";
import { Model } from "../scripts/city/model.js";
import { cityToMap } from "../scripts/city/to-map.js";
import { generateSettlement } from "../scripts/town.js";
import { createMap, normalizeMap } from "../scripts/model.js";
import { mulberry32 } from "../scripts/catalog.js";

test("modèle de watabou : quartiers, muraille, portes, rues", () => {
  const m = new Model(10, 1234, { walls: true });
  assert.ok(m.inner.length >= 10);
  assert.ok(m.wall && m.gates.length >= 2);
  assert.ok(m.arteries.length > 0);
  for (const p of m.inner) assert.ok(p.ward, "chaque quartier intérieur a un rôle");
});

test("modèle : même graine, même ville", () => {
  const a = new Model(10, 99, {}), b = new Model(10, 99, {});
  const sig = (m) => m.patches.map((p) => `${p.ward?.kind}:${p.shape.length}`).join(",");
  assert.equal(sig(a), sig(b));
});

test("ville en carte : maisons fermées avec porte, muraille, enregistrable", () => {
  const map = createMap({});
  const res = cityToMap(map, 4242, { patches: 10, walls: true, biome: null });
  assert.ok(res.houses > 50, `maisons : ${res.houses}`);
  assert.ok(res.gates >= 2);
  assert.ok(map.width <= 300 && map.height <= 300);
  assert.ok(map.rooms.length > 0);
  const closed = map.walls.filter((w) => w.closed);
  assert.ok(closed.length > res.houses * 0.9);
  assert.ok(map.doors.length >= res.houses);
  const back = normalizeMap(JSON.parse(JSON.stringify(map)));
  assert.equal(back.walls.length, map.walls.length);
  assert.equal(back.doors.length, map.doors.length);
});

test("outil Agglomération : type ville", () => {
  const map = createMap({});
  const res = generateSettlement(map, mulberry32(3), { kind: "city", size: 0.7, enclosure: "wall", biome: null });
  assert.ok(res.houses > 30);
  assert.ok(map.walls.length > 30);
});
