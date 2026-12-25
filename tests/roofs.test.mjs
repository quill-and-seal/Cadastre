import { test } from "node:test";
import assert from "node:assert/strict";
import { mulberry32 } from "../scripts/catalog.js";
import { createMap, normalizeMap, updateWall } from "../scripts/model.js";
import { generateSettlement } from "../scripts/town.js";
import { packRoofs, emberSpots, shelve, EMBER_FIRES, ROOF_BUDGET, ROOF_PAGE } from "../scripts/roof-export.js";
import { inRing, eavePoints } from "../scripts/roof-layer.js";
import { buildWallData } from "../scripts/walls.js";
import { renderSVG } from "../scripts/render.js";

const town = (o) => { const map = createMap({ name: "x", width: 40, height: 40 }); generateSettlement(map, mulberry32(3), { kind: "village", size: 0.7, ...o }); return map; };

test("chaque toit tient dans une page, sans en recouvrir un autre", () => {
  const { items, pages } = packRoofs(town({ state: "attacked" }), 100);
  assert.ok(items.length > 10 && pages.length <= ROOF_BUDGET);
  for (const [i, a] of items.entries()) {
    assert.ok(a.u + a.w <= ROOF_PAGE && a.v + a.h <= ROOF_PAGE);
    for (const b of items.slice(i + 1)) assert.ok(a.p !== b.p || a.u + a.w <= b.u || b.u + b.w <= a.u || a.v + a.h <= b.v || b.v + b.h <= a.v);
  }
  assert.deepEqual(shelve([[10, 10], [5000, 10]]), [{ page: 0, u: 0, v: 0 }, null]);
  assert.equal(packRoofs(createMap({ name: "x", width: 20, height: 20 }), 100), null);
});

test("un jeton est dans la maison, ou devant", () => {
  const { items: [q] } = packRoofs(town({}), 60), c = [0, 1].map((k) => q.ring.reduce((s, p) => s + p[k], 0) / q.ring.length);
  assert.ok(inRing(q.ring, ...c));
  const eave = eavePoints(q.ring);
  assert.ok(eave.length >= 9 && eave.every((p) => !inRing(q.ring, ...p)));
});

test("Ember : des feux quand le village est attaqué, jamais trop", () => {
  const kinds = (o) => new Set(emberSpots(town(o)).map((e) => e.preset));
  assert.deepEqual([...kinds({ state: "attacked" })], ["bonfire"]);
  assert.ok(!kinds({}).has("bonfire"));
  assert.ok(emberSpots(town({ kind: "city", size: 1, state: "attacked" })).length <= EMBER_FIRES);
});

test("avec Ember, ni flamme ni toit dans l'image de fond ; la carte se relit à l'identique", () => {
  const map = town({ state: "attacked" }), bare = renderSVG(map, { part: "top", roofs: false, flames: false });
  assert.ok(!bare.includes("data-roof") && renderSVG(map, { part: "top" }).includes("data-roof"));
  const back = normalizeMap(JSON.parse(JSON.stringify(map)));
  assert.deepEqual(back.walls.map((w) => [w.roof, w.hurt]), map.walls.map((w) => [w.roof, w.hurt]));
  assert.equal(town({ roofs: false }).walls.filter((w) => w.roof).length, 0);
});

test("on voit par-dessus un puits, pas à travers une maison", () => {
  const map = town({}), low = buildWallData(map).filter((w) => w.sight === 0);
  assert.ok(low.length > 4 && low.length < buildWallData(map).length);
});

test("l'aspect d'un mur se change et se retire", () => {
  const map = town({}), wall = map.walls.find((w) => w.roof);
  assert.ok(updateWall(map, wall.id, { roof: "slate", hurt: 2 }));
  assert.ok(!updateWall(map, wall.id, { roof: "slate" }));
  assert.ok(updateWall(map, wall.id, { roof: "", hurt: 0 }) && !("roof" in wall) && !("hurt" in wall));
});

test("bord de l'eau : un quai, des pontons, des bateaux dans l'eau, rien de noyé", async () => {
  const { pointInRings } = await import("../scripts/poly.js");
  for (const kind of ["hamlet", "village", "bourg", "city"]) for (const state of ["intact", "attacked"]) {
    const map = createMap({ name: "x", width: 40, height: 40 }), res = generateSettlement(map, mulberry32(5), { kind, state, harbor: true });
    assert.ok(res.harbor, `${kind} : un port`);
    const water = map.terrains.water, deck = map.terrains.wood;
    assert.ok(map.finish.decks.length >= 2 && map.finish.coping.length === 1 && deck);
    assert.ok(map.props.some((p) => p.type === "hrowboat" && pointInRings(water, p.x, p.y)));
    for (const w of map.walls) assert.ok(w.nodes.every((n) => !pointInRings(water, n.x, n.y)), "aucun mur dans l'eau");
    for (const q of map.paths) assert.ok(q.nodes.slice(1, -1).every((n) => !pointInRings(water, n.x, n.y)), "aucune route dans l'eau");
    assert.equal(new Set(map.paths.map((q) => q.id)).size, map.paths.length);
    assert.deepEqual(normalizeMap(JSON.parse(JSON.stringify(map))).finish, map.finish);
  }
});
