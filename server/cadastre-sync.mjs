#!/usr/bin/env node
/**
 * Serveur de synchronisation Cadastre : remplace GitHub pour partager atlas et cartes entre mondes.
 * Node 18+, sans dépendance. Fichiers rangés dans DATA_DIR ; accès par jeton (en-tête Authorization).
 *
 *   CADASTRE_TOKENS=jeton1,jeton2 DATA_DIR=./data PORT=8787 node cadastre-sync.mjs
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
