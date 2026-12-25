import { test } from "node:test";
import assert from "node:assert/strict";
import { applyBiome, sowBiome, biomeArea, fireflySpots } from "../scripts/biomes.js";
import { createMap, addProp, paintArea, normalizeMap, isEmpty } from "../scripts/model.js";
import { rectRings, pointInRings } from "../scripts/poly.js";
import { mulberry32 } from "../scripts/catalog.js";
import { renderTerrains } from "../scripts/render.js";

test("biome de toute la carte : sol en fond, végétation hors de l'eau et des pièces", () => {
  const map = createMap({ width: 30, height: 20 });
  paintArea(map, rectRings(2, 2, 10, 10), "water");
  map.rooms = rectRings(18, 4, 26, 12);
  const manual = addProp(map, "tree-palm", 15, 15, 0, 1, 1);
  const n = applyBiome(map, "broadleaf", mulberry32(4));
  assert.ok(n > 40, `${n} plantes`);
  assert.equal(map.biome.id, "broadleaf");
  assert.match(renderTerrains(map), /<rect width="30" height="20" fill="url\(#cad-t-litter\)"/);
  for (const p of map.props.filter((q) => q.b)) {
    assert.ok(!pointInRings(rectRings(2, 2, 10, 10), p.x, p.y), "pas dans l'eau");
    assert.ok(!pointInRings(map.rooms, p.x, p.y), "pas dans la pièce");
  }
  // Réappliquer remplace les plantes du biome ; celles posées à la main restent.
  const before = map.props.filter((q) => q.b).length;
  applyBiome(map, "conifer", mulberry32(5));
  assert.ok(map.props.some((q) => q.type === "tree-spruce"));
  assert.ok(!map.props.some((q) => q.b && q.type === "tree-oak"));
  assert.ok(map.props.includes(manual));
  assert.ok(before > 0);
  // Le biome et ses plantes survivent à l'enregistrement.
  const again = normalizeMap(JSON.parse(JSON.stringify(map)));
  assert.deepEqual(again.biome, map.biome);
  assert.equal(again.props.filter((q) => q.b).length, map.props.filter((q) => q.b).length);
  // Retirer le biome.
  applyBiome(map, null, mulberry32(6));
  assert.equal(map.biome, null);
  assert.equal(map.props.filter((q) => q.b).length, 0);
  assert.ok(map.props.includes(manual));
});

test("une carte avec seulement un biome n'est pas vide ; le pinceau peint une zone", () => {
  const map = createMap({ width: 10, height: 10 });
  map.biome = { id: "conifer", density: 1 };
  assert.ok(!isEmpty(map));
  const m2 = createMap({ width: 20, height: 20 });
  assert.ok(sowBiome(m2, rectRings(2, 2, 12, 12), "broadleaf", mulberry32(1)) > 0);
  assert.ok(m2.terrains.litter?.length);
  assert.equal(m2.props.filter((q) => q.b).length, 0);
  assert.ok(biomeArea(m2).length);
});

test("eau peinte après le biome : la végétation semée dessous disparaît, pas celle posée à la main", async () => {
  const { pruneBiome } = await import("../scripts/biomes.js");
  const map = createMap({ width: 20, height: 14 });
  applyBiome(map, "broadleaf", mulberry32(3));
  const hand = addProp(map, "tree-oak", 5, 5);
  const inside = (p) => p.x > 4 && p.x < 10 && p.y > 4 && p.y < 10;
  assert.ok(map.props.some((p) => p.b && inside(p)));
  paintArea(map, rectRings(4, 4, 10, 10), "water");
  assert.ok(pruneBiome(map) > 0);
  assert.ok(!map.props.some((p) => p.b && inside(p)));
  assert.ok(map.props.some((p) => p.id === hand.id));
});

test("eau peinte sous un arbre posé à la main : retiré ; arbre posé exprès dans l'eau, objets : gardés", async () => {
  const { pruneBiome } = await import("../scripts/biomes.js");
  const map = createMap({ width: 20, height: 14 });
  paintArea(map, rectRings(12, 2, 18, 8), "water");
  const wet = addProp(map, "tree-oak", 15, 5);       // posé exprès dans l'eau
  const dry = addProp(map, "tree-oak", 5, 5);
  const before = JSON.parse(JSON.stringify(map));
  paintArea(map, rectRings(4, 4, 7, 7), "water");
  assert.equal(pruneBiome(map, before), 1);
  assert.ok(!map.props.some((p) => p.id === dry.id));
  assert.ok(map.props.some((p) => p.id === wet.id));
  // Sans la carte d'avant (ouverture d'une carte), rien n'est retiré à la main.
  const again = addProp(map, "tree-oak", 5.5, 5.5);
  assert.equal(pruneBiome(map), 0);
  assert.ok(map.props.some((p) => p.id === again.id));
});

test("marais : flaques d'eau, nénuphars sur l'eau seulement, roseaux près de l'eau", async () => {
  const { pruneBiome } = await import("../scripts/biomes.js");
  const { waterRings } = await import("../scripts/render.js");
  const P = await import("../scripts/poly.js");
  const map = createMap({ width: 30, height: 20 });
  const n = applyBiome(map, "marsh", mulberry32(9));
  assert.ok(n > 0);
  assert.equal(map.biome.id, "marsh");
  const water = waterRings(map);
  assert.ok(water.length > 0, "des flaques");
  const of = (k) => map.props.filter((p) => p.type === `tree-${k}`);
  assert.ok(of("lily").length > 0 && of("rush").length > 0);
  for (const p of of("lily")) assert.ok(P.pointInRings(water, p.x, p.y), "nénuphar sur l'eau");
  for (const p of of("rush")) assert.ok(!P.pointInRings(water, p.x, p.y), "jonc hors de l'eau");
  const shore = P.offsetRings(water, 3.6);
  for (const p of of("reed")) assert.ok(P.pointInRings(shore, p.x, p.y), "roseau près de l'eau");
  // Le nettoyage garde les nénuphars sur l'eau.
  const lilies = of("lily").length;
  pruneBiome(map);
  assert.equal(of("lily").length, lilies);
  // Bois mort, ponts de planches d'une rive à l'autre, lucioles.
  for (const p of of("knees")) assert.ok(P.pointInRings(water, p.x, p.y), "genoux de cyprès dans l'eau");
  const bridges = map.paths.filter((q) => q.planks && q.b);
  assert.ok(bridges.length > 0, "des ponts");
  for (const q of bridges) {
    const [a, b] = q.nodes;
    assert.ok(!P.pointInRings(water, a.x, a.y) && !P.pointInRings(water, b.x, b.y), "pont posé sur deux rives");
    assert.ok(P.pointInRings(water, (a.x + b.x) / 2, (a.y + b.y) / 2), "pont au-dessus de l'eau");
  }
  const currents = map.waterData.currents.filter((c) => c.b);
  assert.ok(currents.length > 0, "des courants le long des chenaux");
  for (const c of currents) assert.ok(c.speed <= 0.5, "courant lent");
  const flies = fireflySpots(map);
  assert.ok(flies.length > 20);
  // Réappliquer le biome remplace ses ponts.
  applyBiome(map, "marsh", mulberry32(10));
  assert.ok(map.paths.every((q) => !q.b || q.planks) && map.paths.filter((q) => q.b).length < bridges.length * 3);
  applyBiome(map, null, mulberry32(1));
  assert.equal(map.paths.filter((q) => q.b).length, 0);
  assert.equal(map.waterData.currents.filter((c) => c.b).length, 0, "courants du biome retirés");
});

test("biomes : canyons — fond, falaises le long du fond, murs au pied à l'export, rien ne pousse sur la paroi", async () => {
  const B = await import("../scripts/biomes.js");
  const M = await import("../scripts/model.js");
  const P = await import("../scripts/poly.js");
  const { mulberry32 } = await import("../scripts/catalog.js");
  const { wallPieces, renderTerrains } = await import("../scripts/render.js");
  const { buildWallData } = await import("../scripts/walls.js");
  const near = (c, x, y) => Math.min(...c.nodes.map((a, k) => {
    const b = c.nodes[(k + 1) % c.nodes.length], dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l));
    return Math.hypot(a.x + t * dx - x, a.y + t * dy - y);
  }));
  for (const [id, rock, floor] of [["canyonsand", "red", "desert"], ["canyonrock", "grey", "gravel"]]) {
    const map = M.createMap({ name: "t", width: 40, height: 30 });
    B.applyBiome(map, id, mulberry32(3));
    assert.ok(P.totalArea(map.terrains[floor] ?? []) > 20, `${id} : fond`);
    assert.ok(map.cliffs.length >= 1 && map.cliffs.every((c) => c.b && c.rock === rock && c.closed && c.wall), `${id} : falaises`);
    assert.equal(map.walls.length, 0);
    assert.equal(wallPieces(map).length, 0, "pas de mur dessiné");
    assert.ok(buildWallData(map).length > 10, "murs Foundry au pied");
    assert.ok(renderTerrains(map).includes("cad-cliff"), "falaise dessinée");
    // Hors du fond, rien à moins d'une paroi du pied.
    const inFloor = (p) => P.pointInRings(map.terrains[floor], p.x, p.y);
    const bad = map.props.filter((p) => !inFloor(p) && map.cliffs.some((c) => near(c, p.x, p.y) < c.width * 1.2));
    assert.equal(bad.length, 0, "rien sur la paroi");
    // Des blocs aussi loin du pied, vers le milieu du fond.
    assert.ok(map.props.some((p) => /boulder/.test(p.type) && inFloor(p) && map.cliffs.every((c) => near(c, p.x, p.y) > 3)), "blocs au milieu");
    // Relu (sauvegarde) : les falaises restent celles du biome.
    const back = M.normalizeMap(JSON.parse(JSON.stringify(map)));
    assert.deepEqual(back.cliffs, map.cliffs);
    // Un autre biome les retire ; une falaise tracée à la main reste.
    M.addCliff(map, [{ x: 1, y: 1 }, { x: 8, y: 2 }], { width: 2, rock: "red", seed: 4 });
    B.applyBiome(map, "desert", mulberry32(1));
    assert.equal(map.cliffs.length, 1);
    assert.ok(!map.cliffs[0].b);
  }
});

test("falaises : normalisées, dessinées, mur au pied seulement si demandé", async () => {
  const M = await import("../scripts/model.js");
  const { cliffSVG } = await import("../scripts/cliff.js");
  const { buildWallData } = await import("../scripts/walls.js");
  const map = M.createMap({ name: "t", width: 20, height: 20 });
  const c = M.addCliff(map, [{ x: 2, y: 10 }, { x: 10, y: 9 }, { x: 18, y: 11 }], { width: 99, side: 5, rock: "blue", seed: 7 });
  assert.equal(c.width, 12);
  assert.equal(c.side, 1);
  assert.equal(c.rock, "grey");
  assert.ok(cliffSVG(c).length > 1000);
  assert.equal(cliffSVG(c), cliffSVG({ ...c }), "même graine, même dessin");
  assert.ok(buildWallData(map).length >= 2);
  c.wall = false;
  assert.equal(buildWallData(map).length, 0);
  const back = M.normalizeMap({ ...map, cliffs: [{ nodes: [{ x: 1, y: 1 }], width: 3 }, { nodes: [{ x: 1, y: 1 }, { x: 5, y: 1 }], width: "x" }] });
  assert.equal(back.cliffs.length, 1);
  assert.equal(back.cliffs[0].width, 3);
  // Hors de la carte : rien n'est dessiné ; à cheval : seulement la partie visible.
  const { renderCliffs, onCliffFace } = await import("../scripts/cliff.js");
  const far = M.createMap({ name: "f", width: 10, height: 10 });
  M.addCliff(far, [{ x: 30, y: 30 }, { x: 40, y: 30 }], { seed: 1 });
  assert.equal(renderCliffs(far), "");
  const half = M.createMap({ name: "h", width: 10, height: 10 });
  const hc = M.addCliff(half, [{ x: 0, y: 5 }, { x: 40, y: 5 }], { seed: 1 });
  assert.ok(renderCliffs(half).length < cliffSVG(hc).length / 2);
  // Sur la paroi (side 1 : plateau à droite d'un tracé vers l'est, donc au sud), pas au pied ni au-delà.
  const face = onCliffFace([hc]);
  assert.ok(face(5, 6.5));
  assert.ok(!face(5, 3.5));
  assert.ok(!face(5, 11));
  // Les plantes d'un biome sur la paroi partent, celles posées à la main restent.
  const B = await import("../scripts/biomes.js");
  half.props = [{ id: "p1", type: "tree-boulder", x: 5, y: 6.5, k: 1, a: 0, b: 1 }, { id: "p2", type: "tree-boulder", x: 6, y: 6.5, k: 1, a: 0 }, { id: "p3", type: "tree-boulder", x: 5, y: 2, k: 1, a: 0, b: 1 }];
  assert.equal(B.clearCliffFaces(half, half.cliffs), 1);
  assert.deepEqual(half.props.map((p) => p.id), ["p2", "p3"]);
});

test("biomes : paysages agricoles — parcelles, rangs, chemins, haies", async () => {
  const B = await import("../scripts/biomes.js");
  const M = await import("../scripts/model.js");
  const F = await import("../scripts/farm.js");
  const { mulberry32 } = await import("../scripts/catalog.js");
  // Parcellaire : couvre toute la carte, parcelles convexes de la taille voulue.
  const { parcels } = F.parcels(40, 30, mulberry32(2), 300);
  const total = parcels.reduce((s, p) => s + F.polyArea(p.pts), 0);
  assert.ok(Math.abs(total - 1200) < 0.5, `surface ${total}`);
  assert.ok(parcels.every((p) => F.polyArea(p.pts) < 300 * 1.5));
  // Rangs : parallèles, à l'intérieur, espacés comme demandé.
  const rows = F.rowSegments([[0, 0], [20, 0], [20, 10], [0, 10]], 0, 2, 1);
  assert.equal(rows.length, 5, "rangs à 1, 3, 5, 7 et 9");
  assert.ok(rows.every(([a, b]) => a[1] === b[1] && a[0] >= 1 - 1e-9 && b[0] <= 19 + 1e-9));
  for (const [id, crop] of [["vineyard", "vine"], ["lavender", "lavender"], ["orchard", "appletree"]]) {
    const map = M.createMap({ name: "t", width: 40, height: 30 });
    B.applyBiome(map, id, mulberry32(4));
    const n = map.props.filter((p) => p.type === `tree-${crop}`);
    assert.ok(n.length > 20, `${id} : ${n.length} pieds`);
    assert.ok(new Set(n.map((p) => p.s)).size <= 12, `${id} : quelques variantes seulement`);
  }
  const wheat = M.createMap({ name: "t", width: 40, height: 30 });
  B.applyBiome(wheat, "wheatfields", mulberry32(4));
  assert.ok(wheat.terrains.wheat?.length, "du blé peint dans les parcelles");
  const bocage = M.createMap({ name: "t", width: 40, height: 30 });
  B.applyBiome(bocage, "bocage", mulberry32(4));
  assert.ok(bocage.props.filter((p) => p.type === "tree-bush").length > 80, "des haies");
});

test("biomes : sentier de forêt — grands troncs écartés, feuilles et racines dessus, retirées si on y peint de l'eau", async () => {
  const B = await import("../scripts/biomes.js"), M = await import("../scripts/model.js");
  for (const id of ["broadleaf", "conifer", "jungle"]) {
    const map = M.createMap({ width: 40, height: 30 });
    M.addPath(map, [{ x: 20, y: 0 }, { x: 20, y: 30 }], { width: 2.4, terrain: "dirt" });
    B.applyBiome(map, id, mulberry32(5));
    const on = map.props.filter((p) => Math.abs(p.x - 20) < 1.1);
    assert.ok(on.length > 5, `${id} : ${on.length} sur le sentier`);
    assert.ok(on.every((p) => ["tree-leaffall", "tree-roots"].includes(p.type)), id);
    const { TREE_BY_TYPE } = await import("../scripts/trees.js");
    assert.ok(map.props.every((p) => !TREE_BY_TYPE.get(p.type)?.canopy || Math.abs(p.x - 20) > 2.6), `${id} : troncs écartés`);
    B.pruneBiome(map);
    assert.equal(map.props.filter((p) => Math.abs(p.x - 20) < 1.1).length, on.length, "retoucher la carte ne vide pas le sentier");
    const before = M.normalizeMap(JSON.parse(JSON.stringify(map)));
    M.paintArea(map, rectRings(10, 10, 30, 20), "water");
    B.pruneBiome(map, before);
    assert.ok(!map.props.some((p) => p.b && p.x > 10 && p.x < 30 && p.y > 10 && p.y < 20), `${id} : rien sur l'eau`);
  }
});

test("plantes : ce qui pousse au ras du sol passe sous le reste", async () => {
  const { TREE_BY_TYPE, plantOrder } = await import("../scripts/trees.js");
  const at = (id, k = 1) => plantOrder(TREE_BY_TYPE.get(`tree-${id}`), k);
  assert.ok(at("roots", 1.5) < at("mushrooms", 0.5) && at("undergrowth") < at("fern") && at("fern") < at("oak"));
});
