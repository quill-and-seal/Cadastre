import { test } from "node:test";
import assert from "node:assert/strict";
import { createMap, normalizeMap, addProp } from "../scripts/model.js";
import { applyBiome, lightMap } from "../scripts/biomes.js";
import { mulberry32 } from "../scripts/catalog.js";
import { buildTree } from "../scripts/tree-gen.js";

test("tailles réelles : une carte d'avant garde ses arbres à leur taille", () => {
  const old = normalizeMap({ width: 20, height: 20, props: [{ id: "p1", type: "tree-oak", x: 5, y: 5, a: 0, k: 1 }, { id: "p2", type: "tree-fern", x: 9, y: 9, a: 0, k: 1 }] });
  assert.equal(old.real, 1);
  assert.equal(old.props.find((p) => p.type === "tree-oak").k, 0.4, "chêne : 4 cases avant, 10 maintenant");
  assert.equal(old.props.find((p) => p.type === "tree-fern").k, 1, "fougère : taille inchangée");
  const map = createMap({ width: 20, height: 20 });
  addProp(map, "tree-oak", 5, 5, 0, 1, 1);
  assert.equal(normalizeMap(JSON.parse(JSON.stringify(map))).props[0].k, 1, "carte récente : rien ne change");
});

test("jungle : strates réelles, plantes de lumière dans les trouées, aracées à l'ombre", () => {
  const map = createMap({ width: 60, height: 50 });
  applyBiome(map, "jungle", mulberry32(3));
  const of = (k) => map.props.filter((p) => p.type === `tree-${k}`);
  assert.ok(of("ficus").length >= 20, "arbres de canopée");
  assert.ok(of("palm").length + of("treefern").length > 10, "sous-étage");
  assert.ok(of("log").length >= 1, "au moins un chablis");
  const L = lightMap(map, { x0: 0, y0: 0, x1: 60, y1: 50 });
  const mean = (ps) => ps.reduce((a, p) => a + L.at(p.x, p.y), 0) / ps.length;
  const sun = [...of("banana"), ...of("heliconia")], shade = of("monstera");
  assert.ok(sun.length > 10 && shade.length > 10);
  assert.ok(mean(sun) > mean(shade) + 0.2, `lumière : ${mean(sun).toFixed(2)} contre ${mean(shade).toFixed(2)}`);
  // Couvert : les trois quarts du sol à l'ombre d'une couronne.
  let dark = 0, n = 0;
  for (let y = 0.25; y < 50; y += 0.5) for (let x = 0.25; x < 60; x += 0.5) { n++; if (L.at(x, y) < 0.9) dark++; }
  assert.ok(dark / n > 0.7, `couvert ${(dark / n).toFixed(2)}`);
});

test("plantes de la jungle : générées, avec lianes, fleurs et bractées", () => {
  for (const k of ["kapok", "ficus", "palm", "treefern", "banana", "heliconia", "monstera", "hibiscus"]) {
    const t = buildTree(k, 7, 2);
    assert.ok(t.leaves.length > 3, k);
    assert.ok(t.leaves.every((l) => [l.p[0], l.p[1], l.p[2], l.L].every(Number.isFinite)), `${k} : positions finies`);
  }
  const lianas = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].some((s) => buildTree("ficus", s, 4).leaves.some((l) => l.pal));
  assert.ok(lianas, "des lianes sur certains arbres de canopée");
  assert.ok(buildTree("heliconia", 2, 1.1).leaves.some((l) => l.bract));
  assert.ok(buildTree("hibiscus", 5, 1).leaves.some((l) => l.bloom));
});

test("une couronne s'efface au-dessus d'un jeton", async () => {
  const { stepTrees } = await import("../scripts/tree-layer.js");
  const tr = { x: 5, y: 5, r: 4, box: { rotation: 0, visible: true, alpha: 1 }, item: { rigid: false }, parts: [] };
  for (let i = 0; i < 30; i++) stepTrees([tr], i * 0.05, 0.05, { strength: 0 }, [1, 0], [0, 0, 20, 20], false, 100, [{ x: 6, y: 5, r: 0.5 }]);
  assert.ok(tr.box.alpha < 0.35);
  for (let i = 0; i < 30; i++) stepTrees([tr], i * 0.05, 0.05, { strength: 0 }, [1, 0], [0, 0, 20, 20], false, 100, []);
  assert.equal(tr.box.alpha, 1);
});
