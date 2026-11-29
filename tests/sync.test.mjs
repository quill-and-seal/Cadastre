import { test } from "node:test";
import assert from "node:assert/strict";
import { toB64, fromB64, mapContent, mergeCells, mergePlaces, hashText, mapState } from "../scripts/sync.js";
import { encodeCells, ATLAS_IDS } from "../scripts/atlas.js";

test("synchro : texte en base64 (accents compris), carte partagée sans son lien de scène", () => {
  const s = JSON.stringify({ name: "Forêt du Gué — clairière", n: 3 });
  assert.equal(fromB64(toB64(s)), s);
  assert.equal(fromB64(toB64(s).replace(/(.{60})/g, "$1\n")), s, "GitHub coupe le base64 en lignes");
  const shared = JSON.parse(mapContent(JSON.stringify({ name: "a", sceneId: "xyz", width: 4 })));
  assert.equal(shared.sceneId, undefined);
  assert.equal(hashText(mapContent('{"a":1,"sceneId":"x"}')), hashText(mapContent('{"a":1,"sceneId":"y"}')), "le lien de scène ne compte pas");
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
