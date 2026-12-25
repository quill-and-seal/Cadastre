import { test } from "node:test";
import assert from "node:assert/strict";
import { mulberry32, PROPS, PROP_BY_ID } from "../scripts/catalog.js";
import * as M from "../scripts/model.js";
import { generateSettlement } from "../scripts/town.js";
import { HOME_PROPS, BASE_PROPS } from "../scripts/home-props.js";
import { firePlaces, lightData, MAX_LIGHTS } from "../scripts/hearth.js";
import { buildWallData } from "../scripts/walls.js";
import { renderSVG } from "../scripts/render.js";
import { emberSpots } from "../scripts/roof-export.js";
import { pointInRings } from "../scripts/poly.js";

const town = (o) => { const map = M.createMap({ width: 40, height: 40 }); generateSettlement(map, mulberry32(o.seed ?? 3), { kind: "village", size: 0.7, ...o }); return map; };
const homes = (map) => map.walls.filter((w) => w.closed && w.roof).map((w) => ({ w, ring: [M.wallPoints(w, 0.1).flat()] }));

test("chaque meuble se dessine intact et abîmé, sans valeur fautive", () => {
  assert.equal(new Set(PROPS.map((p) => p.id)).size, PROPS.length);
  for (const def of [...BASE_PROPS, ...HOME_PROPS]) for (let s = 0; s < 6; s++) {
    const a = def.make(s, false, 0), b = def.make(s, true, 0);
    assert.ok(!/NaN|undefined|Infinity/.test(a + b), def.id);
    assert.notEqual(a, b, def.id);
    assert.equal(a, def.make(s, false, 0), def.id);
  }
});

test("les meubles tiennent dans les murs, chaque maison a un foyer et un lit", () => {
  const map = town({});
  let beds = 0, hearths = 0, n = 0;
  for (const { ring } of homes(map)) {
    const inside = map.props.filter((p) => pointInRings(ring, p.x, p.y));
    if (!inside.length) continue;
    n++;
    beds += inside.some((p) => p.type === "bed"); hearths += inside.some((p) => ["ihearth", "iforge", "ialtar"].includes(p.type));
    for (const p of inside) {
      const d = PROP_BY_ID.get(p.type); if (!d.make || p.type.startsWith("v")) continue;
      const a = (p.a * Math.PI) / 180, k = p.k ?? 1;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const u = sx * d.w * k * 0.46, v = sy * d.h * k * 0.46;
        assert.ok(pointInRings(ring, p.x + u * Math.cos(a) - v * Math.sin(a), p.y + u * Math.sin(a) + v * Math.cos(a)), `${p.type} dépasse du mur`);
      }
    }
  }
  assert.ok(n > 10 && hearths > n * 0.9 && beds > n * 0.75, `${n} maisons, ${hearths} foyers, ${beds} lits`);
});

test("foyers : flammes peintes sous un toit, Ember en plein air, lumières plafonnées", () => {
  const map = town({}), fires = firePlaces(map);
  assert.ok(fires.length > 10 && fires.every((o) => o.indoor));
  const list = lightData(map, 100);
  assert.ok(list.length <= MAX_LIGHTS && list.every((l) => l.config.dim > l.config.bright));
  assert.ok(!emberSpots(map).some((o) => o.label === "Cadastre, foyer"));
  const camp = M.createMap({ width: 10, height: 10 }); M.addProp(camp, "ihearth", 5, 5, 0, 1, 1);
  assert.equal(emberSpots(camp).filter((o) => o.label === "Cadastre, foyer").length, 1);
  assert.ok(renderSVG(camp, { flames: false }).length < renderSVG(camp).length);
});

test("village attaqué : des meubles abîmés dans les maisons touchées", () => {
  const map = town({ state: "attacked" }), hit = homes(map).filter((h) => h.w.hurt);
  assert.ok(hit.length && hit.some((h) => map.props.some((p) => p.hurt && p.type !== "vsign" && pointInRings(h.ring, p.x, p.y))));
});

test("ruine : maisons ouvertes ou trouées, brèches franchissables, plus un feu ni une trace de sang", () => {
  const map = town({ state: "ruin", enclosure: "wall" }), houses = map.walls.filter((w) => w.closed && w.hurt === 3);
  assert.ok(houses.some((w) => w.roof) && houses.some((w) => !w.roof && !w.style?.match(/rampart|tower|well/)));
  assert.equal(firePlaces(map).length, 0);
  assert.equal(emberSpots(map).length, 0);
  assert.ok(map.finish.marks.length > 50 && map.finish.marks.every((m) => m.k === "moss"));
  const breaches = map.doors.filter((d) => d.kind === "breach"), doors = map.doors.filter((d) => d.kind === "door");
  assert.ok(breaches.length > 10);
  // Une brèche n'est ni un mur ni une porte : autant de portes que de vraies portes, rien d'autre.
  assert.equal(buildWallData(map).filter((w) => w.door).length, doors.length);
  const walled = buildWallData({ ...map, doors: doors }).length;
  assert.notEqual(buildWallData(map).length, walled);
  // Tout survit à l'enregistrement.
  const again = M.normalizeMap(JSON.parse(JSON.stringify(map)));
  assert.equal(again.doors.filter((d) => d.kind === "breach").length, breaches.length);
  assert.equal(again.props.filter((p) => p.hurt === 2).length, map.props.filter((p) => p.hurt === 2).length);
  assert.ok(!/NaN|undefined/.test(renderSVG(again)));
});

test("ruine : la même graine donne la même carte, l'état intact n'a pas de brèche", () => {
  const strip = (m) => JSON.stringify(m.walls) + JSON.stringify(m.finish);
  assert.equal(strip(town({ state: "ruin" })), strip(town({ state: "ruin" })));
  assert.ok(!town({}).doors.some((d) => d.kind === "breach"));
});
