import { test } from "node:test";
import assert from "node:assert/strict";
import * as M from "../scripts/model.js";
import { mulberry32 } from "../scripts/catalog.js";
import { roomFrames, laidFloors } from "../scripts/floors.js";
import { renderTerrains, renderWalls } from "../scripts/render.js";
import { buildRelief } from "../scripts/relief.js";
import { generateSettlement } from "../scripts/town.js";
import * as poly from "../scripts/poly.js";

const room = (deg, floor = "wood", w = 8, d = 5) => {
  const map = M.createMap({ width: 20, height: 20 }), a = (deg * Math.PI) / 180, pts = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, y]) => [10 + x * Math.cos(a) - y * Math.sin(a), 10 + x * Math.sin(a) + y * Math.cos(a)]);
  M.paintArea(map, [poly.pointsRing(pts)], floor);
  return { map, wall: M.addWall(map, pts.map(([x, y]) => ({ x, y })), true) };
};

test("le sol d'une pièce tournée prend l'angle de ses murs", () => {
  for (const [deg, want] of [[20, 20], [70, -20], [-35, -35], [110, 20]]) assert.ok(Math.abs(roomFrames(room(deg).map)[0].a - want) < 0.1, `${deg}°`);
  assert.match(renderTerrains(room(20).map), /<pattern id="[^"]+" href="#cad-t-wood" patternTransform="translate\([^)]+\) rotate\((19\.9|20)/);
});

test("une pièce d'équerre, une pièce ronde, l'herbe et une muraille gardent le motif de la carte", () => {
  assert.equal(laidFloors(room(0).map).length, 0);
  assert.equal(laidFloors(room(20, "grass").map).length, 0);
  const { map, wall } = room(20); wall.style = "rampart";
  assert.equal(laidFloors(map).length, 0);
  const round = M.createMap({ width: 20, height: 20 });
  M.addWall(round, Array.from({ length: 16 }, (_, k) => ({ x: 10 + 4 * Math.cos(k * 0.3927), y: 10 + 4 * Math.sin(k * 0.3927) })), true);
  assert.equal(roomFrames(round).length, 0);
});

test("le relief des dalles suit le même angle", () => {
  // Moyenne le long des rangées : les joints ne ressortent que dans le sens de la pose.
  const rl = buildRelief(room(20, "stone").map, { detail: 4 }), at = (x, y) => rl.h[Math.floor(y * rl.R) * rl.W + Math.floor(x * rl.R)];
  const relief = (deg) => {
    const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180), rows = [];
    for (let v = -1.6; v < 1.6; v += 0.04) { let q = 0, n = 0; for (let u = -2; u < 2; u += 0.05) { q += at(10 + u * c - v * s, 10 + u * s + v * c); n++; } rows.push(q / n); }
    const m = rows.reduce((a, b) => a + b) / rows.length;
    return Math.sqrt(rows.reduce((a, b) => a + (b - m) ** 2, 0) / rows.length);
  };
  assert.ok(relief(20) > relief(10) * 2 && relief(20) > relief(30) * 2);
});

test("village : chaque maison tournée a son sol d'équerre", () => {
  const map = M.createMap({ width: 40, height: 40 });
  generateSettlement(map, mulberry32(3), { kind: "village", size: 0.6 });
  const floors = laidFloors(map), tilted = roomFrames(map).filter((q) => q.a);
  assert.ok(tilted.length > 10 && tilted.every((q) => floors.some((o) => o.frame.id === q.id)));
});

test("pans de bois : les poteaux sont d'équerre avec leurs murs", () => {
  const { map, wall } = room(20); wall.style = "timber";
  const turns = [...renderWalls(map).matchAll(/rotate\((-?[\d.]+)\)"><path[^>]*data-z="2"/g)].map((m) => Number(m[1]));
  assert.equal(turns.length, 4);
  assert.ok(turns.every((a) => Math.abs(a - 20) < 0.2), turns.join(" "));
});
