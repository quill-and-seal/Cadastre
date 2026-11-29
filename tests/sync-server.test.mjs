import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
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
    const del = (sha) => fetch(base + "/cadastre/maps/a.json", { method: "DELETE", headers: { Authorization: "Bearer secret" }, body: JSON.stringify({ sha }) });
    assert.equal((await del("périmé")).status, 409, "suppression avec un sha périmé : refusée");
    const cur = (await (await call("/cadastre/maps/a.json")).json()).sha;
    assert.equal((await del(cur)).status, 200);
    assert.equal((await call("/cadastre/maps/a.json")).status, 404);
    assert.equal((await del(cur)).status, 404);
    await put(null, '{"v":4}');
    assert.equal((await call("/../../etc/passwd")).status, 400);
    assert.equal((await call("/cadastre/%2e%2e/%2e%2e/x.json")).status, 400);
  } finally {
    srv.close();
  }
});

test("serveur de synchro en relais GitHub : jeton GitHub gardé sur le serveur, conflits traduits", async () => {
  process.env.CADASTRE_TOKENS = "secret";
  process.env.GITHUB_REPO = "moi/cartes"; process.env.GITHUB_TOKEN = "ghp_serveur";
  const files = new Map(), realFetch = globalThis.fetch, seen = [];
  // Faux GitHub : contenus d'un dépôt, sha vérifié à l'écriture.
  globalThis.fetch = async (url, opts = {}) => {
    if (!String(url).startsWith("https://api.github.com/")) return realFetch(url, opts);
    seen.push(opts.headers.Authorization);
    const path = decodeURIComponent(new URL(url).pathname.replace("/repos/moi/cartes/contents/", ""));
    const json = (status, body) => new Response(JSON.stringify(body), { status });
    if ((opts.method ?? "GET") === "GET") {
      const dir = [...files].filter(([p]) => p.startsWith(path + "/")).map(([p, f]) => ({ name: p.split("/").pop(), path: p, sha: f.sha }));
      if (dir.length) return json(200, dir);
      const f = files.get(path);
      return f ? json(200, { sha: f.sha, content: f.content }) : json(404, {});
    }
    const b = JSON.parse(opts.body), f = files.get(path);
    if (opts.method === "DELETE") {
      if (!f) return json(404, {});
      if (b.sha !== f.sha) return json(409, {});
      files.delete(path); return json(200, { content: null, commit: {} });
    }
    if (f && !b.sha) return json(422, {});
    if (f && b.sha !== f.sha) return json(409, {});
    const sha = `s${files.size}${Date.now()}`;
    files.set(path, { sha, content: b.content });
    return json(201, { content: { sha } });
  };
  const { makeServer } = await import(`../server/cadastre-sync.mjs?gh${Date.now()}`);
  const srv = makeServer().listen(0);
  await new Promise((r) => srv.once("listening", r));
  const base = `http://127.0.0.1:${srv.address().port}/files`;
  const call = (path, opts = {}) => realFetch(base + path, { ...opts, headers: { Authorization: "Bearer secret" } });
  try {
    assert.equal((await call("/cadastre/maps/")).status, 200);
    assert.deepEqual(await (await call("/cadastre/maps/")).json(), []);
    const put = (sha, text) => call("/cadastre/maps/a.json", { method: "PUT", body: JSON.stringify({ content: Buffer.from(text).toString("base64"), ...(sha ? { sha } : {}) }) });
    const r1 = await put(null, "{}");
    assert.equal(r1.status, 200);
    const sha1 = (await r1.json()).content.sha;
    assert.equal((await put(null, "{}")).status, 409);
    assert.equal((await put("faux", "{}")).status, 409);
    assert.equal((await put(sha1, '{"b":1}')).status, 200);
    const list = await (await call("/cadastre/maps/")).json();
    assert.deepEqual(list.map((f) => f.path), ["cadastre/maps/a.json"]);
    const del = (sha) => call("/cadastre/maps/a.json", { method: "DELETE", body: JSON.stringify({ sha }) });
    assert.equal((await del("faux")).status, 409);
    assert.equal((await del(list[0].sha)).status, 200);
    assert.deepEqual(await (await call("/cadastre/maps/")).json(), []);
    assert.equal((await del(list[0].sha)).status, 404);
    assert.ok(seen.every((a) => a === "Bearer ghp_serveur"), "le jeton GitHub ne quitte pas le serveur");
  } finally {
    srv.close();
    globalThis.fetch = realFetch;
    delete process.env.GITHUB_REPO; delete process.env.GITHUB_TOKEN;
  }
});

test("serveur de synchro : page /admin, codes créés, utilisés puis révoqués", async () => {
  const dir = await mkdtemp(join(tmpdir(), "cad-adm-"));
  process.env.DATA_DIR = join(dir, "data"); process.env.TOKENS_FILE = join(dir, "tokens.json");
  process.env.CADASTRE_TOKENS = ""; process.env.ADMIN_TOKEN = "admin-secret";
  delete process.env.GITHUB_REPO; delete process.env.GITHUB_TOKEN;
  const { makeServer } = await import(`../server/cadastre-sync.mjs?adm${Date.now()}`);
  const srv = makeServer().listen(0);
  await new Promise((r) => srv.once("listening", r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const adm = (path, opts = {}, token = "admin-secret") => fetch(`${base}/admin/api/tokens${path}`, { ...opts, headers: { Authorization: `Bearer ${token}` } });
  try {
    assert.match(await (await fetch(`${base}/admin`)).text(), /Codes d'accès/);
    assert.equal((await adm("", {}, "faux")).status, 401);
    assert.equal((await fetch(`${base}/files/x.json`, { headers: { Authorization: "Bearer admin-secret" } })).status, 401, "le code admin n'ouvre pas les cartes");
    const made = await (await adm("", { method: "POST", body: JSON.stringify({ name: "Léa" }) })).json();
    assert.equal(made.name, "Léa");
    const files = (tk) => fetch(`${base}/files/cadastre/maps/`, { headers: { Authorization: `Bearer ${tk}` } });
    assert.equal((await files(made.token)).status, 200);
    const list = await (await adm("")).json();
    assert.deepEqual(list.map((c) => c.name), ["Léa"]);
    assert.equal(list[0].token, undefined); assert.equal(list[0].hash, undefined);
    const stored = JSON.parse(await readFile(process.env.TOKENS_FILE, "utf8"));
    assert.ok(!JSON.stringify(stored).includes(made.token), "le code n'est rangé que haché");
    assert.equal((await adm(`/${made.id}`, { method: "DELETE" })).status, 200);
    assert.equal((await files(made.token)).status, 401);
  } finally {
    srv.close();
    delete process.env.ADMIN_TOKEN; delete process.env.TOKENS_FILE;
  }
});
