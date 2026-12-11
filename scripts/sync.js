/**
 * Synchronisation entre mondes Foundry par un dépôt GitHub : plusieurs MJ travaillent sur le même
 * atlas et les mêmes cartes, chacun dans son monde. Seules les données légères voyagent (atlas,
 * cartes en JSON) ; chaque MJ refait les scènes chez lui (la génération est déterministe).
 *
 * Dans le dépôt (réglages « Synchronisation ») :
 *   <dossier>/maps/<id>.json    une carte (sans son lien de scène, propre à chaque monde)
 *   <dossier>/atlas/<nom>.json  un atlas : cases, règles, lieux générés (par id de carte)
 * Cartes : la dernière version gagne, sauf si les deux côtés ont changé (conflit : rien n'est
 * écrasé, signalé). Atlas : fusion case par case ; les lieux s'additionnent.
 */
import { MODULE_ID, log } from "./constants.js";
import { createMapEntry, saveMap, readMap, isMapEntry } from "./storage.js";
import { encodeCells, decodeCells, ATLAS_IDS, isAtlasEntry, createAtlasEntry, encodeLayer, decodeLayer } from "./atlas.js";

const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

/* -------------------------------------------- */
/*  Pur (testé)                                 */
/* -------------------------------------------- */

export const toB64 = (s) => encodeCells(new TextEncoder().encode(s));
export const fromB64 = (b64) => { const raw = atob(b64.replace(/\s/g, "")); return new TextDecoder().decode(Uint8Array.from(raw, (c) => c.charCodeAt(0))); };

export function hashText(s) {
  let h = 2166136261;
  for (let k = 0; k < s.length; k++) h = Math.imul(h ^ s.charCodeAt(k), 16777619);
  return (h >>> 0).toString(36);
}

/** Contenu partagé d'une carte : sans son lien de scène, propre à chaque monde. */
export function mapContent(json) {
  const map = JSON.parse(json);
  delete map.sceneId;
  return JSON.stringify(map);
}

/** Fusion à trois : un pixel (ou une case) changé ici depuis la dernière synchro garde la valeur d'ici. */
export function mergeCells(base, local, remote) {
  return local.map((v, k) => (v !== base[k] ? v : remote[k]));
}

/**
 * Tracés ou zones de l'atlas, fusion à trois : ceux d'ici restent (sauf ceux effacés ailleurs depuis
 * la dernière synchro), ceux ajoutés ailleurs arrivent. base : ids connus à la dernière synchro.
 */
export function mergeVectors(local = [], remote = [], base = []) {
  const known = new Set(base), there = new Set(remote.map((v) => v.id)), here = new Set(local.map((v) => v.id));
  return [...local.filter((v) => there.has(v.id) || !known.has(v.id)), ...remote.filter((v) => !here.has(v.id) && !known.has(v.id))];
}

/** Lieux générés : union par case et par id de carte. */
export function mergePlaces(local, remote) {
  const out = structuredClone(local);
  for (const [key, places] of Object.entries(remote ?? {})) {
    const list = (out[key] ??= []);
    for (const p of places) if (p.map && !list.some((q) => q.map === p.map)) list.push(p.x === undefined ? { map: p.map } : { map: p.map, x: p.x, y: p.y });
  }
  return out;
}

/**
 * État d'une carte entre ici et le dépôt.
 *   s : sa synchro (id, sha et hash à la dernière synchro) ; localHash : son contenu actuel ici ;
 *   remoteSha : son sha dans le dépôt (undefined si absente) ; off : « ne pas partager ».
 */
export function mapState({ s, localHash, remoteSha, off }) {
  if (off) return "private";
  if (!s) return "new";
  if (remoteSha === undefined) return "removed";
  const here = localHash !== s.hash, there = remoteSha !== s.sha;
  return here && there ? "conflict" : here ? "local" : there ? "remote" : "ok";
}

/* -------------------------------------------- */
/*  GitHub                                      */
/* -------------------------------------------- */

function config() {
  const repo = game.settings.get(MODULE_ID, "syncRepo").trim(), token = game.settings.get(MODULE_ID, "syncToken").trim();
  // Ton serveur (server/cadastre-sync.mjs) à la place de GitHub, s'il est renseigné.
  const server = game.settings.get(MODULE_ID, "syncServer").trim().replace(/\/$/, "");
  if ((!server && !/^[\w.-]+\/[\w.-]+$/.test(repo)) || !token) throw new Error(t("CADASTRE.Sync.NotConfigured"));
  return { server, repo, token, branch: game.settings.get(MODULE_ID, "syncBranch").trim() || "main", root: game.settings.get(MODULE_ID, "syncPath").trim().replace(/^\/|\/$/g, "") || "cadastre" };
}

/** Même petite API chez GitHub (contenus d'un dépôt) et sur ton serveur. */
async function gh(cfg, path, { method = "GET", body } = {}) {
  const p = path.split("/").map(encodeURIComponent).join("/");
  const url = cfg.server ? `${cfg.server}/files/${p}` : `https://api.github.com/repos/${cfg.repo}/contents/${p}${method === "GET" ? `?ref=${encodeURIComponent(cfg.branch)}` : ""}`;
  const res = await fetch(url, {
    method, headers: { Authorization: `Bearer ${cfg.token}`, Accept: "application/vnd.github+json" },
    body: body && JSON.stringify({ ...body, branch: cfg.branch })
  });
  if (method === "GET" && res.status === 404) return null;
  if (!res.ok) throw new Error(t("CADASTRE.Sync.HttpError", { status: res.status, path }));
  return res.json();
}

const getFile = async (cfg, path) => { const f = await gh(cfg, path); return f && !Array.isArray(f) ? { sha: f.sha, text: fromB64(f.content) } : null; };
const listDir = async (cfg, path) => (await gh(cfg, cfg.server ? `${path}/` : path)) ?? [];
const delFile = (cfg, path, sha) => gh(cfg, path, { method: "DELETE", body: { message: `Cadastre : retire ${path}`, sha } });
const putFile = async (cfg, path, text, sha) => (await gh(cfg, path, { method: "PUT", body: { message: `Cadastre : ${path}`, content: toB64(text), ...(sha ? { sha } : {}) } })).content.sha;

/* -------------------------------------------- */
/*  Synchroniser                                */
/* -------------------------------------------- */

const syncOf = (entry) => entry.getFlag(MODULE_ID, "sync") ?? null;
const isOff = (entry) => !!entry.getFlag(MODULE_ID, "syncOff");
const localHash = (entry) => hashText(mapContent(entry.flags[MODULE_ID].map));
const mapPath = (cfg, id) => `${cfg.root}/maps/${id}.json`;
const entryOfId = (id) => game.journal.find((e) => isMapEntry(e) && syncOf(e)?.id === id);
const remoteMaps = async (cfg) => new Map((await listDir(cfg, `${cfg.root}/maps`)).filter((f) => f.name.endsWith(".json")).map((f) => [f.name.slice(0, -5), f]));

/** Recevoir puis envoyer : cartes d'abord (les lieux de l'atlas renvoient à leurs ids). */
export async function synchronize() {
  const cfg = config(), report = { received: 0, sent: 0, conflicts: [] };
  const version = game.modules.get(MODULE_ID)?.version;
  // Cartes reçues.
  const remote = await remoteMaps(cfg);
  for (const [id, f] of remote) {
    const entry = entryOfId(id);
    if (entry && syncOf(entry).sha === f.sha) continue;
    const remote = await getFile(cfg, f.path);
    const data = JSON.parse(remote.text);
    if (data.version && data.version !== version) report.otherVersion = data.version;
    const content = JSON.stringify(data.map);
    if (!entry) {
      const created = await createMapEntry({ ...data.map, sceneId: null });
      await created.setFlag(MODULE_ID, "sync", { id, sha: remote.sha, hash: hashText(content) });
      report.received++;
      continue;
    }
    const s = syncOf(entry), local = mapContent(entry.flags[MODULE_ID].map);
    if (hashText(local) !== s.hash) { report.conflicts.push(entry.name); continue; }
    await saveMap(entry, { ...data.map, sceneId: readMap(entry).sceneId });
    await entry.setFlag(MODULE_ID, "sync", { id, sha: remote.sha, hash: hashText(content) });
    report.received++;
  }
  // Cartes envoyées (nouvelles ou changées ici).
  for (const entry of game.journal.filter(isMapEntry)) {
    const s = syncOf(entry), content = mapContent(entry.flags[MODULE_ID].map), hash = hashText(content);
    if (isOff(entry) || (s && s.hash === hash)) continue;
    // Retirée du dépôt par un autre MJ : ne revient que si on la renvoie (fenêtre de synchro).
    if (s && !remote.has(s.id)) continue;
    if (s && report.conflicts.includes(entry.name)) continue;
    const id = s?.id ?? foundry.utils.randomID(16), path = `${cfg.root}/maps/${id}.json`;
    const text = JSON.stringify({ version, map: JSON.parse(content) });
    try {
      const sha = await putFile(cfg, path, text, s?.sha);
      await entry.setFlag(MODULE_ID, "sync", { id, sha, hash });
      report.sent++;
    } catch (error) {
      // Changée là-bas entre-temps : sera reçue à la prochaine synchro, rien n'est écrasé.
      log(`Carte non envoyée : ${entry.name}`, error);
      report.conflicts.push(entry.name);
    }
  }
  // Atlas reçus d'ailleurs : créés ici (même image si elle est au même chemin, sinon à choisir).
  const here = new Set(game.journal.filter(isAtlasEntry).map((e) => e.getFlag(MODULE_ID, "atlas").key));
  for (const f of await listDir(cfg, `${cfg.root}/atlas`)) {
    const key = f.name.replace(/\.json$/, "");
    if (!f.name.endsWith(".json") || here.has(key)) continue;
    const d = JSON.parse((await getFile(cfg, f.path)).text);
    await createAtlasEntry(d.name ?? key, { key, src: d.src ?? "", biomeSrc: d.biomeSrc ?? "", img: d.img, grid: d.grid, caseKm: d.caseKm, ids: d.ids, layer: d.layer, rules: d.rules, tol: d.tol });
  }
  // Atlas : fusion case par case, puis envoi.
  for (const doc of game.journal.filter(isAtlasEntry)) await syncAtlas(cfg, doc, version, report);
  return report;
}

/* -------------------------------------------- */
/*  Gérer une carte (fenêtre de synchro)        */
/* -------------------------------------------- */

/** Cartes et atlas, ici et dans le dépôt, avec leur état. */
export async function syncStatus() {
  const cfg = config(), remote = await remoteMaps(cfg), maps = [], seen = new Set();
  for (const entry of game.journal.filter(isMapEntry)) {
    const s = syncOf(entry);
    if (s) seen.add(s.id);
    maps.push({ id: s?.id ?? null, entryId: entry.id, name: entry.name, state: mapState({ s, localHash: localHash(entry), remoteSha: s && remote.get(s.id)?.sha, off: isOff(entry) }) });
  }
  for (const [id, f] of remote) {
    if (seen.has(id)) continue;
    let name = id;
    try { name = JSON.parse((await getFile(cfg, f.path)).text).map?.name ?? id; } catch { /* nom inconnu : l'id */ }
    maps.push({ id, entryId: null, name, state: "remoteOnly" });
  }
  const remoteAtlas = new Set((await listDir(cfg, `${cfg.root}/atlas`)).filter((f) => f.name.endsWith(".json")).map((f) => f.name.slice(0, -5)));
  const atlases = new Map([...remoteAtlas].map((key) => [key, { key, scene: null, remote: true }]));
  for (const doc of game.journal.filter(isAtlasEntry)) {
    const key = doc.getFlag(MODULE_ID, "atlas").key;
    atlases.set(key, { key, scene: doc.name, remote: remoteAtlas.has(key) });
  }
  maps.sort((a, b) => a.name.localeCompare(b.name));
  return { maps, atlases: [...atlases.values()] };
}

/** Prendre la version du dépôt (écrase celle d'ici, garde son lien de scène). */
export async function pullMap(id) {
  const cfg = config(), remote = await getFile(cfg, mapPath(cfg, id));
  if (!remote) throw new Error(t("CADASTRE.Sync.Gone"));
  const data = JSON.parse(remote.text), content = JSON.stringify(data.map);
  let entry = entryOfId(id);
  if (entry) await saveMap(entry, { ...data.map, sceneId: readMap(entry).sceneId });
  else entry = await createMapEntry({ ...data.map, sceneId: null });
  await entry.setFlag(MODULE_ID, "sync", { id, sha: remote.sha, hash: hashText(content) });
}

/** Envoyer la version d'ici, même si le dépôt a changé (écrase celle du dépôt). */
export async function pushMap(entryId) {
  const cfg = config(), entry = game.journal.get(entryId), s = syncOf(entry);
  const id = s?.id ?? foundry.utils.randomID(16), content = mapContent(entry.flags[MODULE_ID].map);
  const current = await getFile(cfg, mapPath(cfg, id));
  const sha = await putFile(cfg, mapPath(cfg, id), JSON.stringify({ version: game.modules.get(MODULE_ID)?.version, map: JSON.parse(content) }), current?.sha);
  await entry.update({ [`flags.${MODULE_ID}.sync`]: { id, sha, hash: hashText(content) }, [`flags.${MODULE_ID}.-=syncOff`]: null });
}

/** Ne plus partager une carte d'ici (ou la partager de nouveau). */
export async function setShared(entryId, shared) {
  const entry = game.journal.get(entryId);
  await entry.update(shared ? { [`flags.${MODULE_ID}.-=syncOff`]: null } : { [`flags.${MODULE_ID}.syncOff`]: true, [`flags.${MODULE_ID}.-=sync`]: null });
}

/** Retirer une carte du dépôt (pour tous les MJ) ; la copie d'ici reste, non partagée. */
export async function removeRemote(id) {
  const cfg = config(), remote = await getFile(cfg, mapPath(cfg, id));
  if (remote) await delFile(cfg, mapPath(cfg, id), remote.sha);
  const entry = entryOfId(id);
  if (entry) await setShared(entry.id, false);
}

async function syncAtlas(cfg, doc, version, report) {
  const local = doc.getFlag(MODULE_ID, "atlas"), meta = doc.getFlag(MODULE_ID, "atlasSync") ?? {};
  const path = `${cfg.root}/atlas/${local.key}.json`, L = local.layer ?? { w: 1, h: 1, rle: "" }, n = L.w * L.h;
  const remote = await getFile(cfg, path), remoteData = remote ? JSON.parse(remote.text) : null;
  // Biomes de l'autre liste de codes : remis dans l'ordre actuel.
  const remap = (ids) => (ids ?? ATLAS_IDS).map((id) => Math.max(0, ATLAS_IDS.indexOf(id)));
  const read = (layer, ids) => { const m = remap(ids); return decodeLayer(layer?.rle, n).map((c) => m[c] ?? 0); };
  let px = read(L, local.ids), gen = local.gen ?? {}, lines = local.lines ?? [], zones = local.zones ?? [];
  if (remoteData && remote.sha !== meta.sha) {
    // Fusion pixel par pixel : ce qui a été peint ici depuis la dernière synchro reste, le reste vient d'ailleurs.
    if (remoteData.layer?.w === L.w && remoteData.layer?.h === L.h) {
      const base = meta.base ? decodeLayer(meta.base, n) : new Uint8Array(n);
      px = mergeCells(base, px, read(remoteData.layer, remoteData.ids));
    }
    gen = mergePlaces(gen, remoteData.gen);
    const m = remap(remoteData.ids);
    lines = mergeVectors(lines, remoteData.lines, meta.vec);
    zones = mergeVectors(zones, (remoteData.zones ?? []).map((z) => ({ ...z, code: m[z.code] ?? 0 })), meta.vec);
    report.received++;
  }
  // Lieux : chacun relié à sa carte d'ici par l'id de synchro.
  const byId = new Map(game.journal.filter(isMapEntry).map((e) => [syncOf(e)?.id, e]));
  for (const places of Object.values(gen)) for (const p of places) {
    if (!p.map && p.entry) p.map = syncOf(game.journal.get(p.entry) ?? {})?.id;
    const e = p.map && byId.get(p.map);
    if (e) { p.entry = e.id; p.scene = readMap(e).sceneId ?? p.scene ?? null; }
  }
  // La grille et l'image voyagent aussi (l'image elle-même reste dans chaque monde, au même chemin).
  const layer = { w: L.w, h: L.h, rle: encodeLayer(px) };
  const shared = {
    version, key: local.key, name: doc.name, src: local.src, biomeSrc: local.biomeSrc ?? "", img: local.img, grid: local.grid, caseKm: local.caseKm, ids: ATLAS_IDS, layer, rules: local.rules, tol: local.tol, lines, zones,
    gen: Object.fromEntries(Object.entries(gen).map(([k, ps]) => [k, ps.filter((p) => p.map).map((p) => (p.x === undefined ? { map: p.map } : { map: p.map, x: p.x, y: p.y }))]))
  };
  const text = JSON.stringify(shared);
  let sha = remote?.sha;
  if (!remoteData || text !== JSON.stringify({ ...remoteData, version })) {
    sha = await putFile(cfg, path, text, remote?.sha);
    report.sent++;
  }
  await doc.update({ [`flags.${MODULE_ID}.atlas`]: { ...local, layer, ids: ATLAS_IDS, gen, lines, zones }, [`flags.${MODULE_ID}.atlasSync`]: { sha, base: layer.rle, vec: [...lines, ...zones].map((v) => v.id) } });
}

export function registerSync() {
  const reg = (key, data) => game.settings.register(MODULE_ID, key, { name: `CADASTRE.Sync.${key}`, hint: `CADASTRE.Sync.${key}Hint`, config: true, type: String, ...data });
  reg("syncServer", { scope: "world", default: "" });
  reg("syncRepo", { scope: "world", default: "" });
  reg("syncBranch", { scope: "world", default: "main" });
  reg("syncPath", { scope: "world", default: "cadastre" });
  // Jeton propre à chaque MJ, gardé dans son navigateur.
  reg("syncToken", { scope: "client", default: "" });
}
