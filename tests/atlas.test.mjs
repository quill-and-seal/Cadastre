import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeCells, decodeCells, floodFill, nearestRule, placeSeed, ATLAS_IDS , cellAt, cellCenter, cellNeighbors, cellVertices, gridBounds, gridPeriod, sizeFromMeasure, Atlas, encodeLayer, decodeLayer, paintDisc, floodLayer, layerSize } from "../scripts/atlas.js";

test("atlas : cases encodées et relues à l'identique", () => {
  const cells = Uint8Array.from({ length: 70000 }, (_, k) => (k * 7) % 6);
  assert.deepEqual(decodeCells(encodeCells(cells), cells.length), cells);
  assert.equal(decodeCells("", 5).length, 5);
});

test("atlas : le pot ne remplit que la zone d'un même biome", () => {
  // Ligne de 6 cases : 1 1 2 1 1 1 ; voisins gauche-droite.
  const cells = Uint8Array.from([1, 1, 2, 1, 1, 1]);
  floodFill(cells, 4, 3, (k) => [k - 1, k + 1].filter((n) => n >= 0 && n < 6));
  assert.deepEqual([...cells], [1, 1, 2, 3, 3, 3]);
});

test("atlas : couleur → biome le plus proche, rien au-delà de la tolérance ; graine stable", () => {
  const rules = [["#2f63a0", 1], ["#4f8a38", ATLAS_IDS.indexOf("broadleaf")]];
  assert.equal(nearestRule([50, 100, 160], rules, 70), 1);
  assert.equal(nearestRule([80, 140, 60], rules, 70), ATLAS_IDS.indexOf("broadleaf"));
  assert.equal(nearestRule([255, 0, 255], rules, 70), 0);
  assert.equal(placeSeed("s", 3, 4, 0), placeSeed("s", 3, 4, 0));
  assert.notEqual(placeSeed("s", 3, 4, 0), placeSeed("s", 3, 4, 1));
});

test("atlas : grilles (hexagones pointe, côté, carrés) — case sous un point, voisins, période", () => {
  for (const type of ["hexr", "hexq", "square"]) {
    const g = { type, size: 30, x: 7, y: -4 };
    for (let i = -3; i < 4; i++) for (let j = -3; j < 4; j++) {
      const [x, y] = cellCenter(g, i, j);
      assert.deepEqual(cellAt(g, x + 3, y - 2), { i, j }, `${type} ${i},${j}`);
      const n = cellNeighbors(g, i, j);
      assert.equal(n.length, type === "square" ? 4 : 6, `${type} : voisins`);
      for (const o of n) assert.ok(cellNeighbors(g, o.i, o.j).some((p) => p.i === i && p.j === j), "voisinage réciproque");
      assert.equal(cellVertices(g, i, j).length, type === "square" ? 8 : 12);
    }
    // Décaler d'une période redonne la même grille.
    const [px, py] = gridPeriod(g), h = { ...g, x: g.x + px, y: g.y + py };
    const c = cellCenter(g, 2, 3), o = cellAt(h, ...c);
    assert.deepEqual(cellCenter(h, o.i, o.j).map(Math.round), c.map(Math.round), `${type} : période`);
  }
});

test("atlas : échelle mesurée (barre de 100 km sur 400 px, cases de 5 km = 20 px)", () => {
  assert.equal(sizeFromMeasure(400, 100, 5), 20);
});

test("atlas : calque des biomes — plages compressées, disque, pot", () => {
  const [w, h] = layerSize(3000, 2000);
  assert.deepEqual([w, h], [1536, 1024]);
  const px = new Uint8Array(w * h);
  const box = paintDisc(px, w, h, 100, 100, 20, 2);
  assert.equal(px[100 * w + 100], 2); assert.equal(px[100 * w + 125], 0);
  assert.deepEqual(box, [80, 80, 120, 120]);
  floodLayer(px, w, h, 0, 0, 1);
  assert.equal(px[0], 1); assert.equal(px[100 * w + 100], 2, "le pot s'arrête au bord de la tache");
  const rle = encodeLayer(px);
  assert.ok(rle.length < 20000, `compressé : ${rle.length} octets pour ${px.length} pixels`);
  assert.deepEqual(decodeLayer(rle, px.length), px);
});

test("atlas : la grille change, les biomes peints restent sur l'image ; relu tel quel", () => {
  const flags = {};
  const doc = { name: "Monde", getFlag: (m, k) => flags[k], update: async () => {} };
  flags.atlas = { key: "monde", img: [600, 400], grid: { type: "hexr", size: 40, x: 0, y: 0 } };
  const a = new Atlas(doc);
  paintDisc(a.layer, a.lw, a.lh, 100, 100, 30, 3);
  assert.equal(a.biomeAt(100, 100), 3);
  a.regrid({ ...a.grid, size: 20, x: 5 });
  assert.equal(a.biomeAt(100, 100), 3);
  assert.ok(a.grid.x >= 0 && a.grid.x < 20, "décalage ramené dans une période");
  Object.assign(flags.atlas, a.data());
  const back = new Atlas(doc);
  assert.deepEqual(back.layer, a.layer);
  assert.deepEqual(back.grid, a.grid);
});
