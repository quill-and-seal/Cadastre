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
 * À mettre derrière ton proxy HTTPS : Foundry en HTTPS refuse d'appeler un serveur en HTTP.
 */
import { createServer } from "node:http";
import { createHash, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, readdir, writeFile, rename } from "node:fs/promises";
import { join, resolve, sep, dirname } from "node:path";

const ROOT = resolve(process.env.DATA_DIR ?? "./data");
const TOKENS = (process.env.CADASTRE_TOKENS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const MAX = 20 * 1024 * 1024;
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
  if (!res.ok) return [502, { message: `GitHub ${res.status}` }];
  return [200, { content: { sha: json.content.sha } }];
}

const authorized = (req) => {
  const got = Buffer.from((req.headers.authorization ?? "").replace(/^Bearer\s+/i, ""));
  return TOKENS.some((tk) => { const want = Buffer.from(tk); return want.length === got.length && timingSafeEqual(want, got); });
};

/** Chemin sûr sous ROOT (pas de « .. », pas de chemin absolu), ou null. */
function safePath(urlPath) {
  const rel = decodeURIComponent(urlPath.replace(/^\/files\/?/, ""));
  if (!/^[\w.\-/ ]*$/.test(rel) || rel.split("/").some((s) => s === ".." || s === ".")) return null;
  const full = resolve(ROOT, rel);
  return full === ROOT || full.startsWith(ROOT + sep) ? full : null;
}

const send = (res, status, body) => {
  res.writeHead(status, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept", "Access-Control-Allow-Methods": "GET, PUT, OPTIONS" });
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
      if (!authorized(req)) return send(res, 401, { message: "jeton refusé" });
      const url = new URL(req.url, "http://x");
      const path = url.pathname.startsWith("/files") ? safePath(url.pathname) : null;
      if (!path) return send(res, 400, { message: "chemin invalide" });
      if (GH) {
        const rel = path.slice(ROOT.length + 1).split(sep).join("/") + (url.pathname.endsWith("/") ? "/" : "");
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
      return send(res, 405, { message: "méthode" });
    } catch (error) {
      return send(res, error.status ?? 500, { message: error.message });
    }
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!TOKENS.length) { console.error("CADASTRE_TOKENS est vide : donne au moins un jeton."); process.exit(1); }
  const port = Number(process.env.PORT ?? 8787);
  makeServer().listen(port, () => console.log(`Cadastre sync : port ${port}, données dans ${ROOT}`));
}
