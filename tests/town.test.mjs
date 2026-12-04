import { test } from "node:test";
import assert from "node:assert/strict";
import { generateSettlement, convexOverlap, convexHull, crossings, frame } from "../scripts/town.js";
import { createMap, normalizeMap } from "../scripts/model.js";
import { mulberry32 } from "../scripts/catalog.js";
import { pointInRings } from "../scripts/poly.js";

test("géométrie : chevauchement, enveloppe, traversées", () => {
  const a = frame(10, 10, 1, 0, 4, 4), b = frame(13, 10, 0.6, 0.8, 4, 4), c = frame(30, 30, 1, 0, 4, 4);
  assert.ok(convexOverlap(a.corners, b.corners));
  assert.ok(!convexOverlap(a.corners, c.corners));
  assert.equal(convexHull([[0, 0], [4, 0], [4, 4], [0, 4], [2, 2]]).length, 4);
  assert.deepEqual(crossings([[0, 0], [10, 0], [10, 10], [0, 10]], [[5, -5], [5, 5]]), [5]);
  // Repère : le fond est du côté n, la façade (premier côté) le long de u.
  assert.deepEqual(a.corners[0], [8, 8]);
  assert.deepEqual(a.corners[1], [12, 8]);
});

for (const [kind, min, enclosure] of [["hamlet", 4, "none"], ["village", 12, "palisade"], ["bourg", 30, "wall"]]) {
  test(`${kind} : maisons fermées avec porte, sans chevauchement, enregistrable`, () => {
    const map = createMap({ width: 30, height: 20 });
    const res = generateSettlement(map, mulberry32(7), { kind, enclosure, biome: "plains" });
    assert.ok(res.houses >= min, `${res.houses} maisons`);
    assert.ok(map.width >= 60 && map.height >= 50, "carte agrandie");
    const rooms = map.walls.filter((w) => w.closed && w.nodes.length === 4);
    assert.equal(rooms.length, res.houses + res.specials.length);
    for (const w of rooms) assert.ok(map.doors.some((d) => d.wall === w.id), "une porte par bâtiment");
    // Pas de grand arbre du biome dans une maison.
    for (const p of map.props.filter((q) => q.b)) assert.ok(!pointInRings(map.rooms, p.x, p.y));
    if (enclosure !== "none") assert.ok(res.gates >= 1, "une porte dans l'enceinte");
    const again = normalizeMap(JSON.parse(JSON.stringify(map)));
    assert.equal(again.walls.length, map.walls.length);
    assert.equal(again.doors.length, map.doors.length);
  });
}

test("même graine, même agglomération", () => {
  const a = createMap({}), b = createMap({});
  generateSettlement(a, mulberry32(3), { kind: "village" });
  generateSettlement(b, mulberry32(3), { kind: "village" });
  assert.deepEqual(a, b);
});
