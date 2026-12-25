/**
 * Biomes : un sol et une végétation, posés ensemble par le pinceau Biome de l'éditeur.
 * Chaque strate a sa densité (plantes par case², 1 case = 1,5 m), ses essences, sa gamme de
 * tailles et son espacement (part de la somme des rayons sous laquelle deux plantes de la même
 * strate ne se touchent pas). Les petites strates sont semées d'abord : elles restent sous les arbres.
 * Rien ici ne dépend de Foundry.
 */
import * as poly from "./poly.js";
import { addFarm } from "./farm.js";
import * as M from "./model.js";
import { TREE_BY_TYPE, TREE_PREFIX, treeRadius } from "./trees.js";
import { BIOME_SOILS, mulberry32 } from "./catalog.js";
import { waterRings } from "./render.js";
import { flattenNodes } from "./curves.js";
import { paintZone } from "./water-data.js";
import { generateCurrents } from "./current-gen.js";
import { onCliffFace } from "./cliff.js";
import { addWar, normalizeWar, WARLESS, CHURN_SOILS } from "./war.js";

/**
 * Biomes, à densité réelle (1 case = 1,5 m, un hectare = 4 444 cases). density : plantes par case
 * là où la strate se plaît (lumière, taches) ; canopy : strate d'arbres, semée en premier ;
 * light : « sun » (trouées, lisières) ou « shade » (sous les couronnes) ; clump : force des taches
 * (0 à 1) ; gap : plus dense dans les trouées ; gaps : trouées de chablis par hectare.
 */
export const BIOMES = [
  {
    // Chênaie-hêtraie : 50 à 60 grands arbres par hectare qui ferment la voûte, des hêtres
    // jeunes à l'ombre, noisetiers et ronciers dans les trouées, fougères en nappes.
    id: "broadleaf", trail: true, soil: BIOME_SOILS.broadleaf, swatch: ["#7a5428", "#2f6a2c"],
    gaps: { perHa: 3, r: [3, 5], log: "log" },
    layers: [
      { kinds: [["oak", 0.45], ["beech", 0.4], ["birch", 0.15]], canopy: true, density: 0.02, size: [0.8, 1.25], spacing: 0.55 },
      { kinds: [["beech", 0.7], ["birch", 0.3]], canopy: true, density: 0.006, size: [0.35, 0.55], spacing: 0.55 },
      { kinds: [["bush", 1]], density: 0.04, size: [0.7, 1.3], spacing: 0.8, light: "sun", gap: true, clump: 0.6 },
      { kinds: [["roots", 1]], density: 0.006, size: [0.7, 1.2], spacing: 0.9 },
      { kinds: [["mossrock", 1]], density: 0.014, size: [0.6, 1.4], spacing: 1.2, clump: 0.5 },
      { kinds: [["undergrowth", 1]], density: 0.13, size: [0.7, 1.15], spacing: 0.6, clump: 0.8, clumpScale: 6 },
      { kinds: [["leaffall", 1]], density: 0.05, size: [0.8, 1.2], spacing: 0.9 },
      { kinds: [["fern", 1]], density: 0.2, size: [0.9, 1.7], spacing: 0.75, clump: 0.8, clumpScale: 5 },
      { kinds: [["mushrooms", 1]], density: 0.04, size: [0.8, 1.3], spacing: 1.5, light: "shade", clump: 0.7 },
      { kinds: [["stump", 1]], density: 0.004, size: [0.8, 1.2], spacing: 2 }
    ]
  },
  {
    // Pessière-pinède : 200 à 300 résineux par hectare, myrtilles en nappes là où la lumière
    // passe, sol nu d'aiguilles sous les épicéas serrés.
    id: "conifer", trail: true, soil: BIOME_SOILS.conifer, swatch: ["#6e4a28", "#17442d"],
    gaps: { perHa: 2, r: [2.5, 4], log: "log" },
    layers: [
      { kinds: [["spruce", 0.6], ["pine", 0.4]], canopy: true, density: 0.08, size: [0.75, 1.3], spacing: 0.6 },
      { kinds: [["bilberry", 1]], density: 0.35, size: [0.7, 1.4], spacing: 0.6, light: "sun", gap: true, clump: 0.8, clumpScale: 4 },
      { kinds: [["roots", 1]], density: 0.008, size: [0.6, 1.0], spacing: 0.9 },
      { kinds: [["mossrock", 1]], density: 0.016, size: [0.6, 1.5], spacing: 1.2, clump: 0.5 },
      { kinds: [["undergrowth", 1]], density: 0.05, size: [0.6, 1.0], spacing: 0.6, clump: 0.85, clumpScale: 5 },
      { kinds: [["fern", 1]], density: 0.1, size: [0.8, 1.4], spacing: 0.8, light: "shade", clump: 0.8 },
      { kinds: [["mushrooms", 1]], density: 0.05, size: [0.8, 1.3], spacing: 1.5, light: "shade", clump: 0.7 },
      { kinds: [["stump", 1]], density: 0.008, size: [0.8, 1.2], spacing: 2 }
    ]
  },
  {
    // Marais : vase semée de flaques ; nénuphars sur l'eau, roseaux et massettes au bord de
    // l'eau, joncs partout dans la vase, quelques saules têtards.
    id: "marsh", soil: BIOME_SOILS.marsh, swatch: ["#5a5430", "#1e3a30"],
    // Eau : chenaux qui serpentent et s'élargissent en étangs, îlots de vase entre eux.
    puddles: { channels: true, cover: 0.4, type: "muddy", bridges: true },
    layers: [
      { kinds: [["willow", 1]], canopy: true, density: 0.008, size: [0.8, 1.15], spacing: 0.85 },
      // Bois mort : genoux de cyprès dans l'eau, chicots au bord, troncs couchés.
      { kinds: [["knees", 1]], density: 0.025, size: [0.8, 1.3], spacing: 0.8, onWater: true },
      { kinds: [["snag", 1]], density: 0.012, size: [0.8, 1.3], spacing: 0.9, nearWater: 1.5 },
      { kinds: [["log", 1]], density: 0.003, size: [0.5, 0.9], spacing: 0.9 },
      { kinds: [["lily", 1]], density: 0.3, size: [0.8, 1.3], spacing: 0.75, onWater: true, clump: 0.6 },
      { kinds: [["rush", 1]], density: 0.22, size: [0.7, 1.3], spacing: 0.7, clump: 0.5 },
      { kinds: [["cattail", 1]], density: 0.12, size: [0.8, 1.25], spacing: 0.6, nearWater: 2.5, clump: 0.6 },
      { kinds: [["reed", 1]], density: 0.14, size: [0.8, 1.3], spacing: 0.55, nearWater: 3.5, clump: 0.5 }
    ]
  },
  {
    // Jungle (forêt tropicale humide) : 1 à 3 fromagers émergents par hectare, 50 arbres de
    // canopée (un sur trois porte des lianes) qui couvrent les trois quarts du sol, palmiers et
    // fougères arborescentes dessous ; bananiers, héliconias et hibiscus dans les trouées et en
    // lisière, aracées à l'ombre ; des chablis fréquents.
    id: "jungle", trail: true, soil: BIOME_SOILS.jungle, swatch: ["#4a2e18", "#1f6a2c"],
    gaps: { perHa: 6, r: [3, 6], log: "log" },
    layers: [
      { kinds: [["kapok", 1]], canopy: true, density: 0.0005, size: [0.85, 1.15], spacing: 0.5 },
      { kinds: [["ficus", 1]], canopy: true, density: 0.017, size: [0.75, 1.2], spacing: 0.55 },
      { kinds: [["palm", 0.6], ["treefern", 0.4]], canopy: true, density: 0.02, size: [0.7, 1.2], spacing: 0.55 },
      { kinds: [["banana", 1]], density: 0.05, size: [0.7, 1.2], spacing: 0.6, light: "sun", gap: true, clump: 0.7 },
      { kinds: [["heliconia", 1]], density: 0.08, size: [0.7, 1.2], spacing: 0.6, light: "sun", gap: true, clump: 0.8 },
      { kinds: [["hibiscus", 1]], density: 0.015, size: [0.7, 1.2], spacing: 0.8, light: "sun", clump: 0.6 },
      { kinds: [["roots", 1]], density: 0.012, size: [0.8, 1.5], spacing: 0.8 },
      { kinds: [["mossrock", 1]], density: 0.012, size: [0.6, 1.4], spacing: 1.2, clump: 0.5 },
      { kinds: [["undergrowth", 1]], density: 0.22, size: [0.8, 1.3], spacing: 0.55, clump: 0.6, clumpScale: 6 },
      { kinds: [["liana", 1]], density: 0.03, size: [0.7, 1.4], spacing: 0.5, clump: 0.8, clumpScale: 6 },
      { kinds: [["leaffall", 1]], density: 0.03, size: [0.8, 1.2], spacing: 0.9 },
      { kinds: [["monstera", 1]], density: 0.12, size: [0.7, 1.3], spacing: 0.7, light: "shade", clump: 0.8 },
      { kinds: [["fern", 1]], density: 0.1, size: [0.8, 1.4], spacing: 0.7, light: "shade", clump: 0.7 },
      { kinds: [["mushrooms", 1]], density: 0.01, size: [0.8, 1.3], spacing: 1.5, light: "shade" }
    ]
  },
  {
    // Plaine (prairie de fauche, pâture) : l'herbe partout, qui ondule au vent ; un ou deux grands
    // chênes isolés par hectare, des buissons d'aubépine en haies et bosquets, des touffes d'herbe
    // haute, des taches de fleurs des champs d'une même espèce, de rares blocs.
    id: "plains", soil: BIOME_SOILS.plains, swatch: ["#4f7e2e", "#6a9a3a"], grass: 1,
    layers: [
      { kinds: [["oak", 1]], canopy: true, density: 0.0008, size: [0.8, 1.2], spacing: 0.6 },
      { kinds: [["bush", 1]], density: 0.003, size: [0.7, 1.4], spacing: 0.75, light: "sun", clump: 0.9, clumpScale: 8 },
      { kinds: [["grasstuft", 1]], density: 0.07, size: [0.6, 1.2], spacing: 0.7, clump: 0.6 },
      { kinds: [["wildflowers", 1]], density: 0.16, size: [0.7, 1.4], spacing: 0.55, light: "sun", clump: 0.92, clumpScale: 5 },
      { kinds: [["boulder", 1]], density: 0.0006, size: [0.3, 0.7], spacing: 2 }
    ]
  },
  {
    // Collines et landes : bruyère en grandes nappes sur la tourbe, ajoncs en fleurs, genévriers,
    // touffes d'herbe, affleurements rocheux en groupes ; quelques bouleaux et pins isolés, l'herbe
    // sèche du sol entre les nappes.
    id: "heath", soil: BIOME_SOILS.heath, swatch: ["#4a3a2c", "#9a4a80"],
    layers: [
      { kinds: [["birch", 0.65], ["pine", 0.35]], canopy: true, density: 0.0022, size: [0.55, 0.95], spacing: 0.6 },
      { kinds: [["heather", 1]], density: 0.4, size: [0.7, 1.5], spacing: 0.55, light: "sun", clump: 0.75, clumpScale: 5 },
      { kinds: [["gorse", 1]], density: 0.025, size: [0.7, 1.3], spacing: 0.7, light: "sun", clump: 0.8 },
      { kinds: [["juniper", 1]], density: 0.006, size: [0.6, 1.1], spacing: 0.8 },
      { kinds: [["grasstuft", 1]], density: 0.06, size: [0.6, 1.2], spacing: 0.7, clump: 0.6 },
      { kinds: [["boulder", 1]], density: 0.003, size: [0.35, 1.0], spacing: 1, clump: 0.85, clumpScale: 6 }
    ]
  },
  {
    // Montagne (alpage rocheux, sous la limite des arbres) : éboulis et blocs de toutes tailles,
    // pins rabougris et genévriers isolés, touffes d'herbe et fleurs alpines là où la terre tient.
    id: "mountain", soil: BIOME_SOILS.mountain, swatch: ["#7a756c", "#9a948a"],
    layers: [
      { kinds: [["pine", 0.7], ["spruce", 0.3]], canopy: true, density: 0.0025, size: [0.4, 0.75], spacing: 0.6 },
      { kinds: [["boulder", 1]], density: 0.02, size: [0.3, 1.3], spacing: 0.9, clump: 0.6 },
      { kinds: [["scree", 1]], density: 0.05, size: [0.6, 1.3], spacing: 0.8, clump: 0.75, clumpScale: 5 },
      { kinds: [["juniper", 1]], density: 0.008, size: [0.5, 1.0], spacing: 0.8 },
      { kinds: [["grasstuft", 1]], density: 0.07, size: [0.5, 1.1], spacing: 0.7, clump: 0.7 },
      { kinds: [["wildflowers", 1]], density: 0.02, size: [0.6, 1.1], spacing: 0.6, light: "sun", clump: 0.85 }
    ]
  },
  {
    // Haute montagne, au-dessus des arbres : neige et rochers qui la percent, blocs enneigés de
    // toutes tailles, rien qui pousse.
    id: "highmountain", soil: BIOME_SOILS.highmountain, swatch: ["#e8eef4", "#6e6a64"],
    layers: [
      { kinds: [["snowboulder", 1]], density: 0.02, size: [0.4, 1.4], spacing: 0.9, clump: 0.6 },
      { kinds: [["snowboulder", 1]], density: 0.025, size: [0.15, 0.35], spacing: 0.8, clump: 0.8, clumpScale: 5 }
    ]
  },
  {
    // Taïga enneigée : épicéas sous la neige, plus clairsemés qu'en forêt tempérée (150 à 250 par
    // hectare) ; arbustes nains qui dépassent de la neige, rochers enneigés, troncs
    // couchés.
    id: "taiga", soil: BIOME_SOILS.taiga, swatch: ["#e8eef4", "#2e5040"],
    gaps: { perHa: 2, r: [3, 5], log: "log" },
    layers: [
      { kinds: [["snowspruce", 1]], canopy: true, density: 0.045, size: [0.55, 1.2], spacing: 0.6 },
      { kinds: [["dwarfshrub", 1]], density: 0.05, size: [0.6, 1.3], spacing: 0.7, light: "sun", gap: true, clump: 0.8 },
      { kinds: [["snowboulder", 1]], density: 0.003, size: [0.3, 0.9], spacing: 1, clump: 0.6 },
      { kinds: [["stump", 1]], density: 0.003, size: [0.8, 1.2], spacing: 2 }
    ]
  },
  {
    // Désert de sable et de cailloux : quelques buissons secs très espacés, touffes d'herbe sèche
    // au creux des dunes, blocs et éboulis, de rares arbres morts.
    id: "desert", soil: BIOME_SOILS.desert, swatch: ["#d8b47a", "#7a8468"],
    layers: [
      { kinds: [["snag", 1]], canopy: true, density: 0.0002, size: [0.8, 1.2], spacing: 2 },
      { kinds: [["dryshrub", 1]], density: 0.006, size: [0.6, 1.3], spacing: 1.3, clump: 0.4 },
      { kinds: [["drygrass", 1]], density: 0.01, size: [0.6, 1.2], spacing: 0.9, clump: 0.6 },
      { kinds: [["boulder", 1]], density: 0.002, size: [0.4, 1.1], spacing: 1, clump: 0.7 },
      { kinds: [["scree", 1]], density: 0.004, size: [0.6, 1.2], spacing: 1, clump: 0.7 }
    ]
  },
  {
    // Savane : herbe sèche haute partout, acacias en parasol isolés ou par deux ou trois (5 à 15
    // par hectare), buissons épineux en bosquets, quelques blocs.
    id: "savanna", soil: BIOME_SOILS.savanna, swatch: ["#b89a5c", "#6a7a2c"],
    layers: [
      { kinds: [["acacia", 1]], canopy: true, density: 0.002, size: [0.7, 1.2], spacing: 0.7 },
      { kinds: [["dryshrub", 1]], density: 0.005, size: [0.7, 1.3], spacing: 0.8, clump: 0.85, clumpScale: 7 },
      { kinds: [["drygrass", 1]], density: 0.22, size: [0.7, 1.4], spacing: 0.65, clump: 0.5 },
      { kinds: [["boulder", 1]], density: 0.0008, size: [0.4, 1.0], spacing: 1.5 }
    ]
  },
  {
    // Vignoble : parcelles de vigne en rangs (2,2 m entre les rangs, un pied tous les mètres), herbe
    // entre les rangs, chemins de terre entre les parcelles, coquelicots et herbes folles au bord.
    id: "vineyard", soil: BIOME_SOILS.vineyard, swatch: ["#4f7e2e", "#2a4a1c"], grass: 1,
    farm: { size: 320, tracks: 0.7, trackW: 2, inset: 1.2, crop: { kind: "vine", gap: 1.5, step: 0.65, size: [0.75, 1.05], jitter: 0.08 } },
    layers: [
      { kinds: [["grasstuft", 1]], zone: "edge", density: 0.12, size: [0.5, 1.0], spacing: 0.6, clump: 0.5 },
      { kinds: [["poppies", 1]], zone: "edge", density: 0.05, size: [0.6, 1.1], spacing: 0.6, clump: 0.8 },
      { kinds: [["grasstuft", 1]], zone: "field", density: 0.02, size: [0.4, 0.8], spacing: 0.6 }
    ]
  },
  {
    // Champs de lavande : rangs serrés de boules violettes (1,6 m entre les rangs), terre claire et
    // caillouteuse, chemins de terre, quelques chênes isolés.
    id: "lavender", soil: BIOME_SOILS.lavender, swatch: ["#a89c84", "#8a68b8"],
    farm: { size: 300, tracks: 0.6, trackW: 2, inset: 1, crop: { kind: "lavender", gap: 1.05, step: 0.6, size: [0.8, 1.15], jitter: 0.06 } },
    layers: [
      { kinds: [["oak", 1]], canopy: true, zone: "edge", density: 0.0015, size: [0.6, 0.9], spacing: 0.6 },
      { kinds: [["drygrass", 1]], zone: "edge", density: 0.08, size: [0.5, 0.9], spacing: 0.6, clump: 0.6 },
      { kinds: [["wildflowers", 1]], zone: "edge", density: 0.03, size: [0.6, 1.0], spacing: 0.6, clump: 0.8 }
    ]
  },
  {
    // Champs de blé : parcelles de blé mûr, chemins de terre, bordures d'herbe où poussent
    // coquelicots et bleuets, un arbre isolé ici et là.
    id: "wheatfields", soil: BIOME_SOILS.wheatfields, swatch: ["#d8b464", "#4f7e2e"], grass: 1,
    farm: { size: 450, tracks: 0.6, trackW: 2.2, inset: 1.2, fieldSoil: "wheat" },
    layers: [
      { kinds: [["oak", 1]], canopy: true, zone: "edge", density: 0.002, size: [0.8, 1.1], spacing: 0.6 },
      { kinds: [["poppies", 1]], zone: "edge", density: 0.1, size: [0.6, 1.2], spacing: 0.55, clump: 0.7 },
      { kinds: [["wildflowers", 1]], zone: "edge", density: 0.04, size: [0.6, 1.0], spacing: 0.6, clump: 0.8 },
      { kinds: [["grasstuft", 1]], zone: "edge", density: 0.08, size: [0.5, 1.0], spacing: 0.6, clump: 0.5 },
      { kinds: [["poppies", 1]], zone: "field", density: 0.004, size: [0.5, 0.9], spacing: 0.8, clump: 0.9 }
    ]
  },
  {
    // Verger : pommiers en quinconce (6 m entre les rangs et entre les arbres), herbe fauchée,
    // fleurs au pied des arbres, chemins de terre.
    id: "orchard", soil: BIOME_SOILS.orchard, swatch: ["#4f7e2e", "#c8281c"], grass: 1,
    farm: { size: 500, tracks: 0.4, trackW: 2, inset: 1.6, crop: { kind: "appletree", gap: 4, step: 4, size: [0.75, 1.05], jitter: 0.25, grid: true, missing: 0.05 } },
    layers: [
      { kinds: [["wildflowers", 1]], density: 0.04, size: [0.6, 1.1], spacing: 0.6, light: "sun", clump: 0.8 },
      { kinds: [["grasstuft", 1]], zone: "edge", density: 0.08, size: [0.5, 1.0], spacing: 0.6, clump: 0.5 }
    ]
  },
  {
    // Bocage : prés et champs enclos de haies vives (buissons serrés, un chêne tous les 10 à 15 m),
    // chemins creux entre les haies.
    id: "bocage", soil: BIOME_SOILS.bocage, swatch: ["#4f7e2e", "#1e4a1e"], grass: 1,
    farm: { size: 280, tracks: 0.3, trackW: 2, inset: 2, fieldSoils: [null, null, "wheat"], hedges: { kind: "bush", tree: "oak", every: 8 } },
    layers: [
      { kinds: [["wildflowers", 1]], zone: "field", density: 0.03, size: [0.6, 1.1], spacing: 0.6, light: "sun", clump: 0.9 },
      { kinds: [["grasstuft", 1]], zone: "edge", density: 0.15, size: [0.5, 1.0], spacing: 0.6, clump: 0.5 },
      { kinds: [["fern", 1]], zone: "edge", density: 0.03, size: [0.6, 1.0], spacing: 0.7, light: "shade", clump: 0.6 }
    ]
  },
  {
    // Canyon de grès : un fond de sable qui serpente entre deux falaises de grès rouge, le plateau
    // de grès au-dessus. Blocs effondrés au pied des parois, d'autres qui ont roulé jusqu'au milieu,
    // herbe sèche et buissons secs au fond, presque rien sur la dalle.
    id: "canyonsand", soil: BIOME_SOILS.canyonsand, swatch: ["#c06a40", "#d8b47a"],
    canyon: { floor: [7, 12], wall: [2.5, 4.5], floorSoil: "desert", rock: "red" },
    layers: [
      { kinds: [["redboulder", 1]], zone: "foot", density: 0.04, size: [0.3, 1.2], spacing: 0.8, clump: 0.6 },
      // Des blocs ont roulé plus loin : quelques-uns jusqu'au milieu du fond.
      { kinds: [["redboulder", 1]], zone: "floor", density: 0.008, size: [0.2, 0.7], spacing: 0.9, clump: 0.5 },
      { kinds: [["dryshrub", 1]], zone: "floor", density: 0.01, size: [0.6, 1.2], spacing: 1, clump: 0.5 },
      { kinds: [["drygrass", 1]], zone: "floor", density: 0.03, size: [0.6, 1.2], spacing: 0.8, clump: 0.7 },
      { kinds: [["dryshrub", 1]], zone: "rim", density: 0.003, size: [0.5, 1.0], spacing: 1.2 },
      { kinds: [["drygrass", 1]], zone: "rim", density: 0.006, size: [0.5, 1.0], spacing: 1, clump: 0.7 },
      { kinds: [["redboulder", 1]], zone: "rim", density: 0.001, size: [0.4, 1.0], spacing: 1.5 }
    ]
  },
  {
    // Canyon rocheux : un lit de torrent à sec, galets et graviers, entre deux falaises grises ; le
    // plateau d'éboulis au-dessus. Blocs et éboulis au pied des parois, d'autres qui ont roulé
    // jusqu'au milieu ; genévriers, touffes d'herbe et pins rabougris là où la terre tient.
    id: "canyonrock", soil: BIOME_SOILS.canyonrock, swatch: ["#4a4744", "#948a74"],
    canyon: { floor: [8, 14], wall: [3, 5], floorSoil: "gravel", rock: "grey" },
    layers: [
      { kinds: [["pine", 1]], canopy: true, zone: "rim", density: 0.002, size: [0.4, 0.75], spacing: 0.6 },
      { kinds: [["boulder", 1]], zone: "foot", density: 0.05, size: [0.3, 1.3], spacing: 0.8, clump: 0.6 },
      { kinds: [["scree", 1]], zone: "foot", density: 0.04, size: [0.6, 1.3], spacing: 0.8, clump: 0.7 },
      // Des blocs ont roulé plus loin : quelques-uns jusqu'au milieu du fond.
      { kinds: [["boulder", 1]], zone: "floor", density: 0.009, size: [0.2, 0.75], spacing: 0.9, clump: 0.5 },
      { kinds: [["grasstuft", 1]], zone: "floor", density: 0.02, size: [0.5, 1.0], spacing: 0.8, clump: 0.7 },
      { kinds: [["juniper", 1]], zone: "rim", density: 0.008, size: [0.5, 1.0], spacing: 0.8 },
      { kinds: [["grasstuft", 1]], zone: "rim", density: 0.05, size: [0.5, 1.1], spacing: 0.7, clump: 0.7 },
      { kinds: [["boulder", 1]], zone: "rim", density: 0.006, size: [0.3, 1.0], spacing: 0.9, clump: 0.6 }
    ]
  }
];
export const BIOME_BY_ID = new Map(BIOMES.map((b) => [b.id, b]));

/** Nombre de variantes de chaque plante du sous-bois, et leurs graines. */
const SMALL_VARIANTS = 10, SMALL_SEEDS = 7001;

const pickWeighted = (list, rand) => {
  let x = rand() * list.reduce((a, [, w]) => a + w, 0);
  for (const [id, w] of list) { if ((x -= w) <= 0) return id; }
  return list[0][0];
};

/**
 * Peint le sol du biome dans `rings` et y sème sa végétation (en plus de celle déjà là, en
 * respectant les espacements). density : multiplicateur des densités.
 * @returns {number}  nombre de plantes posées (-1 : biome inconnu)
 */
export function sowBiome(map, rings, biomeId, rand, { density = 1 } = {}) {
  const biome = BIOME_BY_ID.get(biomeId);
  if (!biome || !rings?.length) return -1;
  M.paintArea(map, rings, biome.soil);
  addGrass(map, rings, biome, rand);
  addPuddles(map, rings, biome, rand, density);
  const start = map.props.length, count = sowLayers(map, rings, biome, rand, density, false, rings);
  if (count <= 0 || !map.cliffs?.length) return count;
  // Rien ne pousse sur une paroi : on retire ce qui vient d'être semé dessus.
  const onFace = onCliffFace(map.cliffs), fresh = map.props.slice(start);
  const kept = fresh.filter((p) => { const def = TREE_BY_TYPE.get(p.type); return !onFace(p.x, p.y, def ? treeRadius(def, p.k) * 0.7 : 0.3); });
  map.props.length = start;
  map.props.push(...kept);
  return count - (fresh.length - kept.length);
}

/** Sols où rien ne pousse : eau, sols construits, plages et roche. */
const BARE = ["water", "stone", "wood", "cobble", "sand", "rock", "cliff", "redcliff", "clifftop", "redclifftop"];

/** Sentier de terre battue : les feuilles y tombent, les racines le traversent. */
const isTrail = (q) => q.terrain === "dirt" && !q.edge && !q.planks && !q.b;
/** Ce qui se pose sur un sentier sans le barrer. */
const ON_TRAIL = ["leaffall", "roots"].map((k) => `${TREE_PREFIX}${k}`);

/** Feuilles mortes et racines le long des sentiers d'une forêt, plus serrées vers les bords. */
function dressTrails(map, rand, density) {
  const area = biomeArea(map, { trails: true });
  let n = 0;
  for (const q of map.paths.filter(isTrail)) {
    const pts = flattenNodes(q.nodes, q.closed, 0.05), reach = M.pathReach(q);
    let next = rand() * 2;
    for (let i = 1, run = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], L = Math.hypot(bx - ax, by - ay);
      while (L && next < run + L) {
        const t = (next - run) / L, side = rand() < 0.5 ? -1 : 1, root = rand() < 0.1, off = side * reach * (root ? 1 : 0.35 + rand() * 0.65);
        const x = ax + (bx - ax) * t - ((by - ay) / L) * off, y = ay + (by - ay) * t + ((bx - ax) / L) * off;
        next += (0.8 + rand() * 1.4) / Math.max(0.2, density);
        if (!poly.pointInRings(area, x, y)) continue;
        // Mêmes graines que les autres petites plantes : les dessins servent plusieurs fois.
        const p = M.addProp(map, `${TREE_PREFIX}${root ? "roots" : "leaffall"}`, x, y, Math.round(rand() * 360), root ? 0.6 : 0.8 + Math.floor(rand() * 4) * (0.4 / 3), SMALL_SEEDS + Math.floor(rand() * SMALL_VARIANTS));
        if (p) { p.b = 1; n++; }
      }
      run += L;
    }
  }
  return n;
}

/** Là où le biome de la carte peut semer : toute la carte, moins l'eau, les pièces, les chemins, les murs et les sols nus. */
export function biomeArea(map, { trails = false } = {}) {
  let blocked = [...waterRings(map), ...map.rooms, ...M.wallBarrier(map, 0.3)];
  for (const t of BARE) blocked.push(...(map.terrains[t] ?? []));
  for (const q of map.paths ?? []) {
    if (trails && isTrail(q)) continue;
    const pts = flattenNodes(q.nodes, q.closed, 0.05);
    blocked.push(...poly.strokeRings(q.closed ? [...pts, pts[0]] : pts, M.pathReach(q) + (q.planks ? 0.7 : 0.1)));
  }
  const all = poly.rectRings(0, 0, map.width, map.height);
  return blocked.length ? poly.difference(all, poly.union([], blocked)) : all;
}

/**
 * Retire les plantes semées par un biome (ou au pinceau Biome) qui se retrouvent là où rien ne
 * pousse : eau, pièce, chemin, sol nu peints après coup. Les arbres posés à la main sont retirés
 * seulement quand de l'eau vient d'être peinte sous leur pied (before : la carte avant le
 * changement) ; un arbre posé exprès dans l'eau reste. Les objets restent toujours.
 * @param {object} [before]  carte avant le changement
 * @returns {number}  plantes retirées
 */
export function pruneBiome(map, before = null) {
  const sown = map.props.some((p) => p.b);
  const manual = before ? map.props.filter((p) => !p.b && TREE_BY_TYPE.has(p.type)) : [];
  if (!sown && !manual.length) return 0;
  const area = sown ? biomeArea(map) : null;
  let drowned = null;
  if (manual.length) {
    const now = waterRings(map), was = waterRings(before);
    drowned = new Set(manual.filter((p) => !TREE_BY_TYPE.get(p.type)?.water && poly.pointInRings(now, p.x, p.y) && !poly.pointInRings(was, p.x, p.y)));
  }
  const n = map.props.length;
  // Plantes d'eau semées (nénuphars) : gardées sur l'eau, retirées ailleurs.
  let water = null, trails = null;
  map.props = map.props.filter((p) => {
    if (!p.b) return !drowned?.has(p);
    // Objets de guerre posés par le biome (échelles, cratères…) : ils ne poussent pas, ils restent.
    if (!TREE_BY_TYPE.has(p.type)) return true;
    if (TREE_BY_TYPE.get(p.type)?.water) return poly.pointInRings(water ??= waterRings(map), p.x, p.y);
    if (ON_TRAIL.includes(p.type)) return poly.pointInRings(trails ??= biomeArea(map, { trails: true }), p.x, p.y);
    return poly.pointInRings(area, p.x, p.y);
  });
  return n - map.props.length;
}

/**
 * Toute la carte devient le biome : son sol en fond (sous les sols peints), sa végétation semée
 * partout où elle peut pousser. Les plantes d'un biome précédent sont retirées d'abord ; celles
 * posées à la main restent. Biome null : retire le biome et ses plantes.
 * war : réglages de la guerre de tranchées (war.js), un sous-état du biome.
 * @returns {number}  plantes posées
 */
export function applyBiome(map, biomeId, rand, { density = 1, war = null } = {}) {
  // La terre retournée par une guerre précédente redevient le sol du biome.
  if (map.biome?.war) for (const id of CHURN_SOILS) delete map.terrains[id];
  map.props = map.props.filter((p) => !p.b);
  map.paths = (map.paths ?? []).filter((q) => !q.b);
  map.walls = (map.walls ?? []).filter((w) => !w.b);
  map.cliffs = (map.cliffs ?? []).filter((c) => !c.b);
  if (map.waterData) map.waterData.currents = map.waterData.currents.filter((c) => !c.b);
  const biome = BIOME_BY_ID.get(biomeId);
  if (!biome) { map.biome = null; return 0; }
  const fight = WARLESS.includes(biome.id) ? null : normalizeWar(war);
  map.biome = { id: biome.id, density, ...(fight ? { war: fight } : {}) };
  if (biome.canyon) ZONES.set(map, addCanyon(map, rand, biome.canyon));
  // La zone ne change qu'avec les parcelles (chemins) et les flaques (eau) : calculée une fois sinon.
  let area = biomeArea(map);
  addGrass(map, area, biome, rand);
  // Les parcelles (blé…) se peignent par-dessus l'herbe des bordures.
  if (biome.farm) { ZONES.set(map, addFarm(map, rand, biome.farm)); area = biomeArea(map); }
  addPuddles(map, area, biome, rand, density);
  if (biome.puddles) area = biomeArea(map);
  let count = sowLayers(map, area, biome, rand, density, true, null);
  if (biome.trail) count += dressTrails(map, rand, density);
  count -= clearCliffFaces(map, map.cliffs);
  if (!fight) return count;
  // Les tranchées coupent les chemins du biome (parcelles) ; ceux tracés à la main les arrêtent.
  const tracks = map.paths.filter((q) => q.b && !q.planks), farm = tracks.length > 0;
  if (farm) map.paths = map.paths.filter((q) => !tracks.includes(q));
  const free = farm ? biomeArea(map) : area;
  map.paths.unshift(...tracks);
  addWar(map, rand, fight, free);
  return map.props.filter((p) => p.b && TREE_BY_TYPE.has(p.type)).length;
}

/**
 * Retire les plantes semées par un biome (`b`) qui poussent sur la paroi de ces falaises (ou la
 * débordent). Les objets posés à la main restent.
 * @returns {number} le nombre retiré
 */
export function clearCliffFaces(map, cliffs) {
  if (!cliffs?.length) return 0;
  const onFace = onCliffFace(cliffs), before = map.props.length;
  map.props = map.props.filter((p) => {
    if (!p.b) return true;
    const def = TREE_BY_TYPE.get(p.type);
    return !onFace(p.x, p.y, def ? treeRadius(def, p.k) * 0.7 : 0.3);
  });
  return before - map.props.length;
}

/** Zones d'un biome en plusieurs parties (canyon : fond, pied des parois, plateau), le temps du semis. */
const ZONES = new WeakMap();

/**
 * Anneau rééchantillonné tous les `step` et lissé par moyenne glissante (±`half` points, `passes` fois).
 * @param {[number, number][]} pts
 */
function smoothRing(pts, step, half, passes) {
  const out = [];
  for (let k = 0; k < pts.length; k++) {
    const [ax, ay] = pts[k], [bx, by] = pts[(k + 1) % pts.length], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let i = 0; i < n; i++) out.push([ax + (bx - ax) * i / n, ay + (by - ay) * i / n]);
  }
  let cur = out;
  for (let p = 0; p < passes; p++) {
    const N = cur.length;
    cur = cur.map((_, k) => {
      let x = 0, y = 0;
      for (let d = -half; d <= half; d++) { const q = cur[(k + d + N) % N]; x += q[0]; y += q[1]; }
      return [x / (2 * half + 1), y / (2 * half + 1)];
    });
  }
  return cur;
}

/**
 * Canyon : un fond qui traverse la carte en serpentant (largeur floor, en cases), fait de taches le
 * long d'un axe ; tout autour, le plateau (le sol du biome). Le bord du fond est le pied d'une
 * falaise (cliff.js) qui monte vers le plateau sur `wall` cases, avec un mur Foundry au pied.
 * @returns {{floor, foot, rim}}  zones de semis (anneaux) : le fond, le pied des parois, le plateau
 */
function addCanyon(map, rand, c) {
  const W = map.width, H = map.height;
  const angle = (rand() < W / (W + H) ? 0 : Math.PI / 2) + (rand() - 0.5) * 0.7, ca = Math.cos(angle), sa = Math.sin(angle);
  const L = Math.hypot(W, H) / 2 + 6, off = (rand() - 0.5) * Math.min(W, H) * 0.2;
  const amp = 1 + rand() * 3, freq = 0.06 + rand() * 0.06, ph = rand() * 6.28;
  const fr = (c.floor[0] + rand() * (c.floor[1] - c.floor[0])) / 2, wr = c.wall[0] + rand() * (c.wall[1] - c.wall[0]);
  let floor = [];
  for (let s = -L; s <= L + 0.01; s += 1.6) {
    const side = off + amp * Math.sin(s * freq + ph), x = W / 2 + ca * s - sa * side, y = H / 2 + sa * s + ca * side;
    floor = poly.union(floor, [blob(x, y, fr * (0.8 + rand() * 0.4), rand, 0.85 + rand() * 0.15)]);
  }
  // Contour adouci : les taches laissent des creux anguleux où une paroi se replierait sur elle-même.
  floor = poly.normalizeRings(floor.map((ring) => poly.pointsRing(smoothRing(poly.ringPoints(ring), 0.4, 5, 2))));
  const all = poly.rectRings(0, 0, W, H), inFloor = poly.intersection(floor, all);
  // Le sol du fond passe un peu sous le pied : pas de plateau entre la paroi et le fond.
  M.paintArea(map, poly.intersection(poly.offsetRings(floor, 0.4), all), c.floorSoil);
  // Une falaise par contour du fond, qui monte vers l'extérieur (le plateau).
  for (const ring of floor) {
    const pts = poly.ringPoints(ring);
    if (pts.length < 3) continue;
    const cliff = M.addCliff(map, pts.map(([x, y]) => ({ x, y })), { width: wr, side: poly.ringArea(ring) > 0 ? -1 : 1, rock: c.rock, closed: true, seed: Math.floor(rand() * 2 ** 31) });
    if (cliff) cliff.b = 1;
  }
  // La paroi déborde un peu de sa largeur (bord déchiqueté) : le plateau commence au-delà.
  const face = poly.offsetRings(floor, wr * 1.35 + 0.6);
  return { floor: inFloor, foot: poly.difference(inFloor, poly.offsetRings(inFloor, -2.5)), rim: poly.difference(all, face) };
}

/**
 * Herbe vivante (brins qui ondulent au vent) : toute la zone (grass 1) ou des plaques qui en
 * couvrent la part demandée (lande, montagne : là où la terre tient).
 */
function addGrass(map, rings, biome, rand) {
  if (!biome.grass) return;
  if (biome.grass >= 1) { M.paintArea(map, rings, "grass"); return; }
  const b = poly.ringsBounds(rings);
  if (!b) return;
  const target = poly.totalArea(rings) * biome.grass;
  let grass = [];
  for (let t = 0; t < 400 && poly.totalArea(grass) < target; t++) {
    const x = b.x0 + rand() * (b.x1 - b.x0), y = b.y0 + rand() * (b.y1 - b.y0);
    if (!poly.pointInRings(rings, x, y)) continue;
    grass = poly.union(grass, [blob(x, y, 1.5 + rand() * 4, rand)]);
  }
  M.paintArea(map, poly.intersection(grass, rings), "grass");
}

/** Tache aux bords irréguliers (cases), autour de (cx, cy). */
function blob(cx, cy, r, rand, el = 0.6 + rand() * 0.4) {
  const ph = [rand() * 6.28, rand() * 6.28, rand() * 6.28], rot = rand() * 6.28, pts = [];
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    const q = r * (1 + 0.18 * Math.sin(a * 2 + ph[0]) + 0.12 * Math.sin(a * 3 + ph[1]) + 0.07 * Math.sin(a * 5 + ph[2]));
    const lx = Math.cos(a) * q, ly = Math.sin(a) * q * el;
    pts.push([cx + lx * Math.cos(rot) - ly * Math.sin(rot), cy + lx * Math.sin(rot) + ly * Math.cos(rot)]);
  }
  return poly.pointsRing(pts);
}

/**
 * Eau d'un marais : des chenaux qui serpentent à travers la zone, s'élargissent par endroits en
 * étangs, se rejoignent ; quelques îlots de vase dans les étangs. Jusqu'à `cover` de la zone.
 */
function marshWater(rings, b, rand, cover) {
  const W = b.x1 - b.x0, H = b.y1 - b.y0, area = poly.totalArea(rings);
  const target = area * cover;
  let water = [];
  // Part d'eau : la zone couvre presque toujours l'eau (les débords sur ses bords comptent peu).
  const wet = () => poly.totalArea(water);
  const channels = Math.max(1, Math.round(area / 220));
  for (let c = 0; c < channels * 3 && (c < channels || wet() < target * 0.7); c++) {
    // Départ sur un bord, cap vers l'intérieur ; largeur qui varie doucement.
    const side = Math.floor(rand() * 4);
    let x = side === 0 ? b.x0 : side === 1 ? b.x1 : b.x0 + rand() * W;
    let y = side === 2 ? b.y0 : side === 3 ? b.y1 : b.y0 + rand() * H;
    let head = Math.atan2(b.y0 + H / 2 - y, b.x0 + W / 2 - x) + (rand() - 0.5) * 1.2;
    const steps = Math.ceil(Math.hypot(W, H) * (0.6 + rand() * 0.5) / 0.8);
    const w0 = 0.7 + rand() * 0.6, ph = rand() * 6.28;
    const blobs = [], pts = [[x, y]];
    // Le chenal en tronçons de six pas, chacun de sa largeur (tracés épais, peu de sommets).
    const flush = (i) => {
      if (pts.length < 2) return;
      const r = w0 * (1 + 0.45 * Math.sin(i * 0.23 + ph) + 0.25 * Math.sin(i * 0.61 + ph * 2));
      blobs.push(...poly.strokeRings(pts.splice(0, pts.length - 1), Math.max(0.45, r)));
    };
    for (let i = 0; i < steps; i++) {
      head += (rand() - 0.5) * 0.5;
      x += Math.cos(head) * 0.8; y += Math.sin(head) * 0.8;
      if (x < b.x0 - 2 || y < b.y0 - 2 || x > b.x1 + 2 || y > b.y1 + 2) break;
      pts.push([x, y]);
      if (pts.length >= 6) flush(i);
      // Étang : le chenal s'élargit.
      if (rand() < 0.045) blobs.push(blob(x + (rand() - 0.5) * 2, y + (rand() - 0.5) * 2, 1.8 + rand() * 2.6, rand));
    }
    flush(steps);
    water = poly.union(water, blobs);
  }
  // Mares isolées, jusqu'à la part d'eau voulue.
  for (let i = 0; i < 40 && wet() < target; i++) {
    const add = [];
    for (let k = 0; k < 4; k++) add.push(blob(b.x0 + rand() * W, b.y0 + rand() * H, 1 + rand() * 2.4, rand));
    water = poly.union(water, add);
  }
  // Îlots de vase dans les grandes eaux.
  const isles = [];
  for (let i = 0; i < area / 90; i++) {
    const x = b.x0 + rand() * W, y = b.y0 + rand() * H, r = 0.8 + rand() * 1.6;
    if (poly.pointInRings(water, x, y) && poly.pointInRings(water, x + r * 1.6, y) && poly.pointInRings(water, x - r * 1.6, y)) isles.push(blob(x, y, r, rand));
  }
  if (isles.length) water = poly.difference(water, isles);
  return poly.intersection(water, rings);
}

/** Eau du biome (marais) : chenaux et étangs, ou flaques, dans la zone semée. */
function addPuddles(map, rings, biome, rand, density) {
  const pd = biome.puddles;
  const b = pd && poly.ringsBounds(rings);
  if (!b) return;
  let water;
  if (pd.channels) water = marshWater(rings, b, rand, Math.min(0.7, pd.cover * density));
  else {
    const blobs = [], want = Math.round(poly.totalArea(rings) * pd.density * density + rand() - 0.5);
    for (let i = 0, tries = 0; i < want && tries < want * 10; tries++) {
      const cx = b.x0 + rand() * (b.x1 - b.x0), cy = b.y0 + rand() * (b.y1 - b.y0);
      if (!poly.pointInRings(rings, cx, cy)) continue;
      blobs.push(blob(cx, cy, pd.size[0] + rand() * (pd.size[1] - pd.size[0]), rand));
      i++;
    }
    water = blobs.length ? poly.intersection(poly.union([], blobs), rings) : [];
  }
  if (!water.length) return;
  M.paintArea(map, water, "water");
  // Eau du biome (marais : boueuse, sombre et verte, lentilles d'eau).
  if (pd.type && map.waterData) paintZone(map.waterData, water, pd.type);
  // Courants lents le long des chenaux (de toute l'eau de la carte, qui se rejoignent).
  if (pd.channels) generateCurrents(map, rand, { speed: [0.3, 0.5], mark: { b: true } });
  if (pd.bridges) addBridges(map, rings, water, b, rand, density);
}

/**
 * Ponts de planches du marais : passerelles droites jetées par-dessus les chenaux étroits, d'une
 * rive à l'autre (eau traversée : 1,2 à 6 cases), espacées. Chemins « wood » marqués b (retirés
 * avec le biome) et planks (dessin en planches disjointes).
 */
function addBridges(map, rings, water, b, rand, density) {
  if (!M.isTerrain(map, "wood")) return;
  const res = 0.25, wet = waterDistance(water, b, res), zone = waterDistance(rings, b, res);
  if (!wet || !zone) return;
  const isWet = (x, y) => wet.at(x, y) === 0, isLand = (x, y) => zone.at(x, y) === 0 && !isWet(x, y);
  const want = Math.max(1, Math.round(poly.totalArea(rings) / 260 * density));
  const W = b.x1 - b.x0, H = b.y1 - b.y0, mids = [];
  for (let t = 0, n = 0; t < want * 120 && n < want; t++) {
    const x = b.x0 + rand() * W, y = b.y0 + rand() * H;
    // Départ : sur la terre, au bord de l'eau.
    if (!isLand(x, y) || wet.at(x, y) > 0.6) continue;
    let best = null;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + rand() * 0.2, dx = Math.cos(a), dy = Math.sin(a);
      // Avance jusqu'à l'eau, la traverse, retrouve la terre ferme.
      let s = 0, enter = -1, exit = -1;
      while (s < 8) {
        s += res;
        const px = x + dx * s, py = y + dy * s;
        if (enter < 0) { if (isWet(px, py)) enter = s; else if (s > 1) break; }
        else if (!isWet(px, py)) { exit = s; break; }
      }
      if (enter < 0 || exit < 0) continue;
      const span = exit - enter;
      if (span < 1.2 || span > 6) continue;
      // Rive d'arrivée : de la terre sur au moins 0,6 case.
      if (!isLand(x + dx * (exit + 0.6), y + dy * (exit + 0.6))) continue;
      if (!best || span < best.span) best = { span, a: [x + dx * (enter - 0.55), y + dy * (enter - 0.55)], b: [x + dx * (exit + 0.55), y + dy * (exit + 0.55)] };
    }
    if (!best) continue;
    const mx = (best.a[0] + best.b[0]) / 2, my = (best.a[1] + best.b[1]) / 2;
    if (mids.some(([ox, oy]) => Math.hypot(ox - mx, oy - my) < 7)) continue;
    const q = M.addPath(map, [{ x: best.a[0], y: best.a[1] }, { x: best.b[0], y: best.b[1] }], { width: 0.9 + rand() * 0.35, terrain: "wood" });
    if (!q) continue;
    q.planks = true; q.b = true;
    mids.push([mx, my]); n++;
  }
}

/**
 * Lucioles d'un marais : points d'ancrage (cases) au-dessus de l'eau et des rives, là où elles
 * tournoient dans la scène. null hors marais.
 */
export function fireflySpots(map, seed = 1) {
  if (map.biome?.id !== "marsh") return null;
  const water = waterRings(map);
  if (!water.length) return null;
  const b = { x0: 0, y0: 0, x1: map.width, y1: map.height };
  const dist = waterDistance(water, b, 0.5);
  if (!dist) return null;
  const rand = mulberry32(seed);
  const want = Math.min(260, Math.round((map.width * map.height) / 12 * (map.biome.density ?? 1)));
  const out = [];
  for (let t = 0; t < want * 8 && out.length < want; t++) {
    const x = rand() * map.width, y = rand() * map.height, d = dist.at(x, y);
    if (d > 2.5 || (d === 0 && rand() < 0.4)) continue;
    if (map.rooms.length && poly.pointInRings(map.rooms, x, y)) continue;
    out.push([Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
  }
  return out.length ? out : null;
}

function openWater(map) {
  const w = waterRings(map), deck = [];
  for (const q of map.paths ?? []) {
    if (q.terrain === "water") continue;
    const pts = flattenNodes(q.nodes, q.closed, 0.05);
    deck.push(...poly.strokeRings(q.closed ? [...pts, pts[0]] : pts, q.width / 2 + 0.15));
  }
  return deck.length && w.length ? poly.difference(w, deck) : w;
}

/** Une case = 1,5 m ; un hectare = 4 444 cases. */
const HA = 10000 / 2.25;

/**
 * Semis d'un biome, comme pousse une vraie forêt :
 *  1. trouées de chablis (biome.gaps, par hectare) : un géant tombé au sol, pas d'arbre autour ;
 *  2. strates d'arbres (canopy), des plus grands aux plus petits, hors des trouées ;
 *  3. carte de lumière : l'ombre portée au sol par toutes les couronnes posées ;
 *  4. sous-bois et sol : chaque strate prend la lumière qu'elle aime (light « sun » : trouées,
 *     lisières, bords de l'eau ; « shade » : sous les couronnes), en taches (clump), et sa densité
 *     vaut pour les endroits qui lui conviennent.
 * scope : zone du pinceau (null : toute la carte) ; rings : là où le biome peut semer (sans l'eau).
 * Strates onWater : sur l'eau de la zone ; nearWater : à moins de tant de cases de l'eau.
 */
function sowLayers(map, rings, biome, rand, density, mark, scope) {
  // Strates d'une partie du biome (canyon : zone « floor », « foot » ou « rim ») : semées là seulement.
  const zones = ZONES.get(map);
  const zoned = (layer) => (layer.zone && zones?.[layer.zone] ? poly.intersection(rings, zones[layer.zone]) : rings);
  let placed = 0, water = null, dist = null;
  // Eau libre : sans les ponts et passerelles posés dessus.
  const waterNow = () => (water ??= openWater(map));
  const b = poly.ringsBounds(rings);
  if (!b) return 0;
  const area = poly.totalArea(rings);
  // 1. Trouées.
  const gaps = [];
  if (biome.gaps) {
    const g = biome.gaps, want = (area / HA) * g.perHa * density;
    const n = Math.floor(want) + (rand() < want % 1 ? 1 : 0);
    for (let t = 0; t < n * 20 && gaps.length < n; t++) {
      const x = b.x0 + rand() * (b.x1 - b.x0), y = b.y0 + rand() * (b.y1 - b.y0);
      if (!poly.pointInRings(rings, x, y)) continue;
      const r = g.r[0] + rand() * (g.r[1] - g.r[0]);
      if (gaps.some((q) => Math.hypot(q.x - x, q.y - y) < q.r + r)) continue;
      gaps.push({ x, y, r });
      // Le géant tombé : un tronc couché qui traverse la trouée.
      if (g.log) {
        const prop = M.addProp(map, `${TREE_PREFIX}${g.log}`, x, y, Math.round(rand() * 360), 0.9 + rand() * 0.5, Math.floor(rand() * 2 ** 32));
        if (prop && mark) prop.b = 1;
        if (prop) placed++;
      }
    }
  }
  const inGap = (x, y) => gaps.some((q) => Math.hypot(q.x - x, q.y - y) < q.r);
  // 2. Arbres, des plus grands aux plus petits.
  const isCanopy = (l) => l.canopy || (!biome.layers.some((m) => m.canopy) && l === biome.layers.at(-1));
  const trees = biome.layers.filter(isCanopy).sort((p, q) => maxW(q) - maxW(p));
  const rest = biome.layers.filter((l) => !isCanopy(l));
  // En forêt, les grands troncs s'écartent des sentiers : le passage reste visible entre les couronnes.
  let wood = rings;
  if (biome.trail) {
    const lanes = (map.paths ?? []).filter(isTrail).flatMap((q) => poly.strokeRings(flattenNodes(q.nodes, q.closed, 0.05), M.pathReach(q) + 1.6));
    if (lanes.length) wood = poly.difference(rings, poly.union([], lanes));
  }
  for (const layer of trees) placed += sowLayer(map, layer.zone ? zoned(layer) : wood, biome, layer, rand, density, mark, gaps.length ? (x, y) => !inGap(x, y) : null, null, true);
  // 3. Lumière au sol.
  const light = lightMap(map, b);
  // 4. Le reste.
  for (const layer of rest) {
    const clump = layer.clump ? valueNoise(rand, layer.clumpScale ?? 5) : null;
    const pOf = (x, y) => {
      let p = 1;
      if (layer.light === "sun") p = Math.pow(light.at(x, y), 1.5);
      else if (layer.light === "shade") p = 0.15 + 0.85 * (1 - light.at(x, y));
      if (layer.gap && inGap(x, y)) p = Math.min(1, p * 3);
      if (clump) p *= (1 - layer.clump) + layer.clump * 2 * clump(x, y);
      return Math.min(1, p);
    };
    if (layer.onWater) {
      placed += sowLayer(map, scope ? poly.intersection(waterNow(), scope) : waterNow(), biome, layer, rand, density, mark);
    } else if (layer.nearWater) {
      // Près de l'eau : distance à l'eau lue dans une grille (bien plus rapide qu'un décalage
      // des contours de l'eau, très découpés dans un marais).
      if (!waterNow().length) continue;
      dist ??= waterDistance(waterNow(), b);
      if (!dist) continue;
      const d = layer.nearWater;
      placed += sowLayer(map, rings, biome, layer, rand, density, mark, (x, y) => dist.at(x, y) <= d && rand() < pOf(x, y), dist.areaWithin(d) * meanOf(pOf, rings, b, rand, (x, y) => dist.at(x, y) <= d));
    } else {
      const plain = !layer.light && !clump && !layer.gap, R = zoned(layer);
      if (!R.length) continue;
      placed += sowLayer(map, R, biome, layer, rand, density, mark, plain ? null : (x, y) => rand() < pOf(x, y), plain ? null : poly.totalArea(R) * meanOf(pOf, R, poly.ringsBounds(R), rand));
    }
  }
  ZONES.delete(map);
  return placed;
}

/** Plus grande couronne d'une strate (cases). */
const maxW = (layer) => Math.max(...layer.kinds.map(([k]) => (TREE_BY_TYPE.get(`${TREE_PREFIX}${k}`)?.w ?? 1) * layer.size[1]));

/** Moyenne de p sur la zone (tirage de points) : la part de la zone qui convient à la strate. */
function meanOf(p, rings, b, rand, where = null) {
  let s = 0, n = 0;
  for (let t = 0; t < 1600 && n < 300; t++) {
    const x = b.x0 + rand() * (b.x1 - b.x0), y = b.y0 + rand() * (b.y1 - b.y0);
    if (!poly.pointInRings(rings, x, y) || (where && !where(x, y))) continue;
    s += p(x, y); n++;
  }
  return n ? s / n : 0;
}

/** Bruit doux (0..1), une valeur tirée tous les `scale` cases, lissée entre elles. */
function valueNoise(rand, scale) {
  const cache = new Map(), seed = rand() * 1e4;
  const v = (i, j) => { const k = `${i},${j}`; if (!cache.has(k)) { const h = Math.sin(i * 127.1 + j * 311.7 + seed) * 43758.5453; cache.set(k, h - Math.floor(h)); } return cache.get(k); };
  return (x, y) => {
    const u = x / scale, w = y / scale, i = Math.floor(u), j = Math.floor(w);
    let fx = u - i, fy = w - j;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = v(i, j) + (v(i + 1, j) - v(i, j)) * fx, c = v(i, j + 1) + (v(i + 1, j + 1) - v(i, j + 1)) * fx;
    return a + (c - a) * fy;
  };
}

/**
 * Lumière au sol (0 : sous une couronne épaisse, 1 : plein ciel), sur une grille d'un demi-case :
 * chaque couronne d'arbre (canopy) laisse passer un peu de lumière, et les couronnes se cumulent.
 */
export function lightMap(map, b, res = 0.5) {
  const x0 = Math.floor(b.x0) - 1, y0 = Math.floor(b.y0) - 1;
  const W = Math.ceil((b.x1 - x0 + 1) / res), H = Math.ceil((b.y1 - y0 + 1) / res);
  const L = new Float32Array(W * H).fill(1);
  for (const p of map.props) {
    const def = TREE_BY_TYPE.get(p.type);
    if (!def?.canopy) continue;
    const r = treeRadius(def, p.k), pass = 0.18;
    const i0 = Math.max(0, Math.floor((p.x - r - x0) / res)), i1 = Math.min(W - 1, Math.ceil((p.x + r - x0) / res));
    const j0 = Math.max(0, Math.floor((p.y - r - y0) / res)), j1 = Math.min(H - 1, Math.ceil((p.y + r - y0) / res));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(x0 + (i + 0.5) * res - p.x, y0 + (j + 0.5) * res - p.y) / r;
      if (d >= 1) continue;
      // Bord de couronne plus clair que le cœur.
      L[j * W + i] *= pass + (1 - pass) * Math.pow(d, 3);
    }
  }
  return { at: (x, y) => { const i = Math.floor((x - x0) / res), j = Math.floor((y - y0) / res); return i < 0 || j < 0 || i >= W || j >= H ? 1 : L[j * W + i]; } };
}

/**
 * Distance à l'eau (cases), sur une grille d'un demi-case : contours remplis ligne par ligne,
 * puis distance de chanfrein en deux passes.
 * @returns {{at:(x:number,y:number)=>number, areaWithin:(d:number)=>number}|null}
 */
function waterDistance(water, b, res = 0.5) {
  if (!b) return null;
  const x0 = b.x0, y0 = b.y0, W = Math.max(1, Math.ceil((b.x1 - b.x0) / res)), H = Math.max(1, Math.ceil((b.y1 - b.y0) / res));
  const D = new Float32Array(W * H).fill(1e9), inW = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) {
    const y = y0 + (j + 0.5) * res, xs = [];
    for (const r of water) {
      const n = r.length / 2;
      for (let k = 0; k < n; k++) {
        const ax = r[k * 2], ay = r[k * 2 + 1], bx = r[((k + 1) % n) * 2], by = r[((k + 1) % n) * 2 + 1];
        if ((ay <= y) !== (by <= y)) xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
      }
    }
    xs.sort((a, c) => a - c);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil((xs[k] - x0) / res - 0.5)), i1 = Math.min(W - 1, Math.floor((xs[k + 1] - x0) / res - 0.5));
      for (let i = i0; i <= i1; i++) { D[j * W + i] = 0; inW[j * W + i] = 1; }
    }
  }
  const S2 = Math.SQRT2;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    let v = D[j * W + i];
    if (i > 0) v = Math.min(v, D[j * W + i - 1] + 1);
    if (j > 0) {
      v = Math.min(v, D[(j - 1) * W + i] + 1);
      if (i > 0) v = Math.min(v, D[(j - 1) * W + i - 1] + S2);
      if (i < W - 1) v = Math.min(v, D[(j - 1) * W + i + 1] + S2);
    }
    D[j * W + i] = v;
  }
  for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) {
    let v = D[j * W + i];
    if (i < W - 1) v = Math.min(v, D[j * W + i + 1] + 1);
    if (j < H - 1) {
      v = Math.min(v, D[(j + 1) * W + i] + 1);
      if (i < W - 1) v = Math.min(v, D[(j + 1) * W + i + 1] + S2);
      if (i > 0) v = Math.min(v, D[(j + 1) * W + i - 1] + S2);
    }
    D[j * W + i] = v;
  }
  return {
    at: (x, y) => {
      const i = Math.floor((x - x0) / res), j = Math.floor((y - y0) / res);
      return i < 0 || j < 0 || i >= W || j >= H ? 1e9 : D[j * W + i] * res;
    },
    // Surface de terre à moins de d de l'eau (cases²).
    areaWithin: (d) => {
      let n = 0;
      for (let k = 0; k < D.length; k++) if (!inW[k] && D[k] * res <= d) n++;
      return n * res * res;
    }
  };
}

function sowLayer(map, rings, biome, layer, rand, density, mark, accept = null, zoneArea = null, unique = false) {
  const b = poly.ringsBounds(rings);
  if (!b) return 0;
  const { x0, y0, x1, y1 } = b;
  const area = zoneArea ?? poly.totalArea(rings);
  // Plantes déjà posées de la strate, pour l'espacement.
  const kindsOf = (l) => new Set(l.kinds.map(([k]) => `${TREE_PREFIX}${k}`));
  let placed = 0;
  {
    const types = kindsOf(layer);
    // Arbres : écartés de tous les arbres (couronnes qui se touchent, sans se confondre) ;
    // le reste, seulement des plantes de sa strate.
    const near = map.props.filter((p) => types.has(p.type) || (unique && TREE_BY_TYPE.get(p.type)?.canopy)).map((p) => ({ x: p.x, y: p.y, r: treeRadius(TREE_BY_TYPE.get(p.type), p.k) }));
    const want = Math.round(area * layer.density * density + rand() - 0.5);
    // Zone qui ne convient qu'en partie : plus d'essais (la plupart sont refusés).
    const ratio = zoneArea ? Math.max(0.03, Math.min(1, zoneArea / Math.max(1e-6, poly.totalArea(rings)))) : 1;
    for (let tries = 0, n = 0; n < want && tries < (want * 12) / ratio; tries++) {
      const x = x0 + rand() * (x1 - x0), y = y0 + rand() * (y1 - y0);
      if (accept && !accept(x, y)) continue;
      if (!poly.pointInRings(rings, x, y)) continue;
      const kind = pickWeighted(layer.kinds, rand), type = `${TREE_PREFIX}${kind}`, def = TREE_BY_TYPE.get(type);
      // Sous-bois (fougères, myrtilles, buissons, souches, champignons) : quelques variantes
      // d'une même plante (graine, taille), dessinées une seule fois chacune et réutilisées,
      // tournées au hasard à l'affichage ; personne ne reconnaît deux fougères identiques et tournées.
      // Les arbres restent tous uniques.
      const small = !unique;
      let k = layer.size[0] + rand() * (layer.size[1] - layer.size[0]);
      if (small) k = layer.size[0] + Math.round((k - layer.size[0]) / (layer.size[1] - layer.size[0]) * 3) / 3 * (layer.size[1] - layer.size[0]);
      const r = treeRadius(def, k);
      if (near.some((q) => Math.hypot(q.x - x, q.y - y) < (q.r + r) * layer.spacing)) continue;
      const angle = Math.round(rand() * 360);
      const seed = small ? SMALL_SEEDS + Math.floor(rand() * SMALL_VARIANTS) : Math.floor(rand() * 2 ** 32);
      const prop = M.addProp(map, type, x, y, angle, k, seed);
      if (!prop) continue;
      if (mark) prop.b = 1;
      near.push({ x, y, r });
      n++; placed++;
    }
  }
  return placed;
}
