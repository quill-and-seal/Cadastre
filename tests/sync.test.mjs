import { test } from "node:test";
import assert from "node:assert/strict";
import { toB64, fromB64, mapContent, realign, mergeCells, mergePlaces, hashText, mapState } from "../scripts/sync.js";
import { encodeCells, ATLAS_IDS } from "../scripts/atlas.js";

test("synchro : texte en base64 (accents compris), carte partagée sans son lien de scène", () => {
  const s = JSON.stringify({ name: "Forêt du Gué — clairière", n: 3 });
  assert.equal(fromB64(toB64(s)), s);
  assert.equal(fromB64(toB64(s).replace(/(.{60})/g, "$1\n")), s, "GitHub coupe le base64 en lignes");
  const shared = JSON.parse(mapContent(JSON.stringify({ name: "a", sceneId: "xyz", width: 4 })));
  assert.equal(shared.sceneId, undefined);
  assert.equal(hashText(mapContent('{"a":1,"sceneId":"x"}')), hashText(mapContent('{"a":1,"sceneId":"y"}')), "le lien de scène ne compte pas");
});

test("synchro : atlas d'une autre géométrie et d'un autre ordre de biomes, remis en place", () => {
  // Distant : 2 × 2 cases en (i0, j0) = (5, 5), biomes dans un ordre différent.
  const ids = [null, "marsh", "water"], data = { i0: 5, j0: 5, rows: 2, cols: 2, ids, cells: encodeCells(Uint8Array.from([1, 2, 0, 1])) };
  const geom = { i0: 4, j0: 4, rows: 3, cols: 3 };
  const out = realign(data, geom);
  assert.equal(out[1 * 3 + 1], ATLAS_IDS.indexOf("marsh"));
  assert.equal(out[1 * 3 + 2], ATLAS_IDS.indexOf("water"));
  assert.equal(out[0], 0);
});

test("synchro : fusion case par case — chacun garde ce qu'il a peint, reçoit le reste", () => {
  const base = Uint8Array.from([0, 0, 0, 0]), local = Uint8Array.from([2, 0, 3, 0]), remote = Uint8Array.from([0, 4, 5, 0]);
  assert.deepEqual([...mergeCells(base, local, remote)], [2, 4, 3, 0]);
  const places = mergePlaces({ "1,2": [{ map: "a", scene: "s1", entry: "e1" }] }, { "1,2": [{ map: "a" }, { map: "b" }], "3,3": [{ map: "c" }] });
  assert.deepEqual(places["1,2"].map((p) => p.map), ["a", "b"]);
  assert.equal(places["1,2"][0].scene, "s1", "le lien d'ici est gardé");
  assert.deepEqual(places["3,3"], [{ map: "c" }]);
});

test("synchro : état d'une carte entre ici et le serveur", () => {
  const s = { id: "a", sha: "S1", hash: "H1" };
  assert.equal(mapState({ s: null, localHash: "H", off: true }), "private");
  assert.equal(mapState({ s: null, localHash: "H" }), "new");
  assert.equal(mapState({ s, localHash: "H1", remoteSha: undefined }), "removed");
  assert.equal(mapState({ s, localHash: "H1", remoteSha: "S1" }), "ok");
  assert.equal(mapState({ s, localHash: "H2", remoteSha: "S1" }), "local");
  assert.equal(mapState({ s, localHash: "H1", remoteSha: "S2" }), "remote");
  assert.equal(mapState({ s, localHash: "H2", remoteSha: "S2" }), "conflict");
});
