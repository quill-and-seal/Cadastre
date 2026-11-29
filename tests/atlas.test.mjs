import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeCells, decodeCells, floodFill, nearestRule, placeSeed, ATLAS_IDS , gridFromMeasure } from "../scripts/atlas.js";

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

test("atlas : grille d'après une distance mesurée (barre de 100 km sur 400 px, cases de 5 km)", () => {
  assert.deepEqual(gridFromMeasure(400, 100, 5), { size: 20, scale: 1 });
  assert.deepEqual(gridFromMeasure(1000, 100, 5), { size: 50, scale: 1 });
  const small = gridFromMeasure(200, 100, 5, 20);
  assert.equal(small.size, 20, "jamais sous la taille minimale de Foundry");
  assert.equal(small.scale, 2, "la scène est agrandie d'autant");
});
