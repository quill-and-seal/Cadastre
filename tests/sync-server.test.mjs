import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("serveur de synchro : jeton, lecture, écriture, conflit, chemins interdits", async () => {
  process.env.DATA_DIR = await mkdtemp(join(tmpdir(), "cad-sync-"));
  process.env.CADASTRE_TOKENS = "secret";
  const { makeServer } = await import(`../server/cadastre-sync.mjs?${Date.now()}`);
  const srv = makeServer().listen(0);
  await new Promise((r) => srv.once("listening", r));
  const base = `http://127.0.0.1:${srv.address().port}/files`;
  const call = (path, opts = {}, token = "secret") => fetch(base + path, { ...opts, headers: { Authorization: `Bearer ${token}` } });
  try {
    assert.equal((await call("/cadastre/maps/a.json", {}, "faux")).status, 401);
    assert.equal((await call("/cadastre/maps/a.json")).status, 404);
    const put = (sha, text) => call("/cadastre/maps/a.json", { method: "PUT", body: JSON.stringify({ content: Buffer.from(text).toString("base64"), ...(sha ? { sha } : {}) }) });
    const r1 = await put(null, '{"v":1}');
    assert.equal(r1.status, 200);
    const sha1 = (await r1.json()).content.sha;
    const got = await (await call("/cadastre/maps/a.json")).json();
    assert.equal(Buffer.from(got.content, "base64").toString(), '{"v":1}');
    assert.equal(got.sha, sha1);
    assert.equal((await put(null, '{"v":2}')).status, 409, "existe déjà : il faut son sha");
    assert.equal((await put(sha1, '{"v":2}')).status, 200);
    assert.equal((await put(sha1, '{"v":3}')).status, 409, "sha périmé : refusé");
    const list = await (await call("/cadastre/maps/")).json();
    assert.deepEqual(list.map((f) => f.path), ["cadastre/maps/a.json"]);
    assert.equal((await call("/../../etc/passwd")).status, 400);
    assert.equal((await call("/cadastre/%2e%2e/%2e%2e/x.json")).status, 400);
  } finally {
    srv.close();
  }
});
