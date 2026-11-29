/**
 * Atlas : une grande fenêtre, comme l'éditeur de cartes. On y importe l'image d'une carte monde, on
 * règle la grille par-dessus (hexagones ou carrés, échelle mesurée sur l'image, décalage), on peint
 * un biome par case, à la main ou d'après les couleurs de l'image, puis on génère la carte Cadastre
 * (et sa scène) d'une case. La carte monde ne devient une scène Foundry que si on le demande.
 * Données : drapeau « atlas » d'une entrée de journal (dossier Cadastre).
 *   { v: 2, key, src, img: [w, h], grid: { type: hexr|hexq|square, size (px de l'image), x, y }, caseKm,
 *     rows, cols, i0, j0, ids: [biome par code], cells: base64 (un octet par case),
 *     rules: [[couleur, code]], tol, gen: { "i,j": [{ map, scene, entry }] }, scene }
 * key : nom de l'atlas, le même dans tous les mondes qui le partagent (synchro, graines).
 */
import { MODULE_ID } from "./constants.js";
import { BIOMES, applyBiome } from "./biomes.js";
import { mulberry32 } from "./catalog.js";
import { createMap, isEmpty } from "./model.js";
import { createMapEntry, saveMap, readMap, ensureFolder } from "./storage.js";
import { exportMap } from "./export.js";

/** Codes des cases : 0 rien, 1 eau, puis les biomes de Cadastre. */
export const ATLAS_IDS = [null, "water", ...BIOMES.map((b) => b.id)];
const COLORS = { water: "#2f63a0", broadleaf: "#4f8a38", conifer: "#1f5a3c", marsh: "#6b7a3c", jungle: "#1d8a3a" };
const DEFAULT_RULES = [["#2f63a0", 1], ["#224e84", 1], ["#4f8a38", 2], ["#1f5a3c", 3], ["#6b7a3c", 4], ["#1d8a3a", 5]];

/* -------------------------------------------- */
/*  Données (pures, testées)                    */
/* -------------------------------------------- */

export function encodeCells(cells) {
  let s = "";
  for (let k = 0; k < cells.length; k += 0x8000) s += String.fromCharCode(...cells.subarray(k, k + 0x8000));
  return btoa(s);
}

export function decodeCells(b64, n) {
  const out = new Uint8Array(n);
  if (!b64) return out;
  const s = atob(b64);
  for (let k = 0; k < Math.min(n, s.length); k++) out[k] = s.charCodeAt(k);
  return out;
}

/** Remplit la zone d'un même code autour de i (voisins donnés par neighbors(i)). */
export function floodFill(cells, i, to, neighbors) {
  const from = cells[i];
  if (from === to) return;
  const stack = [i];
  cells[i] = to;
  while (stack.length) for (const n of neighbors(stack.pop())) if (cells[n] === from) { cells[n] = to; stack.push(n); }
}

/** Code du biome le plus proche d'une couleur [r, g, b], ou 0 au-delà de la tolérance. */
export function nearestRule(rgb, rules, tol) {
  let best = 0, bd = tol;
  for (const [hex, code] of rules) {
    const c = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
    const d = Math.hypot(rgb[0] - c[0], (rgb[1] - c[1]) * 1.2, rgb[2] - c[2]);
    if (d < bd) { bd = d; best = code; }
  }
  return best;
}

/** Nom d'atlas : lettres, chiffres et tirets (nom de fichier dans le dépôt partagé). */
export const atlasKey = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "atlas";

/** Graine stable d'un lieu d'une case : la même dans tous les mondes qui partagent l'atlas. */
export function placeSeed(key, i, j, n) {
  let h = 2166136261;
  for (const ch of `${key}:${i},${j}:${n}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}


/* -------------------------------------------- */
/*  Grille (pure, testée)                       */
/* -------------------------------------------- */
// Une case fait size de centre à centre. hexr : hexagones pointe en haut, rangées impaires décalées
// d'une demi-case à droite ; hexq : côté en haut, colonnes impaires décalées d'une demi-case vers le bas
// (les grilles « impaires » de Foundry). x, y : coin haut gauche de la case 0·0, en px de l'image.

const R3 = Math.sqrt(3);

/** Période de la grille : la décaler d'autant redonne la même grille (parité des rangées comprise). */
export function gridPeriod(g) {
  if (g.type === "square") return [g.size, g.size];
  return g.type === "hexq" ? [g.size * R3, g.size] : [g.size, g.size * R3];
}

export function cellCenter(g, i, j) {
  const s = g.size;
  if (g.type === "square") return [g.x + (j + 0.5) * s, g.y + (i + 0.5) * s];
  if (g.type === "hexq") return [g.x + s / R3 + j * s * R3 / 2, g.y + s / 2 + i * s + (j & 1) * s / 2];
  return [g.x + s / 2 + j * s + (i & 1) * s / 2, g.y + s / R3 + i * s * R3 / 2];
}

/** Case sous un point : le centre le plus proche parmi les voisines de l'estimation. */
export function cellAt(g, x, y) {
  const s = g.size;
  if (g.type === "square") return { i: Math.floor((y - g.y) / s), j: Math.floor((x - g.x) / s) };
  const [ei, ej] = g.type === "hexq"
    ? [Math.round((y - g.y - s / 2) / s), Math.round((x - g.x - s / R3) / (s * R3 / 2))]
    : [Math.round((y - g.y - s / R3) / (s * R3 / 2)), Math.round((x - g.x - s / 2) / s)];
  let best = null, bd = Infinity;
  for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
    const [cx, cy] = cellCenter(g, ei + di, ej + dj), d = (cx - x) ** 2 + (cy - y) ** 2;
    if (d < bd) { bd = d; best = { i: ei + di, j: ej + dj }; }
  }
  return best;
}

export function cellVertices(g, i, j) {
  const [cx, cy] = cellCenter(g, i, j), s = g.size;
  if (g.type === "square") return [cx - s / 2, cy - s / 2, cx + s / 2, cy - s / 2, cx + s / 2, cy + s / 2, cx - s / 2, cy + s / 2];
  const r = s / R3, a0 = g.type === "hexq" ? 0 : -Math.PI / 2, out = [];
  for (let k = 0; k < 6; k++) out.push(cx + r * Math.cos(a0 + k * Math.PI / 3), cy + r * Math.sin(a0 + k * Math.PI / 3));
  return out;
}

/** Cases voisines (côté commun) : à une case de distance, centre à centre. */
export function cellNeighbors(g, i, j) {
  const [cx, cy] = cellCenter(g, i, j), out = [];
  for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
    if (!di && !dj) continue;
    const [x, y] = cellCenter(g, i + di, j + dj);
    if (Math.hypot(x - cx, y - cy) < g.size * 1.05) out.push({ i: i + di, j: j + dj });
  }
  return out;
}

/** Cases qui couvrent l'image (avec une case de marge). */
export function gridBounds(g, w, h) {
  const pts = [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => cellAt(g, x, y));
  const i0 = Math.min(...pts.map((p) => p.i)) - 1, j0 = Math.min(...pts.map((p) => p.j)) - 1;
  return { i0, j0, rows: Math.max(...pts.map((p) => p.i)) + 2 - i0, cols: Math.max(...pts.map((p) => p.j)) + 2 - j0 };
}

/** Taille d'une case d'après une distance mesurée : px pixels de l'image font km, une case fait caseKm. */
export const sizeFromMeasure = (px, km, caseKm) => (px / km) * caseKm;


/* -------------------------------------------- */
/*  Atlas (données d'une entrée de journal)     */
/* -------------------------------------------- */

const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
const esc = (s) => foundry.utils.escapeHTML?.(String(s)) ?? String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const biomeName = (code) => (code === 1 ? t("CADASTRE.Atlas.Water") : code ? t(`CADASTRE.Biomes.${ATLAS_IDS[code]}`) : t("CADASTRE.Atlas.None"));

export const isAtlasEntry = (e) => !!e?.flags?.[MODULE_ID]?.atlas?.key;

/** Nouvelle entrée d'atlas (dossier Cadastre). data : ce qui est connu (synchro), le reste par défaut. */
export async function createAtlasEntry(name, data = {}) {
  const folder = await ensureFolder();
  return CONFIG.JournalEntry.documentClass.create({
    name, folder: folder?.id ?? null, ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE },
    flags: { [MODULE_ID]: { atlas: { v: 2, key: atlasKey(name), grid: { type: "hexr", size: 50, x: 0, y: 0 }, caseKm: 5, ...data } } }
  });
}

export class Atlas {
  constructor(doc) {
    this.doc = doc;
    const f = doc.getFlag(MODULE_ID, "atlas") ?? {};
    this.key = f.key ?? atlasKey(doc.name);
    this.src = f.src ?? "";
    this.img = f.img ?? [1000, 800];
    this.grid = { type: "hexr", size: 50, x: 0, y: 0, ...f.grid };
    this.caseKm = f.caseKm ?? 5;
    this.rules = f.rules ?? DEFAULT_RULES.map((r) => [...r]);
    this.tol = f.tol ?? 70;
    this.gen = f.gen ?? {};
    this.scene = f.scene ?? null;
    this.undo = [];
    this.layout();
    // Codes enregistrés avec une autre liste de biomes : remis dans l'ordre actuel.
    if (f.cells && f.rows === this.rows && f.cols === this.cols && f.i0 === this.i0 && f.j0 === this.j0) {
      const remap = (f.ids ?? ATLAS_IDS).map((id) => Math.max(0, ATLAS_IDS.indexOf(id)));
      this.cells = decodeCells(f.cells, this.rows * this.cols).map((c) => remap[c] ?? 0);
    }
  }

  /** Cases couvrant l'image ; les vertices sont gardés pour le dessin. */
  layout() {
    Object.assign(this, gridBounds(this.grid, this.img[0], this.img[1]));
    this.cells = new Uint8Array(this.rows * this.cols);
    this.verts = [];
    for (let k = 0; k < this.cells.length; k++) { const { i, j } = this.offset(k); this.verts.push(cellVertices(this.grid, i, j)); }
  }

  /** Nouvelle grille (échelle, décalage, forme) : chaque nouvelle case prend le biome de l'ancienne sous son centre. */
  regrid(grid) {
    const old = { grid: this.grid, cells: this.cells, index: this.index.bind({ ...this }) };
    const [px, py] = gridPeriod(grid);
    this.grid = { ...grid, x: ((grid.x % px) + px) % px, y: ((grid.y % py) + py) % py };
    this.layout();
    for (let k = 0; k < this.cells.length; k++) {
      const { i, j } = this.offset(k), [x, y] = cellCenter(this.grid, i, j), o = cellAt(old.grid, x, y), n = old.index(o.i, o.j);
      if (n >= 0) this.cells[k] = old.cells[n];
    }
    this.undo = [];
    // Les lieux générés gardent leur case (i, j) : ils ne suivent pas la grille.
  }

  index(i, j) {
    const r = i - this.i0, c = j - this.j0;
    return r < 0 || c < 0 || r >= this.rows || c >= this.cols ? -1 : r * this.cols + c;
  }

  offset(k) {
    return { i: this.i0 + Math.floor(k / this.cols), j: this.j0 + (k % this.cols) };
  }

  at(x, y) { const { i, j } = cellAt(this.grid, x, y); return this.index(i, j); }

  neighbors = (k) => { const { i, j } = this.offset(k); return cellNeighbors(this.grid, i, j).map((o) => this.index(o.i, o.j)).filter((n) => n >= 0); };

  within(k, radius) {
    const seen = new Set([k]);
    let ring = [k];
    for (let r = 0; r < radius; r++) {
      const next = [];
      for (const q of ring) for (const n of this.neighbors(q)) if (!seen.has(n)) { seen.add(n); next.push(n); }
      ring = next;
    }
    return [...seen];
  }

  pushUndo() {
    this.undo.push(this.cells.slice());
    if (this.undo.length > 30) this.undo.shift();
  }

  data() {
    return {
      v: 2, key: this.key, src: this.src, img: this.img, grid: this.grid, caseKm: this.caseKm,
      rows: this.rows, cols: this.cols, i0: this.i0, j0: this.j0, ids: ATLAS_IDS,
      cells: encodeCells(this.cells), rules: this.rules, tol: this.tol, gen: this.gen, scene: this.scene
    };
  }

  save() {
    return this.doc.update({ [`flags.${MODULE_ID}.atlas`]: this.data() });
  }

  /** Couleurs de l'image, échantillonnées autour du centre de chaque case. */
  detect(pixels) {
    const { data, width, height } = pixels, k = this.grid.size * 0.25;
    this.pushUndo();
    for (let n = 0; n < this.cells.length; n++) {
      const { i, j } = this.offset(n), [cx, cy] = cellCenter(this.grid, i, j);
      let r = 0, g = 0, b = 0, m = 0;
      for (const [dx, dy] of [[0, 0], [k, 0], [-k, 0], [0, k], [0, -k]]) {
        const px = Math.round(cx + dx), py = Math.round(cy + dy);
        if (px < 0 || py < 0 || px >= width || py >= height) continue;
        const o = (py * width + px) * 4;
        r += data[o]; g += data[o + 1]; b += data[o + 2]; m++;
      }
      this.cells[n] = m ? nearestRule([r / m, g / m, b / m], this.rules, this.tol) : 0;
    }
  }

  /** Génère la carte d'une case (un nouveau lieu si la case en a déjà un). */
  async generate(k) {
    const code = this.cells[k], { i, j } = this.offset(k), key = `${i},${j}`;
    if (code === 1) throw new Error(t("CADASTRE.Atlas.WaterCell"));
    const places = this.gen[key] ?? [];
    const n = places.length;
    const map = createMap({
      name: `${this.doc.name} — ${i}·${j}${n ? ` (${n + 1})` : ""}`,
      width: game.settings.get(MODULE_ID, "atlasMapWidth"),
      height: game.settings.get(MODULE_ID, "atlasMapHeight")
    });
    if (code) applyBiome(map, ATLAS_IDS[code], mulberry32(placeSeed(this.key, i, j, n)));
    if (isEmpty(map)) throw new Error(t("CADASTRE.Atlas.NoBiome"));
    const entry = await createMapEntry(map);
    const { scene } = await exportMap(map, { sourceId: entry.id });
    const stored = readMap(entry);
    stored.sceneId = scene.id;
    await saveMap(entry, stored);
    this.gen[key] = [...places, { scene: scene.id, entry: entry.id }];
    await this.save();
    return scene;
  }

  /**
   * La carte monde en scène Foundry : même image, même grille. Foundry veut des cases entières (et pas
   * trop petites) : la scène est mise à l'échelle d'autant ; l'image est décalée d'une période au plus
   * pour que la grille de la scène tombe sur celle de l'atlas.
   */
  async createScene() {
    const g = this.grid, S = Math.max(CONST.GRID_MIN_SIZE ?? 20, Math.round(g.size)), f = S / g.size;
    const [px, py] = gridPeriod(g), u0 = g.x % px ? (g.x % px) - px : 0, v0 = g.y % py ? (g.y % py) - py : 0;
    const type = { hexr: CONST.GRID_TYPES.HEXODDR, hexq: CONST.GRID_TYPES.HEXODDQ, square: CONST.GRID_TYPES.SQUARE }[g.type];
    const scene = await Scene.implementation.create({
      name: this.doc.name, width: Math.round(this.img[0] * f), height: Math.round(this.img[1] * f), padding: 0,
      background: { src: this.src, offsetX: Math.round(-u0 * f), offsetY: Math.round(-v0 * f) },
      grid: { type, size: S, distance: this.caseKm, units: "km" }, tokenVision: false
    });
    this.scene = scene.id;
    await this.save();
    return scene;
  }
}

/* -------------------------------------------- */
/*  Fenêtre                                     */
/* -------------------------------------------- */

// Hors de Foundry (tests), une classe vide suffit.
const ApplicationV2 = globalThis.foundry?.applications?.api?.ApplicationV2 ?? class {};
const PAINT_TOOLS = ["brush", "fill", "erase", "pick", "select"];
const GRID_TYPES = ["hexr", "hexq", "square"];
const loadImage = (src) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
const filePicker = (current, callback) => {
  const FP = foundry.applications.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
  new FP({ type: "image", current, callback }).render(true);
};

export class AtlasApp extends ApplicationV2 {
  static instance = null;

  static DEFAULT_OPTIONS = {
    id: "cadastre-atlas",
    classes: ["cadastre-atlas"],
    window: { title: "CADASTRE.Atlas.Title", icon: "fa-solid fa-earth-europe", resizable: true },
    position: { width: 1400, height: 860 },
    actions: {
      tool: AtlasApp.#onTool,
      biome: AtlasApp.#onBiome,
      delRule: AtlasApp.#onDelRule,
      detect: AtlasApp.#onDetect,
      undo: AtlasApp.#onUndo,
      generate: AtlasApp.#onGenerate,
      openPlace: AtlasApp.#onOpenPlace,
      applyScale: AtlasApp.#onApplyScale,
      changeImage: AtlasApp.#onChangeImage,
      scene: AtlasApp.#onScene,
      fit: function () { this.#fit(); this.#draw(); },
      newAtlas: async function () { await this.close(); return AtlasApp.create(); }
    }
  };

  /** Le seul atlas du monde, ou au choix ; sans atlas, en crée un. */
  static async open() {
    if (!game.user.isGM) return ui.notifications.warn(t("CADASTRE.GMOnly"));
    if (this.instance?.rendered) return this.instance.bringToFront();
    const docs = game.journal.filter(isAtlasEntry);
    if (!docs.length) return this.create();
    if (docs.length === 1) return this.openDoc(docs[0]);
    const res = await foundry.applications.api.DialogV2.wait({
      window: { title: t("CADASTRE.Atlas.Title"), icon: "fa-solid fa-earth-europe" },
      content: `<select name="atlas" style="width:100%">${docs.map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join("")}</select>`,
      buttons: [
        { action: "open", label: t("CADASTRE.Atlas.Open"), icon: "fa-solid fa-folder-open", default: true, callback: (e, b) => b.form.elements.atlas.value },
        { action: "new", label: t("CADASTRE.Atlas.New.Button"), icon: "fa-solid fa-plus" }
      ],
      rejectClose: false
    });
    if (res === "new") return this.create();
    const doc = game.journal.get(res);
    if (doc) this.openDoc(doc);
  }

  static openDoc(doc, options = {}) {
    if (this.instance?.rendered) {
      if (this.instance.atlas.doc === doc) return this.instance.bringToFront();
      this.instance.close();
    }
    this.instance = new this({ doc, ...options });
    return this.instance.render({ force: true });
  }

  /** Nouvel atlas : un nom, une image, une forme de grille. L'échelle se règle ensuite dans la fenêtre. */
  static async create() {
    const res = await foundry.applications.api.DialogV2.wait({
      window: { title: t("CADASTRE.Atlas.New.Title"), icon: "fa-solid fa-earth-europe" },
      position: { width: 460 },
      content: `<div class="cad-atlas-new">
        <label>${esc(t("CADASTRE.Atlas.New.Name"))} <input type="text" name="name" value="${esc(t("CADASTRE.Atlas.New.DefaultName"))}"></label>
        <label>${esc(t("CADASTRE.Atlas.New.Image"))} <span class="cad-atlas-pick"><input type="text" name="src" placeholder="worlds/…/carte.webp"><button type="button" data-pick><i class="fa-solid fa-file-image"></i></button></span></label>
        <label>${esc(t("CADASTRE.Atlas.Grid.Type"))} <select name="type">${GRID_TYPES.map((g) => `<option value="${g}">${esc(t(`CADASTRE.Atlas.Grid.${g}`))}</option>`).join("")}</select></label>
      </div>`,
      buttons: [{ action: "create", label: t("CADASTRE.Atlas.New.Create"), icon: "fa-solid fa-earth-europe", default: true, callback: (e, b) => Object.fromEntries(new FormData(b.form)) }],
      rejectClose: false,
      render: (event, dialog) => {
        const root = dialog.element ?? dialog;
        root.querySelector("[data-pick]")?.addEventListener("click", () => {
          const input = root.querySelector("[name=src]");
          filePicker(input.value, (path) => { input.value = path; });
        });
      }
    });
    if (!res || typeof res !== "object") return;
    const src = String(res.src ?? "").trim();
    if (!src) return ui.notifications.warn(t("CADASTRE.Atlas.New.NoImage"));
    const img = await loadImage(src);
    if (!img?.naturalWidth) return ui.notifications.error(t("CADASTRE.Atlas.New.BadImage"));
    const name = String(res.name ?? "").trim() || t("CADASTRE.Atlas.New.DefaultName");
    // Grille provisoire d'une quarantaine de cases en largeur.
    const doc = await createAtlasEntry(name, { src, img: [img.naturalWidth, img.naturalHeight], grid: { type: GRID_TYPES.includes(res.type) ? res.type : "hexr", size: img.naturalWidth / 40, x: 0, y: 0 } });
    return this.openDoc(doc, { fresh: true });
  }

  constructor(options = {}) {
    super(options);
    this.atlas = new Atlas(options.doc);
    this.tool = options.fresh ? "measure" : "brush";
    this.paint = 2;
    this.radius = 1;
    this.alpha = 0.5;
    this.selected = -1;
    this.measure = null;
  }

  get title() {
    return `${t("CADASTRE.Atlas.Title")} — ${this.atlas.doc.name}`;
  }

  /* ---------- Vue : l'image et la grille ---------- */

  #view = { s: 1, x: 0, y: 0 };
  #image = null;
  #pixels = null;
  #drag = null;
  #frame = 0;
  #ro = null;
  #dirty = false;
  #sized = false;
  #msg = null;
  #up = (e) => this.#pointerUp(e);

  #setupView(content) {
    const view = content.querySelector(".cad-atlas-view");
    this.cv = view.querySelector("canvas");
    this.ctx = this.cv.getContext("2d");
    this.#msg = view.querySelector(".cad-atlas-msg");
    this.#ro = new ResizeObserver(() => { this.#resize(); if (!this.#sized) { this.#sized = true; this.#fit(); } this.#draw(); });
    this.#ro.observe(view);
    this.cv.addEventListener("pointerdown", (e) => this.#pointerDown(e));
    this.cv.addEventListener("pointermove", (e) => this.#pointerMove(e));
    this.cv.addEventListener("wheel", (e) => this.#wheel(e), { passive: false });
    this.cv.addEventListener("contextmenu", (e) => e.preventDefault());
    window.addEventListener("pointerup", this.#up);
    content.addEventListener("change", (e) => this.#onChange(e.target));
    this.#loadImage();
  }

  async #loadImage() {
    const a = this.atlas, msg = this.#msg;
    this.#image = null; this.#pixels = null;
    const img = a.src ? await loadImage(a.src) : null;
    msg.textContent = img ? "" : t("CADASTRE.Atlas.NoImage", { src: a.src || "—" });
    if (!img) return this.#draw();
    this.#image = img;
    // Image remplacée (ou d'une autre taille chez un autre MJ) : la grille garde son échelle.
    if (img.naturalWidth !== a.img[0] || img.naturalHeight !== a.img[1]) {
      a.img = [img.naturalWidth, img.naturalHeight];
      a.regrid(a.grid);
      this.#changed(true);
    }
    this.#fit();
    this.#draw();
  }

  /** Pixels de l'image (détection, pipette), lus une fois. */
  #imageData() {
    if (!this.#image) throw new Error(t("CADASTRE.Atlas.NoImage", { src: this.atlas.src || "—" }));
    if (!this.#pixels) {
      const c = document.createElement("canvas");
      c.width = this.#image.naturalWidth; c.height = this.#image.naturalHeight;
      const g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(this.#image, 0, 0);
      this.#pixels = g.getImageData(0, 0, c.width, c.height);
    }
    return this.#pixels;
  }

  #resize() {
    const r = this.cv.parentElement.getBoundingClientRect(), d = devicePixelRatio || 1;
    this.cv.width = Math.max(1, Math.round(r.width * d)); this.cv.height = Math.max(1, Math.round(r.height * d));
  }

  #fit() {
    const r = this.cv.parentElement.getBoundingClientRect(), [w, h] = this.atlas.img;
    const s = Math.min(r.width / w, r.height / h) * 0.96;
    this.#view = { s, x: (r.width - w * s) / 2, y: (r.height - h * s) / 2 };
  }

  #toImage(e) {
    const r = this.cv.getBoundingClientRect(), v = this.#view;
    return { x: (e.clientX - r.left - v.x) / v.s, y: (e.clientY - r.top - v.y) / v.s };
  }

  #draw() {
    if (this.#frame || !this.ctx) return;
    this.#frame = requestAnimationFrame(() => { this.#frame = 0; this.#paint(); });
  }

  #paint() {
    const { ctx, cv } = this, a = this.atlas, v = this.#view, d = devicePixelRatio || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#1b1a17"; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(d * v.s, 0, 0, d * v.s, d * v.x, d * v.y);
    if (this.#image) ctx.drawImage(this.#image, 0, 0, a.img[0], a.img[1]);
    else { ctx.strokeStyle = "#777"; ctx.lineWidth = 2 / v.s; ctx.strokeRect(0, 0, a.img[0], a.img[1]); }
    // Pendant qu'on déplace la grille : elle suit la souris, l'image reste.
    const g = this.#drag?.grid;
    if (g) ctx.translate(g.dx, g.dy);
    const poly = (k) => { const p = a.verts[k]; ctx.moveTo(p[0], p[1]); for (let n = 2; n < p.length; n += 2) ctx.lineTo(p[n], p[n + 1]); ctx.closePath(); };
    const byCode = new Map();
    for (let k = 0; k < a.cells.length; k++) if (a.cells[k]) (byCode.get(a.cells[k]) ?? byCode.set(a.cells[k], []).get(a.cells[k])).push(k);
    ctx.globalAlpha = this.alpha;
    for (const [code, ks] of byCode) { ctx.beginPath(); for (const k of ks) poly(k); ctx.fillStyle = COLORS[ATLAS_IDS[code]] ?? "#888"; ctx.fill(); }
    ctx.globalAlpha = 1;
    // Lignes de la grille, si les cases sont assez grandes à l'écran.
    if (a.grid.size * v.s >= 6) {
      ctx.beginPath(); for (let k = 0; k < a.verts.length; k++) poly(k);
      ctx.lineWidth = 1 / v.s; ctx.strokeStyle = g || this.tool === "measure" ? "rgba(255,240,200,0.7)" : "rgba(0,0,0,0.35)"; ctx.stroke();
    }
    // Lieux générés : un point doré ; case choisie : contour.
    ctx.fillStyle = "#d6a84a";
    for (const key of Object.keys(a.gen)) {
      const [i, j] = key.split(",").map(Number), [x, y] = cellCenter(a.grid, i, j);
      ctx.beginPath(); ctx.arc(x, y, a.grid.size * 0.15, 0, Math.PI * 2); ctx.fill();
    }
    if (this.selected >= 0) { ctx.beginPath(); poly(this.selected); ctx.lineWidth = 3 / v.s; ctx.strokeStyle = "#d6a84a"; ctx.stroke(); }
    if (g) ctx.translate(-g.dx, -g.dy);
    // Distance mesurée pour l'échelle.
    const [p, q] = this.measure ?? [];
    ctx.fillStyle = ctx.strokeStyle = "#e04040"; ctx.lineWidth = 3 / v.s;
    if (p) { ctx.beginPath(); ctx.arc(p.x, p.y, 5 / v.s, 0, Math.PI * 2); ctx.fill(); }
    if (q) { ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); ctx.beginPath(); ctx.arc(q.x, q.y, 5 / v.s, 0, Math.PI * 2); ctx.fill(); }
  }

  /* ---------- Souris ---------- */

  #pointerDown(e) {
    const a = this.atlas;
    if (e.button === 1 || e.button === 2) {
      this.#drag = { pan: true, sx: e.clientX, sy: e.clientY, vx: this.#view.x, vy: this.#view.y };
      return e.preventDefault();
    }
    if (e.button !== 0) return;
    const p = this.#toImage(e), k = a.at(p.x, p.y);
    if (this.tool === "measure") {
      this.measure = !this.measure || this.measure.length === 2 ? [p] : [this.measure[0], p];
      this.#draw();
      return this.render();
    }
    if (this.tool === "move") { this.#drag = { grid: { sx: e.clientX, sy: e.clientY, dx: 0, dy: 0 } }; return; }
    if (this.tool === "select") { this.selected = k; this.#draw(); return this.render(); }
    if (this.tool === "pick") return this.#pick(p);
    if (k < 0) return;
    a.pushUndo();
    if (this.tool === "fill") { floodFill(a.cells, k, this.paint, a.neighbors); this.#changed(); return this.#draw(); }
    this.#drag = { paint: new Set() };
    this.#paintAt(k);
  }

  #pointerMove(e) {
    const dr = this.#drag;
    if (!dr) return;
    if (dr.pan) { this.#view.x = dr.vx + e.clientX - dr.sx; this.#view.y = dr.vy + e.clientY - dr.sy; return this.#draw(); }
    if (dr.grid) { dr.grid.dx = (e.clientX - dr.grid.sx) / this.#view.s; dr.grid.dy = (e.clientY - dr.grid.sy) / this.#view.s; return this.#draw(); }
    if (dr.paint) { const p = this.#toImage(e); this.#paintAt(this.atlas.at(p.x, p.y)); }
  }

  #pointerUp() {
    const dr = this.#drag;
    this.#drag = null;
    if (!dr) return;
    if (dr.grid) {
      const a = this.atlas;
      if (dr.grid.dx || dr.grid.dy) { a.regrid({ ...a.grid, x: a.grid.x + dr.grid.dx, y: a.grid.y + dr.grid.dy }); this.selected = -1; this.#changed(true); }
      this.#draw();
      return this.render();
    }
    if (dr.paint) this.#changed();
  }

  #paintAt(k) {
    if (k < 0) return;
    const set = this.#drag.paint, a = this.atlas;
    for (const n of a.within(k, this.radius)) { if (set.has(n)) continue; set.add(n); a.cells[n] = this.tool === "erase" ? 0 : this.paint; }
    this.#draw();
  }

  #wheel(e) {
    e.preventDefault();
    const r = this.cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, v = this.#view;
    const s = Math.min(40, Math.max(0.02, v.s * Math.exp(-e.deltaY * 0.0015)));
    this.#view = { s, x: mx - ((mx - v.x) * s) / v.s, y: my - ((my - v.y) * s) / v.s };
    this.#draw();
  }

  /** Pipette : la couleur de l'image sous le curseur devient une règle (pour le biome choisi). */
  #pick(p) {
    try {
      const { data, width, height } = this.#imageData(), x = Math.round(p.x), y = Math.round(p.y);
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      const o = (y * width + x) * 4;
      this.atlas.rules.push([`#${[0, 1, 2].map((n) => data[o + n].toString(16).padStart(2, "0")).join("")}`, this.paint]);
      this.#changed(); this.render();
    } catch (error) { ui.notifications.error(error.message); }
  }

  /** Enregistre (tout de suite si la grille a changé, sinon un peu après). */
  #changed(now = false) {
    this.#dirty = true;
    if (now) return this.#flush();
    this.#later();
  }
  #later = globalThis.foundry?.utils?.debounce?.(() => this.#flush(), 800) ?? (() => {});
  async #flush() {
    if (!this.#dirty) return;
    this.#dirty = false;
    await this.atlas.save();
  }

  /* ---------- Panneau ---------- */

  async _renderHTML() {
    const root = document.createElement("div");
    root.className = "cad-atlas-root";
    root.innerHTML = `<div class="cad-atlas-view"><canvas></canvas><div class="cad-atlas-msg"></div>
        <div class="cad-atlas-help">${esc(t("CADASTRE.Atlas.Help"))}</div></div>
      <div class="cad-atlas-side cad-atlas">${this.#panel()}</div>`;
    return root;
  }

  _replaceHTML(result, content) {
    const side = content.querySelector(".cad-atlas-side");
    if (side) {
      const next = result.querySelector(".cad-atlas-side"), top = side.scrollTop;
      side.replaceWith(next);
      next.scrollTop = top;
      return;
    }
    content.replaceChildren(result);
    this.#setupView(content);
  }

  #panel() {
    const a = this.atlas, k = this.selected, g = a.grid;
    const btn = (action, label, { icon, cls = "", data = "" } = {}) => `<button type="button" data-action="${action}" ${data} class="${cls}">${icon ? `<i class="fa-solid ${icon}"></i> ` : ""}${esc(label)}</button>`;
    const tools = PAINT_TOOLS.map((id) => btn("tool", t(`CADASTRE.Atlas.Tools.${id}`), { cls: id === this.tool ? "active" : "", data: `data-tool="${id}"` })).join("");
    const biomes = ATLAS_IDS.map((id, code) => code ? `<button type="button" data-action="biome" data-code="${code}" class="cad-atlas-bio ${code === this.paint ? "active" : ""}"><span style="background:${COLORS[id] ?? "#888"}"></span>${esc(biomeName(code))}</button>` : "").join("");
    const opts = (sel) => ATLAS_IDS.map((id, code) => `<option value="${code}" ${code === sel ? "selected" : ""}>${esc(biomeName(code))}</option>`).join("");
    const rules = a.rules.map(([c, code], n) => `<div class="cad-atlas-rule"><input type="color" name="ruleColor" data-n="${n}" value="${esc(c)}"><select name="ruleBiome" data-n="${n}">${opts(code)}</select><button type="button" data-action="delRule" data-n="${n}">×</button></div>`).join("");
    const m = this.measure, px = m?.length === 2 ? Math.hypot(m[1].x - m[0].x, m[1].y - m[0].y) : 0;
    const num = (name, value, step = "any") => `<input type="number" name="${name}" step="${step}" value="${esc(+Number(value).toFixed(2))}">`;
    let cell = `<p class="cad-note">${esc(t("CADASTRE.Atlas.PickCell"))}</p>`;
    if (k >= 0) {
      const { i, j } = a.offset(k), places = a.gen[`${i},${j}`] ?? [], multi = game.settings.get(MODULE_ID, "atlasMultiPlaces");
      const around = {};
      for (const n of a.neighbors(k)) { const nm = biomeName(a.cells[n]); around[nm] = (around[nm] ?? 0) + 1; }
      cell = `<p><b>${i}·${j}</b> — ${esc(biomeName(a.cells[k]))}</p>
        <p class="cad-note">${esc(t("CADASTRE.Atlas.Neighbors"))} ${esc(Object.entries(around).map(([nm, c]) => `${nm} ×${c}`).join(", "))}</p>
        ${places.map((pl, n) => `<button type="button" data-action="openPlace" data-key="${i},${j}" data-n="${n}"><i class="fa-solid fa-map"></i> ${esc(game.scenes.get(pl.scene)?.name ?? game.journal.get(pl.entry)?.name ?? t("CADASTRE.Atlas.Deleted"))}</button>`).join("")}
        ${!places.length || multi ? `<button type="button" data-action="generate" class="cad-atlas-go" ${this.busy ? "disabled" : ""}><i class="fa-solid fa-wand-magic-sparkles"></i> ${esc(t(places.length ? "CADASTRE.Atlas.GenerateMore" : "CADASTRE.Atlas.Generate"))}</button>` : ""}`;
    }
    const scene = a.scene && game.scenes.get(a.scene);
    return `
      <label class="cad-atlas-row" title="${esc(t("CADASTRE.Atlas.KeyHint"))}">${esc(t("CADASTRE.Atlas.Key"))} <input type="text" name="key" value="${esc(a.key)}"></label>
      <div class="cad-atlas-tools cad-atlas-2">
        ${btn("changeImage", t("CADASTRE.Atlas.ChangeImage"), { icon: "fa-file-image" })}
        ${btn("scene", t(scene ? "CADASTRE.Atlas.OpenScene" : "CADASTRE.Atlas.CreateScene"), { icon: "fa-map", data: `title="${esc(t("CADASTRE.Atlas.SceneHint"))}"` })}
        ${btn("fit", t("CADASTRE.Atlas.Fit"), { icon: "fa-expand" })}
        ${btn("newAtlas", t("CADASTRE.Atlas.New.Button"), { icon: "fa-plus" })}
      </div>

      <h3>${esc(t("CADASTRE.Atlas.Grid.Title"))}</h3>
      <label class="cad-atlas-row">${esc(t("CADASTRE.Atlas.Grid.Type"))} <select name="gridType">${GRID_TYPES.map((id) => `<option value="${id}" ${id === g.type ? "selected" : ""}>${esc(t(`CADASTRE.Atlas.Grid.${id}`))}</option>`).join("")}</select></label>
      <p class="cad-note">${esc(t("CADASTRE.Atlas.Grid.Now", { km: +a.caseKm.toFixed(2), px: +g.size.toFixed(1), cols: a.cols - 2, rows: a.rows - 2 }))}</p>
      ${btn("tool", t("CADASTRE.Atlas.Scale.Measure"), { icon: "fa-ruler", cls: this.tool === "measure" ? "active" : "", data: `data-tool="measure"` })}
      ${this.tool === "measure" ? `<p class="cad-note">${esc(t(px ? "CADASTRE.Atlas.Scale.Measured" : "CADASTRE.Atlas.Scale.Hint", { px: Math.round(px) }))}</p>` : ""}
      ${px ? `<label class="cad-atlas-row">${esc(t("CADASTRE.Atlas.Scale.Km"))} <input type="number" name="scaleKm" min="0.01" step="any" value="${esc(this.scaleKm ?? "")}"></label>
        ${btn("applyScale", t("CADASTRE.Atlas.Scale.Apply"), { cls: "cad-atlas-go" })}` : ""}
      <label class="cad-atlas-row">${esc(t("CADASTRE.Atlas.Scale.Case"))} ${num("caseKm", a.caseKm)}</label>
      <label class="cad-atlas-row">${esc(t("CADASTRE.Atlas.Grid.Size"))} ${num("gridSize", g.size)}</label>
      <label class="cad-atlas-row">${esc(t("CADASTRE.Atlas.Grid.Offset"))} ${num("gridX", g.x)} ${num("gridY", g.y)}</label>
      ${btn("tool", t("CADASTRE.Atlas.Grid.Move"), { icon: "fa-up-down-left-right", cls: this.tool === "move" ? "active" : "", data: `data-tool="move"` })}

      <h3>${esc(t("CADASTRE.Atlas.ToolsTitle"))}</h3>
      <div class="cad-atlas-tools">${tools}${btn("undo", t("CADASTRE.Atlas.Undo"))}</div>
      <label class="cad-atlas-row">${esc(t("CADASTRE.Atlas.Radius"))} <input type="range" name="radius" min="0" max="8" value="${this.radius}"></label>
      <div class="cad-atlas-biomes">${biomes}</div>
      <label class="cad-atlas-row">${esc(t("CADASTRE.Atlas.Opacity"))} <input type="range" name="alpha" min="0" max="100" value="${Math.round(this.alpha * 100)}"></label>

      <h3>${esc(t("CADASTRE.Atlas.DetectTitle"))}</h3>
      <p class="cad-note">${esc(t("CADASTRE.Atlas.DetectHint"))}</p>
      ${rules}
      <label class="cad-atlas-row">${esc(t("CADASTRE.Atlas.Tolerance"))} <input type="range" name="tol" min="10" max="160" value="${a.tol}"></label>
      ${btn("detect", t("CADASTRE.Atlas.Detect"), { cls: "cad-atlas-go" })}

      <h3>${esc(t("CADASTRE.Atlas.GenTitle"))}</h3>
      <label class="cad-atlas-row">${esc(t("CADASTRE.Atlas.MapSize"))} <input type="number" name="mapW" min="10" max="200" value="${game.settings.get(MODULE_ID, "atlasMapWidth")}"> × <input type="number" name="mapH" min="10" max="200" value="${game.settings.get(MODULE_ID, "atlasMapHeight")}"></label>
      <label class="cad-atlas-row"><input type="checkbox" name="multi" ${game.settings.get(MODULE_ID, "atlasMultiPlaces") ? "checked" : ""}> ${esc(t("CADASTRE.Atlas.Multi"))}</label>

      <h3>${esc(t("CADASTRE.Atlas.CellTitle"))}</h3>
      <div class="cad-atlas-cell">${cell}</div>`;
  }

  async #onChange(el) {
    const a = this.atlas, n = Number(el.dataset.n), v = Number(el.value);
    const regrid = (g) => { a.regrid({ ...a.grid, ...g }); this.selected = -1; this.#changed(true); this.#draw(); this.render(); };
    switch (el.name) {
      case "radius": this.radius = v; break;
      case "alpha": this.alpha = v / 100; this.#draw(); break;
      case "scaleKm": this.scaleKm = el.value; break;
      case "gridType": if (GRID_TYPES.includes(el.value)) regrid({ type: el.value }); break;
      case "gridSize": if (v > 1) regrid({ size: v }); break;
      case "gridX": if (Number.isFinite(v)) regrid({ x: v }); break;
      case "gridY": if (Number.isFinite(v)) regrid({ y: v }); break;
      // Même carte, autre taille de case : l'échelle de l'image ne bouge pas.
      case "caseKm": if (v > 0) { const size = (a.grid.size * v) / a.caseKm; a.caseKm = v; regrid({ size }); } break;
      case "tol": a.tol = v; this.#changed(); break;
      case "key": a.key = atlasKey(el.value); el.value = a.key; this.#changed(); break;
      case "ruleColor": a.rules[n][0] = el.value; this.#changed(); break;
      case "ruleBiome": a.rules[n][1] = v; this.#changed(); break;
      case "mapW": await game.settings.set(MODULE_ID, "atlasMapWidth", v); break;
      case "mapH": await game.settings.set(MODULE_ID, "atlasMapHeight", v); break;
      case "multi": await game.settings.set(MODULE_ID, "atlasMultiPlaces", el.checked); this.render(); break;
    }
  }

  async close(options) {
    window.removeEventListener("pointerup", this.#up);
    this.#ro?.disconnect();
    if (this.#frame) cancelAnimationFrame(this.#frame);
    await this.#flush();
    if (AtlasApp.instance === this) AtlasApp.instance = null;
    return super.close(options);
  }

  /* ---------- Actions ---------- */

  static #onTool(event, target) {
    this.tool = target.dataset.tool;
    if (this.tool !== "measure") this.measure = null;
    this.#draw();
    this.render();
  }
  static #onBiome(event, target) { this.paint = Number(target.dataset.code); this.render(); }
  static #onDelRule(event, target) { this.atlas.rules.splice(Number(target.dataset.n), 1); this.#changed(); this.render(); }

  /** Échelle : la distance mesurée fait scaleKm ; une case fait caseKm. */
  static #onApplyScale() {
    const m = this.measure, px = Math.hypot(m[1].x - m[0].x, m[1].y - m[0].y), km = Number(this.scaleKm);
    if (!(km > 0) || !(px > 0)) return ui.notifications.warn(t("CADASTRE.Atlas.Scale.Bad"));
    this.atlas.regrid({ ...this.atlas.grid, size: sizeFromMeasure(px, km, this.atlas.caseKm) });
    this.measure = null; this.tool = "brush"; this.selected = -1;
    this.#changed(true); this.#draw(); this.render();
  }

  static #onChangeImage() {
    filePicker(this.atlas.src, async (path) => { this.atlas.src = path; this.#changed(true); await this.#loadImage(); });
  }

  static async #onScene() {
    const a = this.atlas;
    let scene = a.scene && game.scenes.get(a.scene);
    try {
      if (!scene) { scene = await a.createScene(); ui.notifications.info(t("CADASTRE.Atlas.SceneCreated", { name: scene.name })); this.render(); }
      else scene.view();
    } catch (error) { ui.notifications.error(error.message); }
  }

  static async #onDetect() {
    try {
      this.atlas.detect(this.#imageData());
      this.#changed(true);
      this.#draw();
    } catch (error) {
      ui.notifications.error(error.message);
    }
  }

  static #onUndo() {
    const prev = this.atlas.undo.pop();
    if (!prev) return;
    this.atlas.cells = prev;
    this.#changed(); this.#draw();
  }

  static async #onGenerate() {
    const k = this.selected;
    if (k < 0 || this.busy) return;
    this.busy = true; this.render();
    try {
      const scene = await this.atlas.generate(k);
      ui.notifications.info(t("CADASTRE.Atlas.Generated", { name: scene.name }));
    } catch (error) {
      ui.notifications.error(error.message);
    } finally {
      this.busy = false;
      this.#draw();
      this.render();
    }
  }

  /** Ouvre la scène d'un lieu ; un lieu reçu d'un autre monde n'a que sa carte : on l'exporte d'abord. */
  static async #onOpenPlace(event, target) {
    const place = this.atlas.gen[target.dataset.key]?.[Number(target.dataset.n)];
    let scene = game.scenes.get(place?.scene);
    const entry = game.journal.get(place?.entry);
    if (!scene && entry) {
      const map = readMap(entry);
      ({ scene } = await exportMap(map, { sourceId: entry.id }));
      map.sceneId = scene.id;
      await saveMap(entry, map);
      place.scene = scene.id;
      await this.atlas.save();
    }
    scene?.view();
  }
}

export function registerAtlas() {
  game.settings.register(MODULE_ID, "atlasMapWidth", { scope: "world", config: false, type: Number, default: 40 });
  game.settings.register(MODULE_ID, "atlasMapHeight", { scope: "world", config: false, type: Number, default: 30 });
  game.settings.register(MODULE_ID, "atlasMultiPlaces", { scope: "world", config: false, type: Boolean, default: false });
}
