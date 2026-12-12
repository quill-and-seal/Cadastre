import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeCells, decodeCells, floodFill, nearestRule, placeSeed, ATLAS_IDS , cellAt, cellCenter, cellNeighbors, cellVertices, gridBounds, gridPeriod, sizeFromMeasure, Atlas, encodeLayer, decodeLayer, paintDisc, floodLayer, layerSize, lineDistance } from "../scripts/atlas.js";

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

test("atlas : case entière et détection par moyenne de case", () => {
  const flags = { atlas: { key: "m", img: [400, 300], grid: { type: "square", size: 50, x: 0, y: 0 } } };
  const doc = { name: "M", getFlag: (m, k) => flags[k], update: async () => {} };
  const a = new Atlas(doc);
  const k = a.at(75, 75);
  a.fillCell(k, 4);
  assert.equal(a.biomeAt(51, 51), 4); assert.equal(a.biomeAt(99, 99), 4);
  assert.equal(a.biomeAt(101, 75), 0, "la case voisine ne bouge pas");
  // Image : moitié gauche verte, moitié droite bleue ; la case 150..200 est à 50/50 → sa moyenne.
  const data = new Uint8ClampedArray(a.lw * a.lh * 4);
  for (let y = 0; y < a.lh; y++) for (let x = 0; x < a.lw; x++) {
    const o = (y * a.lw + x) * 4, left = x < a.lw * 0.5;
    [data[o], data[o + 1], data[o + 2]] = left ? [0x4f, 0x8a, 0x38] : [0x2f, 0x63, 0xa0];
  }
  a.rules = [["#4f8a38", 2], ["#2f63a0", 1]]; a.tol = 60;
  a.detectMode = "cell"; a.detect({ data });
  assert.equal(a.biomeAt(25, 25), 2); assert.equal(a.biomeAt(375, 25), 1);
  // Par case : chaque case n'a qu'un biome.
  const codes = new Set(); for (let x = 150; x < 200; x += 5) codes.add(a.biomeAt(x, 125));
  assert.equal(codes.size, 1);
  a.detectMode = "pixel"; a.detect({ data });
  assert.equal(a.biomeAt(195, 125), 2); assert.equal(a.biomeAt(205, 125), 1);
});

test("atlas : détection lissée — une texture mouchetée donne une zone nette", () => {
  const flags = { atlas: { key: "m", img: [300, 200], grid: { type: "square", size: 20, x: 0, y: 0 }, caseKm: 5, smoothKm: 2.5 } };
  const a = new Atlas({ name: "M", getFlag: (m, k) => flags[k], update: async () => {} });
  // Gauche : vert moucheté de taches sombres (arbres dessinés) ; droite : bleu.
  const data = new Uint8ClampedArray(a.lw * a.lh * 4);
  for (let y = 0; y < a.lh; y++) for (let x = 0; x < a.lw; x++) {
    const o = (y * a.lw + x) * 4, left = x < a.lw / 2, speck = (x * 7 + y * 13) % 5 === 0;
    [data[o], data[o + 1], data[o + 2]] = left ? (speck ? [0x20, 0x30, 0x18] : [0x5a, 0x96, 0x40]) : [0x2f, 0x63, 0xa0];
  }
  a.rules = [["#4f8a38", 2], ["#2f63a0", 1]]; a.tol = 60;
  a.detect({ data });
  let holes = 0;
  for (let y = 5; y < a.lh - 5; y++) for (let x = 5; x < a.lw / 2 - 10; x++) if (a.layer[y * a.lw + x] !== 2) holes++;
  assert.equal(holes, 0, "pas de trous dans la forêt");
  assert.equal(a.biomeAt(280, 100), 1);
});

test("atlas : rivière — orientation lue sur le calque, lieu sur ses rives, rivière tracée dans le même sens", async () => {
  const { RIVER, addRiver } = await import("../scripts/atlas.js");
  const { createMap } = await import("../scripts/model.js");
  const flags = { atlas: { key: "m", img: [600, 400], grid: { type: "hexr", size: 40, x: 0, y: 0 }, caseKm: 5 } };
  const a = new Atlas({ name: "M", getFlag: (m, k) => flags[k], update: async () => {} });
  a.layer.fill(ATLAS_IDS.indexOf("plains"));
  // Rivière en diagonale (45°, y vers le bas), deux pixels de large.
  for (let x = 0; x < a.lw; x++) for (const d of [0, 1]) { const y = x + d; if (y < a.lh) a.layer[y * a.lw + x] = RIVER; }
  const ang = a.riverAt(200, 200);
  assert.ok(Math.abs(ang - Math.PI / 4) < 0.1, `angle ${ang}`);
  assert.equal(a.riverAt(500, 100), null, "loin de la rivière : rien");
  assert.equal(a.landAround(200, 200), ATLAS_IDS.indexOf("plains"));
  const map = createMap({ name: "t", width: 40, height: 30 });
  const q = addRiver(map, ang, () => 0.5);
  assert.equal(q.terrain, "water");
  const [p0, p1] = [q.nodes[0], q.nodes.at(-1)];
  assert.ok(Math.abs(Math.atan2(p1.y - p0.y, p1.x - p0.x) - Math.PI / 4) < 0.15, "même sens que sur l'atlas");
});

test("atlas : scène d'une case entière, en hexagone, à l'échelle de l'atlas", async () => {
  const { regionScale } = await import("../scripts/atlas.js");
  assert.equal(regionScale(5), 20);
  assert.equal(regionScale(1), 4);
  const flags = { atlas: { key: "r", img: [600, 400], caseKm: 5, grid: { type: "hexr", size: 60, x: 0, y: 0 } } };
  const a = new Atlas({ name: "R", getFlag: (m, k) => flags[k], update: async () => {} });
  const sx = a.lw / a.img[0];
  paintDisc(a.layer, a.lw, a.lh, 200 * sx, 200 * sx, 200 * sx, ATLAS_IDS.indexOf("plains"));
  paintDisc(a.layer, a.lw, a.lh, 190 * sx, 190 * sx, 12 * sx, ATLAS_IDS.indexOf("broadleaf"));
  const { i, j } = cellAt(a.grid, 190, 190);
  const map = a.regionMap(i, j);
  assert.equal(map.scale, 20);
  assert.ok(map.width <= 300 && map.height <= 300);
  assert.equal(map.width, 250);
  assert.ok(map.terrains.grass?.length && map.terrains.litter?.length);
  assert.ok(map.props.length > 20, "bosquets dans la forêt");
  // Un coin de la carte est hors de l'hexagone : rien n'y est peint.
  const { pointInRings } = await import("../scripts/poly.js");
  assert.ok(!pointInRings(map.terrains.grass, 1, 1));
  assert.ok(pointInRings(map.terrains.grass, map.width / 2, 5) || pointInRings(map.terrains.litter, map.width / 2, 5));
});

test("atlas : couleurs principales d'une image et biome deviné", async () => {
  const { dominantColors, guessBiome } = await import("../scripts/atlas.js");
  // Image : 70 % mer vert-gris, 20 % terre brune, 10 % désert sable.
  const n = 10000, data = new Uint8ClampedArray(n * 4);
  for (let k = 0; k < n; k++) {
    const c = k < 7000 ? [0x73, 0x7f, 0x66] : k < 9000 ? [0x91, 0x67, 0x46] : [0xd8, 0xb8, 0x92];
    data.set([...c, 255], k * 4);
  }
  const cols = dominantColors(data, 6);
  assert.equal(cols[0].hex, "#737f66");
  assert.ok(Math.abs(cols[0].share - 0.7) < 0.02);
  assert.equal(ATLAS_IDS[guessBiome(cols[0].hex)], "water");
  assert.equal(ATLAS_IDS[guessBiome("#916746")], "savanna");
  assert.equal(ATLAS_IDS[guessBiome("#d8b892")], "desert");
  assert.equal(guessBiome("#282920"), 0, "trait d'encre : pas un biome");
});

test("atlas : tracés (rivière, route) et zones de biome", async () => {
  const { smoothLine, lineDistance } = await import("../scripts/atlas.js");
  const { mergeVectors } = await import("../scripts/sync.js");
  const sm = smoothLine([0, 0, 10, 0, 10, 10]);
  assert.deepEqual(sm.slice(0, 2), [0, 0]);
  assert.deepEqual(sm.slice(-2), [10, 10]);
  assert.ok(Math.abs(lineDistance([0, 0, 10, 0], 5, 3).d - 3) < 1e-9);
  const flags = { atlas: { key: "v", img: [600, 400], caseKm: 5, grid: { type: "hexr", size: 60, x: 0, y: 0 } } };
  const a = new Atlas({ name: "V", getFlag: (m, k) => flags[k], update: async () => {} });
  const sx = a.lw / a.img[0];
  paintDisc(a.layer, a.lw, a.lh, 200 * sx, 200 * sx, 200 * sx, ATLAS_IDS.indexOf("plains"));
  // Une zone de forêt prime sur la peinture.
  a.zones.push({ id: "z1", code: ATLAS_IDS.indexOf("conifer"), pts: [170, 170, 210, 170, 210, 210, 170, 210] });
  assert.equal(ATLAS_IDS[a.biomeAt(190, 190)], "conifer");
  assert.equal(ATLAS_IDS[a.biomeAt(230, 230)], "plains");
  // Une rivière tracée : sa direction près d'elle, rien loin d'elle.
  a.lines.push({ id: "r1", kind: "river", pts: [100, 195, 300, 195] }, { id: "p1", kind: "road", pts: [195, 100, 195, 300] });
  assert.ok(Math.abs(a.riverAt(200, 197)) < 1e-6);
  assert.equal(a.lineAt("river", 200, 260), null);
  const { i, j } = cellAt(a.grid, 190, 190);
  const map = a.regionMap(i, j);
  assert.ok(map.terrains.needles?.length, "zone de forêt dans la scène de la case");
  assert.ok(map.paths.some((q) => q.terrain === "water") && map.paths.some((q) => q.terrain === "dirt"));
  // Fusion : ajouté ailleurs → reçu ; effacé ailleurs → retiré ; ajouté ici → gardé.
  const out = mergeVectors([{ id: "a" }, { id: "b" }, { id: "c" }], [{ id: "a" }, { id: "d" }], ["a", "b"]).map((v) => v.id);
  assert.deepEqual(out.sort(), ["a", "c", "d"]);
});

test("atlas : rivières et chemins automatiques", () => {
  const flags = { atlas: { key: "auto", img: [1200, 900], grid: { type: "hexr", size: 30, x: 0, y: 0 } } };
  const a = new Atlas({ name: "A", getFlag: (m, k) => flags[k], update: async () => {} });
  const sx = a.lw / a.img[0], W = ATLAS_IDS.indexOf("water"), P = ATLAS_IDS.indexOf("plains"), M = ATLAS_IDS.indexOf("mountain");
  a.layer.fill(W);
  paintDisc(a.layer, a.lw, a.lh, 600 * sx, 450 * sx, 380 * sx, P);
  paintDisc(a.layer, a.lw, a.lh, 600 * sx, 450 * sx, 90 * sx, M);
  a.lines.push({ id: "main", kind: "river", pts: [100, 100, 200, 200] });
  const nr = a.autoRivers();
  assert.ok(nr >= 1, "au moins une rivière");
  const rivers = a.lines.filter((l) => l.auto);
  // La première part du massif ; chacune finit dans l'eau ou se jette dans une autre.
  assert.ok(Math.hypot(rivers[0].pts[0] - 600, rivers[0].pts[1] - 450) < 200, "part du massif");
  for (const r of rivers) {
    const n = r.pts.length, x = r.pts[n - 2], y = r.pts[n - 1];
    assert.ok(a.biomeAt(x, y) === W || rivers.some((o) => o !== r && lineDistance(o.pts, x, y).d < a.grid.size), "finit dans l'eau ou dans une autre rivière");
  }
  assert.ok(a.lines.some((l) => l.id === "main"), "les tracés faits à la main restent");
  a.autoRivers();
  assert.equal(a.lines.filter((l) => l.auto && l.kind === "river").length, nr, "refaire remplace");
  // Chemins entre trois lieux, sans traverser l'eau ni passer par le cœur des montagnes.
  const nroads = a.autoRoads([[350, 450], [850, 450], [600, 160]]);
  assert.ok(nroads >= 1 && nroads <= 2);
  for (const r of a.lines.filter((l) => l.kind === "road")) for (let q = 0; q < r.pts.length; q += 2) {
    assert.notEqual(a.biomeAt(r.pts[q], r.pts[q + 1]), W);
  }
  assert.equal(a.autoRoads([[350, 450]]), 0);
  assert.equal(a.lines.filter((l) => l.kind === "road").length, 0);
});

test("atlas : rivières dessinées sur l'image", async () => {
  const { riverLines } = await import("../scripts/atlas.js");
  const w = 200, h = 120, wet = new Uint8Array(w * h);
  // Mer à droite, une rivière de 2 px qui serpente jusqu'à elle, un petit trait isolé (encre) au milieu des terres.
  for (let y = 0; y < h; y++) for (let x = 160; x < w; x++) wet[y * w + x] = 1;
  for (let x = 10; x < 160; x++) { const y = Math.round(60 + 15 * Math.sin(x / 20)); wet[y * w + x] = wet[(y + 1) * w + x] = 1; }
  for (let x = 40; x < 70; x++) wet[20 * w + x] = 1;
  const lines = riverLines(wet, w, h, { thin: 2.5, minLen: 12 });
  assert.equal(lines.length, 1, "une seule rivière (le trait isolé ne rejoint rien)");
  const xs = lines[0].map((p) => p[0]);
  assert.ok(Math.min(...xs) < 15 && Math.max(...xs) > 150, "de la source jusqu'à la mer");
  // De la couleur de rivière, un trait isolé compte.
  for (let x = 40; x < 70; x++) wet[20 * w + x] = 2;
  assert.equal(riverLines(wet, w, h, { thin: 2.5, minLen: 12 }).length, 2);
});

test("atlas : fichier des biomes appliqué sans règles", () => {
  const flags = { atlas: { key: "f", img: [40, 20], grid: { type: "square", size: 10, x: 0, y: 0 }, rules: [] } };
  const a = new Atlas({ name: "F", getFlag: (m, k) => flags[k], update: async () => {} });
  const data = new Uint8ClampedArray(a.lw * a.lh * 4);
  for (let k = 0; k < a.lw * a.lh; k++) {
    const x = k % a.lw, c = x < a.lw / 2 ? [0x2f, 0x63, 0xa0] : [0xe2, 0xc2, 0x82];
    data.set([...c, 255], k * 4);
  }
  a.applyBiomeFile({ data });
  assert.equal(ATLAS_IDS[a.layer[0]], "water");
  assert.equal(ATLAS_IDS[a.layer[a.lw - 1]], "desert", "couleur presque exacte : biome le plus proche");
});

test("chargement progressif : morceaux qui couvrent l'image, du centre vers les bords", async () => {
  const { pieceGrid } = await import("../scripts/progressive-layer.js");
  const g = pieceGrid(3072, 2600, 1024);
  assert.equal(g.length, 9);
  assert.equal(g.reduce((s, p) => s + p.w * p.h, 0), 3072 * 2600);
  assert.deepEqual([g[0].x, g[0].y], [1024, 1024]);
  assert.ok(g.every((p) => p.w <= 1024 && p.h <= 1024 && p.w > 0 && p.h > 0));
});

test("scène de case : densité lissée et contour irrégulier", async () => {
  const { codeDensity, wobbleRing, valueNoise } = await import("../scripts/atlas.js");
  const w = 20, h = 4, codes = new Uint8Array(w * h);
  for (let r = 0; r < h; r++) for (let c = 0; c < 10; c++) codes[r * w + c] = 3;
  const d = codeDensity(codes, w, h, 3, 2);
  assert.ok(d[1 * w + 2] > 0.9 && d[1 * w + 17] < 0.01);
  assert.ok(d[1 * w + 9] > d[1 * w + 10] && d[1 * w + 10] > d[1 * w + 11]);
  const ring = wobbleRing([0, 0, 10, 0, 10, 10, 0, 10], 1, valueNoise(7));
  assert.ok(ring.length > 16);
  for (let k = 0; k < ring.length; k++) assert.ok(ring[k] > -1.01 && ring[k] < 11.01);
});

test("fichier des biomes : un trait de rivière ramifié donne des tracés, pas une tache d'eau", async () => {
  const { riverPaths } = await import("../scripts/atlas.js");
  const w = 60, h = 40, m = new Uint8Array(w * h);
  for (let x = 5; x < 55; x++) for (let t = -1; t <= 1; t++) m[(20 + t) * w + x] = 1;   // tronc
  for (let y = 21; y < 38; y++) for (let t = -1; t <= 1; t++) m[y * w + 30 + t] = 1;     // bras
  const lines = riverPaths(m, w, h, 6);
  assert.equal(lines.length, 2);
  assert.ok(lines[0].length >= 2 && lines[1].length >= 2);
});

test("atlas : rivière peinte au pinceau, une rivière qui coule dans la scène de la case", async () => {
  const { waterFlag } = await import("../scripts/water.js");
  const flags = { atlas: { key: "pr", img: [600, 400], caseKm: 5, grid: { type: "hexr", size: 60, x: 0, y: 0 } } };
  const a = new Atlas({ name: "P", getFlag: (m, k) => flags[k], update: async () => {} });
  const sx = a.lw / a.img[0], R = ATLAS_IDS.indexOf("river");
  paintDisc(a.layer, a.lw, a.lh, 200 * sx, 200 * sx, 200 * sx, ATLAS_IDS.indexOf("plains"));
  for (let x = 100; x <= 300; x += 2) paintDisc(a.layer, a.lw, a.lh, x * sx, 192 * sx, 3 * sx, R);
  const { i, j } = cellAt(a.grid, 190, 190);
  const map = a.regionMap(i, j);
  assert.ok(!map.terrains.water?.length, "pas de lac fermé");
  const river = map.paths.filter((q) => q.terrain === "water" && q.flow);
  assert.ok(river.length >= 1, "une rivière tracée");
  assert.ok(waterFlag(map)?.rivers?.length >= 1, "elle coule");
});
