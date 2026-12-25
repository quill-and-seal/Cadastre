/**
 * Cadastre — éditeur de cartes pour Foundry VTT.
 * Point d'entrée : bouton dans l'onglet Scènes, rafraîchissements, API publique.
 *
 * API (game.modules.get("cadastre").api) :
 *   openManager()          : ouvre la liste des cartes
 *   openMap(entryOrId)     : ouvre une carte (entrée de journal ou son id)
 *   openLibrary()          : ouvre la bibliothèque d'assets
 *   openAtlas()            : ouvre l'atlas (carte monde importée, grille, biomes par case, génération)
 *   synchronize()          : reçoit puis envoie atlas et cartes du dépôt GitHub partagé
 *   library.get()          : assets de la bibliothèque
 *   library.add(paths, o)  : ajoute des images (chemins dans les données de Foundry ; o : { kind, ppc })
 *   library.importFolder(path, o) : importe toutes les images d'un dossier (o : { kind, ppc, source })
 *   exportMap(map, opts)   : exporte des données de carte en scène (voir export.js)
 *   renderSVG(map, opts)   : rendu SVG d'une carte
 *   model                  : fonctions du modèle de carte (voir model.js)
 *   setSunTime(h)          : heure du soleil (5 à 21), toutes les ombres suivent chez tous les joueurs
 *   sunState()             : soleil actuel (direction et longueur des ombres)
 *   wound(token, p, o)     : blesse un jeton (p : gravité 0 à 1 ; o : { dead, angle }) : giclure, saignement
 *   stopBleeding(token)    : arrête son saignement
 *   pour(liquid, x, y, q)  : verse un liquide ("blood", "water", "oil"…) en un point de la scène (pixels ; q en cases carrées)
 */
import { MODULE_ID, log } from "./constants.js";
import { CadastreEditorApp, CadastreManagerApp } from "./app.js";
import {
  registerLibrarySettings, CadastreLibraryApp, getLibrary, saveLibrary, assetsFromPaths, scanFolder
} from "./library-app.js";
import { mergeAssets } from "./library.js";
import { registerWater } from "./water-layer.js";
import { registerWind } from "./wind-layer.js";
import { registerSoil } from "./soil-layer.js";
import { registerTrees } from "./tree-layer.js";
import { registerSun, setSunTime, sunState } from "./sun.js";
import { registerShade } from "./shade-layer.js";
import { registerFireflies } from "./firefly-layer.js";
import { registerRoofs } from "./roof-layer.js";
import { registerLiquids } from "./liquid-layer.js";
import { registerBlood, wound, stopBleeding, pourAt } from "./blood.js";
import { isMapEntry } from "./storage.js";
import { exportMap } from "./export.js";
import { registerBackground } from "./pyramid-export.js";
import { registerRegionQuality } from "./export.js";
import { registerProgressive } from "./progressive-layer.js";
import { registerDiagnostic } from "./diagnostic.js";
import { AtlasApp, registerAtlas } from "./atlas.js";
import { registerSync, synchronize } from "./sync.js";
import { renderSVG } from "./render.js";
import * as model from "./model.js";

Hooks.once("init", () => {
  // Chaque partie s'enregistre à part : si l'une échoue, les autres (eau, vent) restent actives.
  for (const [name, register] of [["bibliothèque", registerLibrarySettings], ["eau", registerWater], ["vent", registerWind], ["sols", registerSoil], ["soleil", registerSun], ["ombres", registerShade], ["arbres", registerTrees], ["lucioles", registerFireflies], ["toits", registerRoofs], ["liquides", registerLiquids], ["sang", registerBlood], ["fond", registerBackground], ["scène de case", registerRegionQuality], ["chargement progressif", registerProgressive], ["diagnostic", registerDiagnostic], ["atlas", registerAtlas], ["synchro", registerSync]]) {
    try {
      register();
    } catch (error) {
      log(`Réglages (${name}) non enregistrés`, error);
    }
  }
  game.modules.get(MODULE_ID).api = {
    openManager: () => CadastreManagerApp.open(),
    // Atlas : carte monde importée, sa grille, les biomes des cases, la génération de leurs cartes.
    openAtlas: () => AtlasApp.open(),
    // Atlas et cartes partagés entre mondes par un dépôt GitHub (voir sync.js).
    synchronize,
    // Heure du soleil (5 à 21) : toutes les ombres de la scène suivent, chez tous les joueurs.
    setSunTime,
    sunState,
    wound,
    stopBleeding,
    pour: pourAt,
    openLibrary: () => CadastreLibraryApp.open(),
    library: {
      get: getLibrary,
      add: async (paths, options = {}) => {
        const assets = await assetsFromPaths(paths, options);
        await saveLibrary(mergeAssets(getLibrary(), assets));
        return assets;
      },
      importFolder: async (path, { source = "data", ...options } = {}) => {
        const { files } = await scanFolder(source, path);
        const root = path.endsWith("/") ? path : `${path}/`;
        const assets = await assetsFromPaths(files, { ...options, root });
        await saveLibrary(mergeAssets(getLibrary(), assets));
        return assets;
      }
    },
    openMap: (entryOrId) => {
      const entry = typeof entryOrId === "string" ? game.journal.get(entryOrId) : entryOrId;
      return entry && isMapEntry(entry) ? CadastreEditorApp.open(entry) : null;
    },
    exportMap,
    renderSVG,
    model
  };
});

/** Bouton « Cadastre » en tête de l'onglet Scènes (MJ seulement). */
Hooks.on("renderSceneDirectory", (app, html) => {
  if (!game.user.isGM) return;
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root || root.querySelector(".cadastre-open")) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "cadastre-open";
  button.innerHTML = `<i class="fa-solid fa-map-location-dot"></i> ${game.i18n.localize("CADASTRE.OpenButton")}`;
  button.addEventListener("click", (event) => {
    event.preventDefault();
    CadastreManagerApp.open();
  });
  const actions = root.querySelector(".header-actions") ?? root.querySelector(".directory-header") ?? root;
  actions.append(button);
});

// La liste suit les créations, renommages et suppressions de cartes.
for (const hook of ["createJournalEntry", "updateJournalEntry", "deleteJournalEntry", "updateScene", "deleteScene"]) {
  Hooks.on(hook, (doc) => {
    if (doc.documentName === "Scene" || isMapEntry(doc)) CadastreManagerApp.refresh();
  });
}
