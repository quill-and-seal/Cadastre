/**
 * Chargement progressif des scènes de case (Atlas).
 *
 * Le fond de la scène n'est qu'une petite image floue (chargée tout de suite). L'image nette est
 * découpée en morceaux, gardés dans le drapeau « progressive » de la scène : ce calque les charge
 * un par un, du centre vers les bords, et les fait apparaître par-dessus le fond flou.
 */
import { MODULE_ID } from "./constants.js";

export const PIECE = 1024;
export const LOW_SIDE = 512;

/**
 * Découpe d'une image en morceaux d'au plus `piece` px, du centre vers les bords.
 * @returns {{x:number, y:number, w:number, h:number}[]}
 */
export function pieceGrid(width, height, piece = PIECE) {
  const out = [];
  for (let y = 0; y < height; y += piece) {
    for (let x = 0; x < width; x += piece) out.push({ x, y, w: Math.min(piece, width - x), h: Math.min(piece, height - y) });
  }
  const cx = width / 2, cy = height / 2;
  const d = (p) => (p.x + p.w / 2 - cx) ** 2 + (p.y + p.h / 2 - cy) ** 2;
  return out.sort((a, b) => d(a) - d(b));
}

const SORT_LAYER = 1, SORT = 0, FADE_MS = 250, PARALLEL = 3;
let state = null;

function teardown() {
  if (!state) return;
  state.cancelled = true;
  state.note?.remove?.();
  if (state.tick) canvas.app?.ticker?.remove(state.tick);
  if (!state.root.destroyed) state.root.destroy({ children: true });
  state = null;
}

function load(src) {
  const fn = foundry.canvas?.loadTexture ?? globalThis.loadTexture;
  return fn(src);
}

async function refresh() {
  teardown();
  const flag = canvas.scene?.getFlag(MODULE_ID, "progressive");
  const d = canvas.dimensions, parent = canvas.primary ?? canvas.stage;
  if (!flag?.pieces?.length || !d || !parent) return;
  const root = new PIXI.Container();
  root.eventMode = "none";
  root.vellumIgnore = true;
  Object.assign(root, { elevation: 0, sortLayer: SORT_LAYER, sort: SORT });
  parent.addChild(root);
  parent.sortDirty = true;
  const ox = d.sceneX ?? d.sceneRect?.x ?? 0, oy = d.sceneY ?? d.sceneRect?.y ?? 0;
  const k = (d.sceneWidth ?? flag.iw) / flag.iw;
  const fading = new Set();
  const me = state = { root, cancelled: false, tick: null };
  me.tick = () => {
    for (const sp of fading) {
      sp.alpha = Math.min(1, sp.alpha + (canvas.app.ticker.deltaMS ?? 16) / FADE_MS);
      if (sp.alpha >= 1) fading.delete(sp);
    }
  };
  canvas.app.ticker.add(me.tick);
  const queue = [...flag.pieces], total = queue.length;
  let done = 0;
  const label = () => game.i18n.format("CADASTRE.Progressive.Loading", { done, total });
  const note = ui.notifications?.info?.(label(), { progress: true });
  me.note = note;
  const worker = async () => {
    while (queue.length && !me.cancelled) {
      const p = queue.shift();
      let tex = null;
      try { tex = await load(p.src); } catch (error) { console.warn("Cadastre | morceau non chargé", p.src, error); }
      done++;
      note?.update?.({ pct: done / total, message: label() });
      if (!tex || me.cancelled || root.destroyed) continue;
      const sp = new PIXI.Sprite(tex);
      // Un pixel de plus de chaque côté : pas de fente entre deux morceaux.
      Object.assign(sp, { x: ox + p.x * k - 0.5, y: oy + p.y * k - 0.5, width: p.w * k + 1, height: p.h * k + 1, alpha: 0 });
      root.addChild(sp);
      fading.add(sp);
    }
  };
  try {
    await Promise.all(Array.from({ length: PARALLEL }, worker));
  } finally {
    note?.remove?.();
  }
}

export function registerProgressive() {
  Hooks.on("canvasReady", () => refresh());
  Hooks.on("canvasTearDown", () => teardown());
  Hooks.on("updateScene", (scene, changes) => {
    if (scene.id === canvas.scene?.id && foundry.utils.hasProperty(changes, `flags.${MODULE_ID}.progressive`)) refresh();
  });
}
