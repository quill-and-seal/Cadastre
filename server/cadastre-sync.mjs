#!/usr/bin/env node
/**
 * Serveur de synchronisation Cadastre : les MJ partagent atlas et cartes entre mondes par lui.
 * Node 18+, sans dépendance ; accès par jeton (en-tête Authorization). Deux façons de ranger :
 *   - dans un dépôt GitHub, dont il garde seul le jeton (relais : les MJ n'ont pas besoin de
 *     compte GitHub) : GITHUB_REPO=propriétaire/nom GITHUB_TOKEN=… [GITHUB_BRANCH=main]
 *   - sinon, en fichiers dans DATA_DIR.
 *
 *   CADASTRE_TOKENS=jeton1,jeton2 GITHUB_REPO=moi/cartes GITHUB_TOKEN=github_pat_… PORT=8787 node cadastre-sync.mjs
 *
 * API (celle de Cadastre, calquée sur les contenus d'un dépôt GitHub) :
 *   GET  /files/<dossier>/      → [{ name, path, sha }]
 *   GET  /files/<fichier>       → { sha, content (base64) }, 404 s'il n'existe pas
 *   PUT  /files/<fichier>       { content (base64), sha? } → { content: { sha } } ; 409 si sha n'est plus le bon
 *   DELETE /files/<fichier>     { sha } → { content: null } ; 409 si sha n'est plus le bon
 * À mettre derrière ton proxy HTTPS : Foundry en HTTPS refuse d'appeler un serveur en HTTP.
 *
 * Codes d'accès : ADMIN_TOKEN=… ouvre la page /admin (créer, nommer, révoquer des codes MJ).
 * Ils sont rangés hachés dans TOKENS_FILE (./tokens.json), hors de DATA_DIR ; le code n'est montré qu'à sa création.
 */
import { createServer } from "node:http";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile, rename, unlink } from "node:fs/promises";
import { join, resolve, sep, dirname } from "node:path";

const ROOT = resolve(process.env.DATA_DIR ?? "./data");
const TOKENS = (process.env.CADASTRE_TOKENS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const ADMIN = process.env.ADMIN_TOKEN ?? "";
const TOKENS_FILE = resolve(process.env.TOKENS_FILE ?? "./tokens.json");
const MAX = 20 * 1024 * 1024;
const sha256 = (s) => createHash("sha256").update(s).digest();
/** Codes créés par la page /admin : [{ id, name, hash (sha256 hex), created }]. */
let codes = [];
try { codes = JSON.parse(readFileSync(TOKENS_FILE, "utf8")); } catch { codes = []; }
async function saveCodes() {
  await writeFile(`${TOKENS_FILE}.tmp`, JSON.stringify(codes, null, 1));
  await rename(`${TOKENS_FILE}.tmp`, TOKENS_FILE);
}
const sha = (buf) => createHash("sha1").update(buf).digest("hex");
const GH = process.env.GITHUB_REPO && process.env.GITHUB_TOKEN
  ? { repo: process.env.GITHUB_REPO, token: process.env.GITHUB_TOKEN, branch: process.env.GITHUB_BRANCH || "main" } : null;

/** Rangement dans un dépôt GitHub : la même API, relayée. Renvoie [statut, corps]. */
async function github(method, rel, payload) {
  const p = rel.split("/").filter(Boolean).map(encodeURIComponent).join("/");
  const url = `https://api.github.com/repos/${GH.repo}/contents/${p}${method === "GET" ? `?ref=${encodeURIComponent(GH.branch)}` : ""}`;
  const res = await fetch(url, {
    method, headers: { Authorization: `Bearer ${GH.token}`, Accept: "application/vnd.github+json", "User-Agent": "cadastre-sync" },
    body: payload && JSON.stringify({ message: `Cadastre : ${rel}`, branch: GH.branch, ...payload })
  });
  const json = await res.json().catch(() => ({}));
  if (method === "GET") {
    if (res.status === 404) return Array.isArray(json) || rel.endsWith("/") ? [200, []] : [404, { message: "absent" }];
    if (!res.ok) return [502, { message: `GitHub ${res.status}` }];
    return [200, Array.isArray(json) ? json.filter((f) => f.name.endsWith(".json")).map(({ name, path, sha }) => ({ name, path, sha })) : { sha: json.sha, content: json.content }];
  }
  // 409 : sha périmé ; 422 : sha manquant pour un fichier qui existe déjà. Les deux : conflit.
  if (res.status === 409 || res.status === 422) return [409, { message: "conflit" }];
  if (res.status === 404 && method === "DELETE") return [404, { message: "absent" }];
  if (!res.ok) return [502, { message: `GitHub ${res.status}` }];
  return [200, { content: json.content ? { sha: json.content.sha } : null }];
}

const bearer = (req) => (req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
const same = (a, b) => a.length === b.length && timingSafeEqual(a, b);
const authorized = (req) => {
  const got = bearer(req);
  if (!got) return false;
  const h = sha256(got);
  return TOKENS.some((tk) => same(Buffer.from(tk), Buffer.from(got))) || codes.some((c) => same(Buffer.from(c.hash, "hex"), h));
};
const isAdmin = (req) => !!ADMIN && same(Buffer.from(ADMIN), Buffer.from(bearer(req)));

const ADMIN_PAGE = `<!doctype html><meta charset="utf-8"><title>Cadastre — codes</title>
<style>body{font:14px sans-serif;max-width:640px;margin:2em auto}td,th{padding:4px 8px;text-align:left}code{background:#eee;padding:2px 4px}</style>
<h1>Codes d'accès Cadastre</h1>
<p><input id="adm" type="password" placeholder="ADMIN_TOKEN" size="40"> <button onclick="load()">Entrer</button></p>
<div id="ui" hidden>
<p><input id="mj" placeholder="Nom du MJ"> <button onclick="add()">Créer un code</button></p>
<p id="new"></p>
<table><thead><tr><th>MJ</th><th>Créé le</th><th></th></tr></thead><tbody id="list"></tbody></table>
</div><p id="err" style="color:red"></p>
<script>
const api = async (path, opts = {}) => {
  const r = await fetch("/admin/api/tokens" + path, { ...opts, headers: { Authorization: "Bearer " + adm.value, "Content-Type": "application/json" } });
  if (!r.ok) throw new Error(r.status === 401 ? "ADMIN_TOKEN refusé" : "erreur " + r.status);
  return r.json();
};
const guard = (f) => async () => { err.textContent = ""; try { await f(); } catch (e) { err.textContent = e.message; } };
const load = guard(async () => {
  const rows = await api("");
  ui.hidden = false; list.replaceChildren();
  for (const c of rows) {
    const tr = list.insertRow();
    tr.insertCell().textContent = c.name;
    tr.insertCell().textContent = new Date(c.created).toLocaleString();
    const b = document.createElement("button"); b.textContent = "Révoquer";
    b.onclick = guard(async () => { if (confirm("Révoquer le code de " + c.name + " ?")) { await api("/" + c.id, { method: "DELETE" }); await load(); } });
    tr.insertCell().append(b);
  }
});
const add = guard(async () => {
  const c = await api("", { method: "POST", body: JSON.stringify({ name: mj.value }) });
  document.getElementById("new").innerHTML = "Code de <b></b> (à copier maintenant, il ne sera plus affiché) : <code></code>";
  document.querySelector("#new b").textContent = c.name; document.querySelector("#new code").textContent = c.token;
  mj.value = ""; await load();
});
</script>`;

/** Page /admin et son API (codes d'accès), réservées à ADMIN_TOKEN. */
async function admin(req, res, url) {
  if (url.pathname === "/admin" || url.pathname === "/admin/") {
    if (!ADMIN) return send(res, 404, { message: "ADMIN_TOKEN absent" });
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    return res.end(ADMIN_PAGE);
  }
  if (!isAdmin(req)) return send(res, 401, { message: "admin refusé" });
  const id = url.pathname.replace(/^\/admin\/api\/tokens\/?/, "");
  if (req.method === "GET" && !id) return send(res, 200, codes.map(({ id, name, created }) => ({ id, name, created })));
  if (req.method === "POST" && !id) {
    const name = String((await body(req)).name ?? "").trim().slice(0, 60) || "MJ";
    const token = randomBytes(24).toString("hex");
    const c = { id: randomBytes(6).toString("hex"), name, hash: sha256(token).toString("hex"), created: Date.now() };
    codes.push(c); await saveCodes();
    return send(res, 200, { id: c.id, name, token });
  }
  if (req.method === "DELETE" && id) {
    if (!codes.some((c) => c.id === id)) return send(res, 404, { message: "absent" });
    codes = codes.filter((c) => c.id !== id); await saveCodes();
    return send(res, 200, { ok: true });
  }
  return send(res, 405, { message: "méthode" });
}

/** Chemin sûr sous ROOT (pas de « .. », pas de chemin absolu), ou null. */
function safePath(urlPath) {
  const rel = decodeURIComponent(urlPath.replace(/^\/files\/?/, ""));
  if (!/^[\w.\-/ ]*$/.test(rel) || rel.split("/").some((s) => s === ".." || s === ".")) return null;
  const full = resolve(ROOT, rel);
  return full === ROOT || full.startsWith(ROOT + sep) ? full : null;
}

const send = (res, status, body) => {
  res.writeHead(status, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept", "Access-Control-Allow-Methods": "GET, PUT, DELETE, OPTIONS" });
  res.end(body === undefined ? "" : JSON.stringify(body));
};

async function body(req) {
  const chunks = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > MAX) throw Object.assign(new Error("trop gros"), { status: 413 }); chunks.push(c); }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export function makeServer() {
  return createServer(async (req, res) => {
    try {
      if (req.method === "OPTIONS") return send(res, 204);
      const url = new URL(req.url, "http://x");
      if (url.pathname.startsWith("/admin")) return await admin(req, res, url);
      if (!authorized(req)) return send(res, 401, { message: "jeton refusé" });
      const path = url.pathname.startsWith("/files") ? safePath(url.pathname) : null;
      if (!path) return send(res, 400, { message: "chemin invalide" });
      if (GH) {
        const rel = path.slice(ROOT.length + 1).split(sep).join("/") + (url.pathname.endsWith("/") ? "/" : "");
        if (req.method === "DELETE") {
          const { sha: expected } = await body(req);
          if (typeof expected !== "string") return send(res, 400, { message: "sha manquant" });
          return send(res, ...(await github("DELETE", rel, { sha: expected })));
        }
        const payload = req.method === "PUT" ? await body(req) : undefined;
        if (payload && typeof payload.content !== "string") return send(res, 400, { message: "content manquant" });
        if (req.method !== "GET" && req.method !== "PUT") return send(res, 405, { message: "méthode" });
        return send(res, ...(await github(req.method, rel, payload && { content: payload.content, ...(payload.sha ? { sha: payload.sha } : {}) })));
      }
      if (req.method === "GET") {
        if (url.pathname.endsWith("/")) {
          const names = await readdir(path).catch(() => []);
          const rel = path.slice(ROOT.length + 1).split(sep).join("/");
          const out = [];
          for (const name of names) if (name.endsWith(".json")) out.push({ name, path: `${rel}/${name}`, sha: sha(await readFile(join(path, name))) });
          return send(res, 200, out);
        }
        const buf = await readFile(path).catch(() => null);
        return buf ? send(res, 200, { sha: sha(buf), content: buf.toString("base64") }) : send(res, 404, { message: "absent" });
      }
      if (req.method === "PUT") {
        const { content, sha: expected } = await body(req);
        if (typeof content !== "string") return send(res, 400, { message: "content manquant" });
        const current = await readFile(path).catch(() => null);
        // Changé par quelqu'un d'autre depuis sa lecture : refus, rien n'est écrasé.
        if ((current && sha(current) !== expected) || (!current && expected)) return send(res, 409, { message: "conflit" });
        const buf = Buffer.from(content, "base64");
        await mkdir(dirname(path), { recursive: true });
        await writeFile(`${path}.tmp`, buf);
        await rename(`${path}.tmp`, path);
        return send(res, 200, { content: { sha: sha(buf) } });
      }
      if (req.method === "DELETE") {
        const { sha: expected } = await body(req);
        const current = await readFile(path).catch(() => null);
        if (!current) return send(res, 404, { message: "absent" });
        if (sha(current) !== expected) return send(res, 409, { message: "conflit" });
        await unlink(path);
        return send(res, 200, { content: null });
      }
      return send(res, 405, { message: "méthode" });
    } catch (error) {
      return send(res, error.status ?? 500, { message: error.message });
    }
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!TOKENS.length && !ADMIN) { console.error("Donne CADASTRE_TOKENS ou ADMIN_TOKEN (page /admin pour créer les codes)."); process.exit(1); }
  if (TOKENS_FILE.startsWith(ROOT + sep)) { console.error("TOKENS_FILE ne doit pas être dans DATA_DIR (il serait lisible par /files)."); process.exit(1); }
  const port = Number(process.env.PORT ?? 8787);
  makeServer().listen(port, () => console.log(`Cadastre sync : port ${port}, données dans ${ROOT}`));
}
