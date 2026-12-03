/**
 * Sols au vent, dans Foundry. Les scènes exportées par Cadastre gardent leurs sols naturels
 * (drapeau `cadastre.soil`). Ce calque, au-dessus du fond et sous l'eau, l'herbe et les jetons,
 * redessine ces sols (soil.js) selon le réglage « Vent dans l'herbe » de chaque joueur :
 *   0 : coupé, l'image de fond montre les sols figés
 *   1 : léger, les sols bougent mais sans grains, feuilles ni reflets
 *   2, 3 : tout
 */
import { MODULE_ID, log } from "./constants.js";
import { diagLoaded } from "./diagnostic.js";
import { soilTile, soilMask, soilUniforms, ringsBox, boxTriangles, SOIL_FRAG } from "./soil.js";
import { SURFACE_VERT } from "./water.js";
import { normalizeWind, WIND_LEVELS } from "./wind.js";

/** Rang de dessin dans le groupe principal : sous l'eau (99) et l'herbe (100). */
const SORT_LAYER = 98;

let state = null, job = 0;

export function registerSoil() {
  Hooks.on("canvasReady", () => refreshSoil());
  Hooks.on("canvasTearDown", () => teardown());
  Hooks.on("updateScene", (scene, changes) => {
    if (scene.id === canvas.scene?.id && foundry.utils.hasProperty(changes, `flags.${MODULE_ID}`)) refreshSoil();
  });
}

function teardown() {
  job++;
  if (!state) return;
  canvas.app?.ticker?.remove(state.tick);
  if (!state.root.destroyed) state.root.destroy({ children: true });
  for (const t of state.textures) t.destroy(true);
  state = null;
}

/** Le réglage du vent a changé (wind-layer.js) ou la scène a été réexportée. */
export async function refreshSoil() {
  teardown();
  const my = job, start = performance.now();
  const flag = canvas.scene?.getFlag(MODULE_ID, "soil");
  const level = Number(game.settings.get(MODULE_ID, "windLevel"));
  if (!flag?.soils?.length || !level) return;
  try {
    const wind = normalizeWind(flag.wind);
    const tiles = await Promise.all(flag.soils.map((s) => soilTile(s.id, wind)));
    if (my !== job) return;
    const d = canvas.dimensions;
    const size = d.size, ox = d.sceneX ?? d.sceneRect?.x ?? 0, oy = d.sceneY ?? d.sceneRect?.y ?? 0;
    const root = new PIXI.Container();
    root.eventMode = "none";
    root.vellumIgnore = true;
    root._vellumPatch = true;
    Object.assign(root, { elevation: 0, sortLayer: SORT_LAYER, sort: 0 });
    // Tout est en cases : une seule mise à l'échelle place les sols sur la scène.
    root.position.set(ox, oy);
    root.scale.set(size);
    const textures = [], all = [];
    flag.soils.forEach(({ id, rings }, k) => {
      const tile = tiles[k];
      // Pixels bruts (pas de prémultiplication) : la tuile se répète, avec ses niveaux de détail.
      const tex = PIXI.Texture.fromBuffer(tile.data, tile.size, tile.size, {
        alphaMode: PIXI.ALPHA_MODES?.NPM ?? 0, wrapMode: PIXI.WRAP_MODES?.REPEAT ?? 10497,
        mipmap: PIXI.MIPMAP_MODES?.ON ?? 1, scaleMode: PIXI.SCALE_MODES?.LINEAR ?? 1
      });
      const mask = PIXI.Texture.from(soilMask(rings, flag.width, flag.height));
      textures.push(tex, mask);
      const uniforms = { ...soilUniforms(id, tile.tile, wind, flag.width, flag.height), uTex: tex, uMask: mask, uDetail: level >= WIND_LEVELS.BLADES ? 1 : 0 };
      const geo = new PIXI.Geometry().addAttribute("aVertexPosition", boxTriangles(ringsBox(rings)), 2);
      root.addChild(new PIXI.Mesh(geo, PIXI.Shader.from(SURFACE_VERT, SOIL_FRAG, uniforms), undefined, PIXI.DRAW_MODES.TRIANGLES));
      all.push(uniforms);
    });
    const parent = canvas.primary ?? canvas.stage;
    parent.addChild(root);
    parent.sortDirty = true;
    let time = 0;
    const tick = () => {
      time += Math.min(0.1, (canvas.app.ticker.deltaMS ?? 16) / 1000);
      const ppc = size * Math.abs(canvas.stage.scale.x) * (canvas.app.renderer.resolution ?? 1);
      for (const u of all) { u.uTime = time; u.uPPC = ppc; }
    };
    tick();
    canvas.app.ticker.add(tick);
    state = { root, tick, textures };
    diagLoaded("sols", start);
  } catch (error) {
    log("Sols non animés", error);
    teardown();
  }
}
