/**
 * Arbres générés : squelette en 3D (tronc, charpentières, branches, rameaux) puis feuilles à
 * leur taille et en quantité réelles, accrochées aux rameaux. Vu de dessus, la hauteur règle
 * l'ordre de dessin, la lumière, l'ombre portée et la souplesse au vent.
 *
 * Unités : cases (1 case = 1,5 m). z = hauteur. Rien ici ne dépend du navigateur ni de Foundry :
 * le dessin est dans tree-paint.js.
 */
import { mulberry32 } from "./catalog.js";

export const CASE_M = 1.5;
/** Au-delà, les feuilles sont trop nombreuses pour être dessinées en un temps raisonnable. */
export const MAX_LEAVES = 60000;

/**
 * Essences. form : « broad » (feuillu) ou « conifer ». single : petite plante d'un seul morceau
 * (immobile au vent dans la scène : trop petite pour que ça se voie, et bien plus léger). lai : indice foliaire (m² de feuilles par
 * m² au sol sous la couronne, 3 à 6 en pleine feuille). leafM : longueur d'une feuille, en mètres.
 */
export const SPECIES = {
  oak: {
    form: "broad", depth: 5, fork: 2.6, spread: 0.62, lai: 4.5, leaf: "oak", leafM: 0.11, perTwig: 12,
    trunkH: 1.0, gnarl: 0.13, rise: 0.12, taper: 0.72, laterals: 2.5, rootL: 0.4, trunkW: 0.13, split: 2,
    bark: ["#3a281a", "#6b4a2e"], leaves: { dark: "#1a3212", mid: "#44702a", light: "#a4bf54" }
  },
  birch: {
    form: "broad", depth: 6, fork: 2.2, spread: 0.45, lai: 3.5, leaf: "birch", leafM: 0.06, perTwig: 16,
    trunkH: 1.5, gnarl: 0.05, rise: 0.25, taper: 0.8, laterals: 3, rootL: 0.2, trunkW: 0.13, spreadK: 0.85, split: 3,
    bark: ["#8d877c", "#e6e1d6"], leaves: { dark: "#2c4c18", mid: "#648a30", light: "#c2d265" }, birchBark: true
  },
  bush: {
    form: "broad", single: true, depth: 4, fork: 2.8, spread: 0.95, lai: 4, leaf: "birch", leafM: 0.05, perTwig: 12,
    trunkH: 0.15, gnarl: 0.1, rise: 0.2, taper: 0.75, laterals: 2.5, rootL: 0, trunkW: 0.08,
    bark: ["#3b2a1d", "#634733"], leaves: { dark: "#1c3a18", mid: "#4a7a2e", light: "#a0c256" },
    fruit: { colors: ["#b8241c", "#d23a24", "#8e1a14"], m: 0.011, prob: 0.07, cluster: [2, 5] }
  },
  pine: {
    form: "conifer", depth: 3, fork: 2.4, spread: 0.5, lai: 1.2, leaf: "needle", leafM: 0.08,
    gnarl: 0, trunkW: 0.11,
    bark: ["#3b2618", "#7a5133"], leaves: { dark: "#123522", mid: "#1f5534", light: "#5c9a5a" }
  },
  // Hêtre : couronne en dôme très dense, écorce lisse et grise, feuilles ovales au bord ondulé.
  beech: {
    form: "broad", depth: 5, fork: 2.5, spread: 0.55, lai: 5.5, leaf: "beech", leafM: 0.08, perTwig: 14,
    trunkH: 1.2, gnarl: 0.06, rise: 0.16, taper: 0.76, laterals: 2.5, rootL: 0.35, trunkW: 0.12, split: 2,
    bark: ["#5e6264", "#a8aaa6"], leaves: { dark: "#17331a", mid: "#386a2c", light: "#8fb850" }, smoothBark: true
  },
  // Épicéa : plus sombre, étages serrés, branches qui retombent, aiguilles courtes.
  spruce: {
    form: "conifer", depth: 4, fork: 2.6, spread: 0.5, lai: 1.4, leaf: "needle", leafM: 0.025,
    gnarl: 0, trunkW: 0.1, droop: 0.22,
    bark: ["#3a2a20", "#6e5440"], leaves: { dark: "#0c2a1c", mid: "#17442d", light: "#3f7a52" }
  },
  // Myrtille : touffe basse de tiges fines, petites feuilles, baies bleues.
  bilberry: {
    form: "broad", single: true, depth: 3, fork: 2.4, spread: 1.0, lai: 2.2, leaf: "birch", leafM: 0.045, perTwig: 6,
    trunkH: 0.04, gnarl: 0.12, rise: 0.15, taper: 0.8, laterals: 2, rootL: 0, trunkW: 0.05, limbs: 9,
    bark: ["#4a6a30", "#86a456"], leaves: { dark: "#3a7a2a", mid: "#5aae44", light: "#b4e070" },
    fruit: { colors: ["#2c3a7a", "#3b4c9a", "#4a5aa8"], m: 0.013, prob: 0.18, cluster: [1, 3] }
  },
  // Fougère : frondes en arceau partant du centre, folioles alternées.
  // Fougère aigle / fougère mâle : couronne de frondes arquées, folioles très découpées,
  // quelques crosses au cœur.
  fern: {
    form: "rosette", single: true, fronds: [9, 14], frondL: [0.7, 1], rise: 0.55, droop: 0.45, crownZ: 0.02, pinnae: 22, pinnaShape: "fern", pinnaM: 0.13, pinnaW: 0.27,
    fiddle: 0.5, rachis: 0.5, trunkW: 0.02, bark: ["#3c5a24", "#6c8c3c"], leaves: { dark: "#1c5020", mid: "#3c8e30", light: "#9ad25e" }
  },
  // Souche : bois coupé, cernes, racines, un peu de mousse. Ne bouge pas au vent.
  stump: { form: "stump", trunkW: 0.32, rigid: true, bark: ["#3a2a1c", "#6a4c32"], wood: ["#b58a5c", "#d8b483"], leaves: { dark: "#2f5a22", mid: "#4f8a34", light: "#8cbf55" } },
  // Champignons : quelques chapeaux en grappe (cèpes bruns ou amanites rouges à points blancs).
  // Bois mort du marais. Chicot : souche grise, cassée, aux longues racines nues, étalées.
  snag: { form: "stump", broken: true, topR: 0.3, roots: [5, 8], rootL: [0.1, 0.32], rootW: 0.85, trunkW: 0.42, rigid: true, bark: ["#2e2a24", "#5a5448"], wood: ["#7a7466", "#a49c88"], leaves: { dark: "#2f5a22", mid: "#4f8a34", light: "#8cbf55" } },
  // Pneumatophores (« genoux » de cyprès) : bosses de bois qui sortent de l'eau.
  knees: { form: "caps", knees: true, count: [6, 12], capM: [0.16, 0.34], capColors: ["#4a3c2c", "#5e4c36", "#3c3024", "#6a5a44"], rigid: true, trunkW: 0.1, bark: ["#3a2c1e", "#6a5640"], leaves: { dark: "#3a2c1e", mid: "#5e4a34", light: "#8a7556" } },
  // Tronc couché : bois gris, moussu, souche de racines à un bout, moignons de branches.
  log: { form: "log", trunkW: 0.3, rigid: true, bark: ["#2c261e", "#665a48"], wood: ["#7a6a50", "#a08c6a"], leaves: { dark: "#2f5a22", mid: "#4f8a34", light: "#8cbf55" } },
  mushrooms: { form: "caps", count: [5, 11], rigid: true, trunkW: 0.1, bark: ["#5a4632", "#8a7050"], leaves: { dark: "#5a3a1c", mid: "#8a5a2c", light: "#c89a5c" } },

  /* Marais. Touffes (form « clump ») : tiges dressées, vues d'en haut, et feuilles en lanières. */
  // Roseau commun (Phragmites) : tiges de 2 à 3 m, feuilles grises-vertes qui partent de la tige,
  // plumeau violacé au sommet, penché.
  reed: {
    form: "clump", stems: [70, 100], height: 1.7, lean: 0.1, blades: [2, 4], bladeM: 0.3, bladeW: 0.08, basal: false, spreadR: 0.8,
    flower: { kind: "plume", m: 0.32, colors: ["#7a5a66", "#8c6a62", "#9c7e68"], prob: 0.7 }, trunkW: 0.012,
    bark: ["#6f7a4a", "#a8a46c"], leaves: { dark: "#3f5a32", mid: "#6a8a4a", light: "#b4c47c" }
  },
  // Massette (quenouille) : longues feuilles en lames qui retombent du pied, épis bruns en cigare.
  cattail: {
    form: "clump", stems: [10, 18], height: 1.4, lean: 0.14, blades: [0, 0], bladeM: 1.0, bladeW: 0.022, basal: [20, 30],
    flower: { kind: "spike", m: 0.26, colors: ["#4a2e1a", "#5a3820", "#3e2616"], prob: 0.9 }, trunkW: 0.012,
    bark: ["#5f7a3e", "#9cb06a"], leaves: { dark: "#2f5a2c", mid: "#5a8a3e", light: "#a2c46c" }
  },
  // Jonc : touffe serrée de tiges fines, vert sombre, qui s'ouvre en gerbe ; petites grappes brunes.
  rush: {
    form: "clump", stems: [0, 0], height: 0.7, lean: 0.4, blades: [0, 0], bladeM: 0.6, bladeW: 0.012, basal: [60, 90], gerbe: true,
    flower: { kind: "tuft", m: 0.035, colors: ["#6a4a26", "#7c5a30", "#5a3c1e"], prob: 0.45 }, trunkW: 0.01,
    bark: ["#3a5a2a", "#6a8a44"], leaves: { dark: "#1f4a24", mid: "#3c7032", light: "#7aa852" }
  },
  // Nénuphar : feuilles rondes fendues posées sur l'eau, quelques fleurs blanches ou roses. Immobile.
  lily: {
    form: "lily", rigid: true, pads: [12, 22], padM: [0.2, 0.42], flowers: [1, 3], trunkW: 0.01,
    bark: ["#3a5a2a", "#6a8a44"], leaves: { dark: "#24562a", mid: "#3f8236", light: "#8fc45d" },
    flowerColors: [["#f6f3ea", "#e9e2d0"], ["#f2c4d4", "#e494b0"]]
  },
  /* Jungle (forêt tropicale humide), à taille réelle. */
  // Fromager (kapokier) : géant émergent, couronne large et plate en parasol, hauts contreforts
  // en lames au pied, petites folioles vert clair.
  kapok: {
    form: "broad", depth: 5, fork: 2.4, spread: 0.85, lai: 3.5, leaf: "willow", leafM: 0.14, perTwig: 14,
    trunkH: 2.2, gnarl: 0.05, rise: 0.06, taper: 0.8, laterals: 2, rootL: 0.55, buttress: 9, trunkW: 0.09, limbs: 5, split: 2, plates: { gap: 0.36, r: 0.17 },
    bark: ["#5a5a52", "#a6a493"], leaves: { dark: "#2a5a24", mid: "#4e8a36", light: "#a2cc66" }, smoothBark: true
  },
  // Arbre de canopée (figuier, acajou...) : couronne dense en dôme, grandes feuilles vernies à
  // pointe d'égouttement ; un sur trois porte des lianes.
  ficus: {
    form: "broad", depth: 5, fork: 2.5, spread: 0.68, lai: 5.5, leaf: "glossy", leafM: 0.2, perTwig: 10,
    trunkH: 1.4, gnarl: 0.08, rise: 0.12, taper: 0.76, laterals: 2.5, rootL: 0.4, buttress: 5, trunkW: 0.1, split: 2,
    bark: ["#4a4434", "#8c846a"], leaves: { dark: "#0d2a18", mid: "#28602e", light: "#7fae4c" },
    lianas: { prob: 0.35, leafM: 0.2, pal: ["#4a7a1e", "#7aaa2e", "#c8e070"] }
  },
  // Palmier (sous-étage) : stipe haut, couronne de palmes pennées qui retombent.
  palm: {
    form: "rosette", fronds: [9, 13], frondL: [0.8, 1], rise: 0.25, droop: 0.55, crownZ: 3.2, pinnae: 34, pinnaShape: "palm", pinnaM: 0.75, pinnaW: 0.09,
    trunkW: 0.09, rachis: 0.9, bark: ["#4a3e2c", "#8a7656"], leaves: { dark: "#1e4a1e", mid: "#3c7a2c", light: "#94c25a" }
  },
  // Fougère arborescente : tronc fibreux, couronne de grandes frondes très découpées, crosses au cœur.
  treefern: {
    form: "rosette", fronds: [10, 15], frondL: [0.8, 1], rise: 0.35, droop: 0.35, crownZ: 1.9, pinnae: 30, pinnaShape: "fern", pinnaM: 0.4, pinnaW: 0.24,
    fiddle: true, trunkW: 0.12, rachis: 0.7, bark: ["#3a2a1c", "#6a4e34"], leaves: { dark: "#1a4a1c", mid: "#36802e", light: "#8ccc58" }
  },
  // Bananier : pseudo-tronc, quelques immenses feuilles en pagaie, déchirées par le vent.
  banana: {
    form: "rosette", fronds: [6, 9], frondL: [0.85, 1], rise: 0.5, droop: 0.3, crownZ: 1.1, pinnae: 0, blade: "paddle", bladeW: 0.2,
    old: 0.25, oldPal: ["#5a4a1e", "#8a7634", "#c2a85a"], cigar: true,
    trunkW: 0.12, rachis: 1.2, bark: ["#5a6a2c", "#a2b05a"], leaves: { dark: "#2e5e1c", mid: "#5a9a2e", light: "#b6dc6a" }
  },
  // Héliconia : feuilles en pagaie dressées, inflorescences en zigzag de bractées rouges à pointe jaune.
  heliconia: {
    form: "rosette", fronds: [7, 11], frondL: [0.7, 1], rise: 0.7, droop: 0.2, crownZ: 0.15, pinnae: 0, blade: "lance", bladeW: 0.15,
    bracts: { count: [2, 4], m: 0.5, colors: [["#d42a1c", "#f2c230"], ["#e0461c", "#f6d84a"], ["#c21e3a", "#f0b42a"]] },
    trunkW: 0.05, rachis: 0.7, bark: ["#3a6a2a", "#7aa04a"], leaves: { dark: "#1c4e22", mid: "#3a8030", light: "#8cc460" }
  },
  // Monstera et autres aracées du sous-bois : grandes feuilles en cœur, fendues, sur de longs pétioles.
  monstera: {
    form: "rosette", fronds: [5, 8], frondL: [0.55, 1], rise: 0.55, droop: 0.3, crownZ: 0.05, pinnae: 0, blade: "monstera", bladeW: 0.6, bladeAt: 0.22, jitter: 1.3,
    trunkW: 0.04, rachis: 0.6, bark: ["#2e5a24", "#5a8a3a"], leaves: { dark: "#082a12", mid: "#17521f", light: "#4a8a3c" }
  },
  // Hibiscus et arbustes en fleurs : buisson de feuilles vernies, grandes fleurs rouges ou orangées.
  hibiscus: {
    form: "broad", single: true, depth: 4, fork: 2.6, spread: 0.95, lai: 4.5, leaf: "glossy", leafM: 0.11, perTwig: 10,
    trunkH: 0.12, gnarl: 0.1, rise: 0.2, taper: 0.75, laterals: 2.5, rootL: 0, trunkW: 0.07,
    bark: ["#3b2a1d", "#634733"], leaves: { dark: "#123e1c", mid: "#2a6e2a", light: "#6aa84a" },
    bloom: { colors: [["#c8141e", "#f04a3a"], ["#e0501a", "#f8a04a"], ["#d82a6a", "#f68ab0"], ["#e8b41a", "#fae08a"]], m: 0.17, prob: 0.13 }
  },
  // Saule têtard : tronc court et trapu taillé en tête, gerbe de longues pousses droites, feuilles
  // étroites vert argenté.
  willow: {
    form: "broad", depth: 2, fork: 2, spread: 0.75, lai: 2.2, leaf: "willow", leafM: 0.09, perTwig: 10,
    trunkH: 1.25, gnarl: 0.02, rise: 0.15, taper: 0.9, laterals: 0, rootL: 0.3, trunkW: 0.22, limbs: 18, split: 1, pollard: true,
    bark: ["#4a4036", "#8a7a66"], leaves: { dark: "#3a563c", mid: "#6a8a60", light: "#bccfa6" }
  },

  /* Plaine, lande, montagne. */
  // Touffe d'herbe haute (dactyle, fétuque) : gerbe de lames fines, épis de graines pâles.
  grasstuft: {
    form: "clump", stems: [3, 7], height: 0.55, lean: 0.35, blades: [0, 1], bladeM: 0.4, bladeW: 0.03, basal: [90, 130], gerbe: true, spreadR: 0.35,
    flower: { kind: "plume", m: 0.07, colors: ["#a8a06a", "#9a9460", "#b8a878", "#8a8a5a"], prob: 0.6 }, trunkW: 0.008,
    bark: ["#7a9a42", "#b0bc6c"], leaves: { dark: "#5e8434", mid: "#8eae48", light: "#cedc84" }
  },
  // Fleurs des champs, en taches d'une même espèce : coquelicot, bleuet, marguerite, bouton d'or, centaurée.
  wildflowers: {
    form: "clump", stems: [10, 18], height: 0.4, lean: 0.3, blades: [1, 2], bladeM: 0.07, bladeW: 0.3, basal: [10, 16], spreadR: 0.75,
    flower: { kind: "daisy", m: 0.07, prob: 0.95, colors: ["#d8261c"],
      types: [["#d8261c", "#1a1410", 4], ["#3a62d8", "#2a3a8a", 9], ["#f4f0e6", "#f0c020", 14], ["#f2cc1a", "#e0a010", 5], ["#9a4ac0", "#5a2a7a", 10]] },
    trunkW: 0.008, bark: ["#4a7a2a", "#7aa04a"], leaves: { dark: "#2a5a1e", mid: "#4a8a2e", light: "#8ac050" }
  },
  // Bruyère : coussin bas et serré de tiges ligneuses, minuscules feuilles, grappes de fleurs roses.
  heather: {
    form: "broad", single: true, depth: 3, fork: 2.6, spread: 1.0, lai: 3, leaf: "needle", leafM: 0.02, perTwig: 10,
    trunkH: 0.03, gnarl: 0.18, rise: 0.12, taper: 0.8, laterals: 2, rootL: 0, trunkW: 0.05, limbs: 10,
    bark: ["#3a2a20", "#6a5040"], leaves: { dark: "#5a3c56", mid: "#946a8c", light: "#d098c0" },
    fruit: { colors: ["#d066a8", "#e08cc0", "#c058a0", "#eaa8d2", "#d88ac0"], m: 0.03, prob: 1, cluster: [8, 14], matte: true }
  },
  // Ajonc : buisson épineux, vert sombre et dense, couvert de fleurs jaune vif.
  gorse: {
    form: "broad", single: true, depth: 4, fork: 2.6, spread: 0.95, lai: 4, leaf: "needle", leafM: 0.03, perTwig: 12,
    trunkH: 0.1, gnarl: 0.15, rise: 0.18, taper: 0.75, laterals: 2.5, rootL: 0, trunkW: 0.07,
    bark: ["#3a2c1e", "#5e4a34"], leaves: { dark: "#1a3418", mid: "#2e5226", light: "#5a7a3a" },
    fruit: { colors: ["#f2c81a", "#f8d838", "#e8b010"], m: 0.018, prob: 0.6, cluster: [4, 8], matte: true }
  },
  // Genévrier : arbuste bas, aiguilles gris-bleu, baies bleu sombre.
  juniper: {
    form: "broad", single: true, depth: 4, fork: 2.6, spread: 1.0, lai: 6.5, leaf: "needle", leafM: 0.025, perTwig: 16,
    trunkH: 0.12, gnarl: 0.2, rise: 0.15, taper: 0.75, laterals: 3, rootL: 0, trunkW: 0.08, limbs: 8,
    bark: ["#4a3a2c", "#7a6450"], leaves: { dark: "#1e3a34", mid: "#3a5e54", light: "#7a9a8a" },
    fruit: { colors: ["#2a3450", "#3a4466", "#4a5a7a"], m: 0.012, prob: 0.12, cluster: [2, 4] }
  },
  // Rochers : un gros bloc et ses voisins, gris, fissurés, tachés de lichen. Immobiles.
  boulder: { form: "stones", count: [1, 4], stoneR: [0.35, 0.9], rigid: true, trunkW: 0.1, colors: ["#8a857c", "#7a756c", "#958f84", "#6e6a62"], bark: ["#5a5650", "#8a857c"], leaves: { dark: "#3a3a34", mid: "#6a665e", light: "#a8a296" } },
  // Bloc de grès tombé de la falaise : rouge-orangé.
  redboulder: { form: "stones", count: [1, 4], stoneR: [0.3, 0.9], rigid: true, trunkW: 0.1, colors: ["#b8643a", "#c87848", "#a85a34", "#d08a58"], bark: ["#5a3020", "#a86040"], leaves: { dark: "#4a2a1a", mid: "#8a4a2a", light: "#d08a58" } },
  // Rocher enneigé (haute montagne, taïga) : la neige tient sur le dessus.
  snowboulder: { form: "stones", count: [1, 4], stoneR: [0.35, 0.9], snow: true, rigid: true, trunkW: 0.1, colors: ["#6e6a64", "#7a756e", "#5e5a54"], bark: ["#5a5650", "#8a857c"], leaves: { dark: "#3a3a34", mid: "#6a665e", light: "#a8a296" } },

  /* Sous-bois dessiné pièce par pièce. */
  // Racines nues : une souche noueuse d'où partent de longues racines qui serpentent et se divisent.
  roots: {
    form: "roots", mains: [6, 9], rigid: true, trunkW: 0.17,
    bark: ["#3a2817", "#8a6a44"], leaves: { dark: "#2f4a1a", mid: "#5f7f2a", light: "#a3b548" }
  },
  // Lianes : des tiges souples qui s'enroulent l'une sur l'autre et passent par-dessus tout.
  liana: {
    form: "liana", strands: [3, 5], rigid: true, trunkW: 0.058, leafM: 0.36,
    bark: ["#2c3a16", "#7c8c3e"], leaves: { dark: "#1f3f1a", mid: "#4a7a2c", light: "#9cba4e" }
  },
  // Tapis du sous-bois : une vingtaine de petites plantes à larges feuilles serrées, des fleurs dedans.
  undergrowth: {
    form: "cover", plants: [15, 21], rigid: true, trunkW: 0.012,
    bark: ["#2f4a1c", "#5f7f34"], leaves: { dark: "#132a16", mid: "#33602a", light: "#7da044" },
    pals: [["#132a16", "#33602a", "#7da044"], ["#1a3420", "#35603a", "#74a062"], ["#26380f", "#5c7a26", "#a8b848"], ["#142c18", "#2a5230", "#5c8a4e"], ["#3a2c14", "#7a5426", "#b88440"]],
    flowers: ["#d8486a", "#e8893a", "#5a8ad0", "#e6c84a", "#b05ac0"]
  },
  // Feuilles tombées, brindilles et petites fleurs, posées une à une.
  leaffall: {
    form: "fall", count: [26, 40], rigid: true, trunkW: 0.03,
    bark: ["#3c2a18", "#7a5a38"], leaves: { dark: "#5a3216", mid: "#a86428", light: "#e0a24a" },
    pals: [["#5a2416", "#a8432a", "#dd7a44"], ["#5a3a12", "#b0752a", "#e6b454"], ["#4a3216", "#8a6432", "#c09a58"], ["#3c4418", "#7a842e", "#b8b850"]],
    flowers: ["#e05a78", "#5a94d8", "#f0d25a", "#f2ece0"]
  },
  // Rocher moussu, à demi enterré dans la mousse.
  mossrock: { form: "stones", count: [2, 5], stoneR: [0.25, 0.78], mossy: true, rigid: true, trunkW: 0.1, colors: ["#8d9088", "#7c8078", "#9a9a90", "#6d726a"], bark: ["#5a5650", "#8a857c"], leaves: { dark: "#2f4a1a", mid: "#5f7f2a", light: "#a3b548" } },

  /* Désert, savane, taïga. */
  // Acacia de savane : tronc fourchu, couronne large et plate en parasol, minuscules folioles.
  acacia: {
    form: "broad", depth: 4, fork: 2.3, spread: 1.0, lai: 3.4, leaf: "willow", leafM: 0.045, perTwig: 14,
    trunkH: 1.3, gnarl: 0.12, rise: 0.04, taper: 0.78, laterals: 1.5, rootL: 0.15, trunkW: 0.08, limbs: 4, split: 3, plates: { gap: 0.7, r: 0.36 },
    bark: ["#3a2c22", "#6a5444"], leaves: { dark: "#3a4a1c", mid: "#6a7a2c", light: "#a8b458" }
  },
  // Herbe sèche (savane, steppe, désert) : touffe dressée couleur paille.
  drygrass: {
    form: "clump", stems: [4, 9], height: 0.7, lean: 0.3, blades: [0, 1], bladeM: 0.45, bladeW: 0.025, basal: [70, 110], gerbe: true, spreadR: 0.35,
    flower: { kind: "plume", m: 0.08, colors: ["#d8c08a", "#c8ae78", "#e6d4a0"], prob: 0.7 }, trunkW: 0.008,
    bark: ["#c0a868", "#e0cc90"], leaves: { dark: "#b09458", mid: "#d4b874", light: "#f2e0a4" }
  },
  // Buisson du désert et des steppes : bas, tordu, clairsemé, petites feuilles gris-vert.
  dryshrub: {
    form: "broad", single: true, depth: 4, fork: 2.4, spread: 1.0, lai: 1.1, leaf: "birch", leafM: 0.025, perTwig: 6,
    trunkH: 0.06, gnarl: 0.3, rise: 0.12, taper: 0.75, laterals: 2, rootL: 0, trunkW: 0.07, limbs: 7,
    bark: ["#5a4836", "#8a7660"], leaves: { dark: "#8e9276", mid: "#b8bc9c", light: "#e4e6cc" }
  },
  // Arbustes nains de la toundra (bouleau nain, myrtille) : coussin bas, feuilles rousses et olive.
  dwarfshrub: {
    form: "broad", single: true, depth: 3, fork: 2.6, spread: 1.0, lai: 3, leaf: "birch", leafM: 0.03, perTwig: 8,
    trunkH: 0.03, gnarl: 0.2, rise: 0.12, taper: 0.8, laterals: 2, rootL: 0, trunkW: 0.05, limbs: 9,
    bark: ["#4a3020", "#7a5640"], leaves: { dark: "#5a3a1e", mid: "#8a6a32", light: "#c8a050" }
  },
  // Épicéa sous la neige (taïga) : étages serrés, la neige sur le dessus des branches.
  snowspruce: {
    form: "conifer", depth: 4, fork: 2.6, spread: 0.5, lai: 1.4, leaf: "needle", leafM: 0.025,
    gnarl: 0, trunkW: 0.1, droop: 0.22,
    bark: ["#3a2a20", "#6e5440"], leaves: { dark: "#0e2c20", mid: "#3a5a4c", light: "#eef4f6" }
  },
  /* Cultures. */
  // Vigne taillée sur fil : souche tordue, sarments courts, larges feuilles lobées, grappes noires.
  vine: {
    form: "broad", single: true, depth: 3, fork: 2.4, spread: 1.0, lai: 3.2, leaf: "oak", leafM: 0.13, perTwig: 8,
    trunkH: 0.25, gnarl: 0.35, rise: 0.1, taper: 0.7, laterals: 2, rootL: 0, trunkW: 0.09, limbs: 5,
    bark: ["#3a2a1c", "#6a5038"], leaves: { dark: "#2a4a1c", mid: "#4e7a2c", light: "#94b85a" },
    fruit: { colors: ["#2a1a3a", "#3a2450", "#4a2e5e"], m: 0.022, prob: 0.3, cluster: [8, 14] }
  },
  // Lavande : boule gris-vert de tiges fines, hérissée d'épis violets.
  lavender: {
    form: "clump", stems: [30, 45], height: 0.45, lean: 0.22, blades: [0, 0], bladeM: 0.3, bladeW: 0.035, basal: [110, 150], gerbe: true, spreadR: 0.3,
    flower: { kind: "spike", m: 0.07, colors: ["#7a5aa8", "#8a68b8", "#6a4a98", "#9a7ac4"], prob: 0.95 }, trunkW: 0.005,
    bark: ["#9aa88a", "#c0caa8"], leaves: { dark: "#6a7a5e", mid: "#9aaa88", light: "#cad4b8" }
  },
  // Pommier de verger : tronc court, couronne ronde et basse, pommes rouges.
  appletree: {
    form: "broad", depth: 5, fork: 2.5, spread: 0.7, lai: 4, leaf: "beech", leafM: 0.08, perTwig: 12,
    trunkH: 0.7, gnarl: 0.2, rise: 0.12, taper: 0.72, laterals: 2.5, rootL: 0.2, trunkW: 0.1, split: 3,
    bark: ["#3a2c22", "#6a5444"], leaves: { dark: "#244a1e", mid: "#3e7030", light: "#8ab85a" },
    fruit: { colors: ["#c8281c", "#d84030", "#b02018", "#e0a030"], m: 0.07, prob: 0.14, cluster: [1, 2] }
  },
  // Coquelicots en bordure de champ.
  poppies: {
    form: "clump", stems: [6, 12], height: 0.4, lean: 0.35, blades: [1, 2], bladeM: 0.06, bladeW: 0.3, basal: [6, 10], spreadR: 0.75,
    flower: { kind: "daisy", m: 0.07, prob: 0.95, colors: ["#d8261c"], types: [["#d8261c", "#1a1410", 4], ["#e03420", "#1a1410", 4]] },
    trunkW: 0.008, bark: ["#4a7a2a", "#7aa04a"], leaves: { dark: "#2a5a1e", mid: "#4a8a2e", light: "#8ac050" }
  },
  // Éboulis : des pierres de toutes tailles, en traînée.
  scree: { form: "stones", count: [9, 20], stoneR: [0.07, 0.24], rigid: true, trunkW: 0.1, colors: ["#8a857c", "#9a948a", "#7a756c", "#a8a296", "#6e6a62"], bark: ["#5a5650", "#8a857c"], leaves: { dark: "#3a3a34", mid: "#6a665e", light: "#a8a296" } }
};

export const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const rotateAround = (dir, u, v, az, t) => {
  const side = [u[0] * Math.cos(az) + v[0] * Math.sin(az), u[1] * Math.cos(az) + v[1] * Math.sin(az), u[2] * Math.cos(az) + v[2] * Math.sin(az)];
  return [dir[0] * Math.cos(t) + side[0] * Math.sin(t), dir[1] * Math.cos(t) + side[1] * Math.sin(t), dir[2] * Math.cos(t) + side[2] * Math.sin(t)];
};
const basis = (dir) => {
  const any = Math.abs(dir[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const u = norm(cross(dir, any));
  return [u, cross(dir, u)];
};

/* -------------------------------------------- */
/*  Squelette                                   */
/* -------------------------------------------- */

/** Feuillu : tronc, contreforts, charpentières, fourches et branches latérales. */
function growBroadleaf(rand, sp) {
  const segs = [], tips = [];
  // Morceaux rigides pour le vent : chaque branche du niveau `split` (et tout ce qu'elle porte)
  // pivote autour de son point d'attache ; le tronc et les grosses branches restent le morceau 0.
  const pieces = [{ id: 0, at: null }];
  const split = sp.split ?? Math.max(1, sp.depth - 2);
  let cur = 0;
  // Une branche n'est pas un bâton : plusieurs morceaux qui serpentent un peu, s'affinent
  // régulièrement et ploient sous leur poids quand elles sont longues et couchées.
  function branch(p, dir, len, w0, w1, d) {
    const N = d <= 2 ? 5 : d <= 3 ? 3 : 2;
    const [u, v] = basis(dir);
    let ou = 0, ov = 0, prev = p, last = dir;
    const pts = [p];
    const flat = 1 - Math.abs(dir[2]);
    for (let k = 1; k <= N; k++) {
      const t = k / N;
      ou += (rand() - 0.5) * sp.gnarl * len * 2 / N; ov += (rand() - 0.5) * sp.gnarl * len * 2 / N;
      const sag = -len * 0.06 * flat * t * t;
      const q = [p[0] + dir[0] * len * t + u[0] * ou + v[0] * ov, p[1] + dir[1] * len * t + u[1] * ou + v[1] * ov, p[2] + dir[2] * len * t + u[2] * ou + v[2] * ov + sag];
      segs.push({ a: prev, b: q, w: w0 + (w1 - w0) * (k - 1) / N, w2: w0 + (w1 - w0) * t, d, piece: cur });
      last = norm([q[0] - prev[0], q[1] - prev[1], q[2] - prev[2]]);
      prev = q; pts.push(q);
    }
    return { pts, end: prev, dir: norm([dir[0] + last[0], dir[1] + last[1], dir[2] + last[2]]) };
  }
  const spreadK = sp.spreadK ?? 1;
  const lean = [(rand() - 0.5) * 0.15, (rand() - 0.5) * 0.15, 1];
  // Tronc (un peu évasé à la base) et contreforts des racines qui s'enfoncent dans le sol.
  const trunk = branch([0, 0, 0], norm(lean), sp.trunkH, 1, 0.82, 0);
  const top = trunk.end;
  if (sp.rootL > 0) {
    // Contreforts (arbres tropicaux) : plus nombreux, plus épais, partant plus haut sur le tronc.
    const bt = sp.buttress ?? 0;
    const nr = bt ? bt + Math.floor(rand() * 3) : 4 + Math.floor(rand() * 3), ar = rand() * Math.PI * 2;
    for (let i = 0; i < nr; i++) {
      const a = ar + (i / nr) * Math.PI * 2 + (rand() - 0.5) * 0.7;
      const n0 = segs.length;
      if (bt) branch([Math.cos(a) * 0.04, Math.sin(a) * 0.04, 0.28], norm([Math.cos(a), Math.sin(a), -0.55]), sp.rootL * (0.7 + rand() * 0.6), 0.75, 0.22, 1);
      else branch([Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0.1], norm([Math.cos(a), Math.sin(a), -0.28]), sp.rootL * (0.7 + rand() * 0.6), 0.45, 0.28, 1);
      for (let k = n0; k < segs.length; k++) segs[k].root = true;
    }
  }
  function grow(p, dir, len, w, d, piece = 0) {
    if (!piece && d >= split) { piece = pieces.length; pieces.push({ id: piece, at: p }); }
    cur = piece;
    const wEnd = w * sp.taper;
    const br = branch(p, dir, len, w, wEnd, d);
    const end = br.end; dir = br.dir;
    if (d >= sp.depth) { tips.push({ p: end, dir, d, len, piece }); return; }
    const n = Math.max(2, Math.floor(sp.fork + rand()));
    const [u, v] = basis(dir);
    const az0 = rand() * Math.PI * 2;
    // Règle des tuyaux : la section de la branche mère se partage entre ses filles.
    const wc = wEnd * Math.pow(1 / n, 1 / 2.4);
    for (let i = 0; i < n; i++) {
      const az = az0 + (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.9;
      const t = sp.spread * (0.8 + rand() * 0.45) * spreadK;
      let nd = rotateAround(dir, u, v, az, t);
      // Vers la lumière, et en s'ouvrant vers l'extérieur.
      const out = norm([end[0], end[1], 0.0001]);
      nd = norm([nd[0] + out[0] * 0.25, nd[1] + out[1] * 0.25, nd[2] + sp.rise]);
      grow(end, nd, len * (0.68 + rand() * 0.2), wc * (0.88 + rand() * 0.24), d + 1, piece);
    }
    // Branches latérales : un arbre ne se divise pas qu'au bout de ses branches, il en pousse
    // tout le long (plus courtes, plus fines).
    if (d + 2 <= sp.depth) {
      const nl = 1 + Math.floor(rand() * sp.laterals);
      for (let i = 0; i < nl; i++) {
        const sAt = 0.3 + 0.55 * ((i + rand() * 0.6) / nl);
        const k = sAt * (br.pts.length - 1), k0 = Math.floor(k), f = k - k0, A = br.pts[k0], B = br.pts[Math.min(k0 + 1, br.pts.length - 1)];
        const q = [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f];
        let nd = rotateAround(dir, u, v, rand() * Math.PI * 2, sp.spread * (1.0 + rand() * 0.5));
        const out = norm([q[0], q[1], 0.0001]);
        nd = norm([nd[0] + out[0] * 0.3, nd[1] + out[1] * 0.3, nd[2] + sp.rise * 0.8]);
        grow(q, nd, len * (0.45 + rand() * 0.2), (w + (wEnd - w) * sAt) * 0.45 * (0.85 + rand() * 0.3), d + 2, piece);
      }
    }
  }
  // Charpentières : 3 à 5 grosses branches tout autour du tronc, plus une flèche au centre.
  const n0 = (sp.limbs ?? 3) + Math.floor(rand() * 3), az0 = rand() * Math.PI * 2;
  const w0 = 0.82 * Math.pow(1 / (n0 + 0.5), 1 / 2.4);
  const limb = sp.trunkH > 1.2 ? 0.75 : 0.85;
  for (let i = 0; i < n0; i++) {
    const az = az0 + (i / n0) * Math.PI * 2 + (rand() - 0.5) * 0.6;
    const t = Math.min(1.3, sp.spread * (1.1 + rand() * 0.4));
    const nd = norm([Math.cos(az) * Math.sin(t) + lean[0], Math.sin(az) * Math.sin(t) + lean[1], Math.cos(t)]);
    grow(top, nd, limb * (0.85 + rand() * 0.3), w0 * (0.9 + rand() * 0.25), 1);
  }
  grow(top, norm([lean[0], lean[1], 1]), limb * 0.75, w0 * 0.75, 2);
  return { segs, tips, pieces };
}

/** Conifère : tronc jusqu'à la flèche, étages de branches, rameaux alternés sur trois niveaux. */
function growConifer(rand, sp) {
  const segs = [], tips = [];
  // Morceaux : chaque branche d'étage (avec ses rameaux) ; le tronc est le morceau 0.
  const pieces = [{ id: 0, at: null }];
  const H = 4.2;
  for (let k = 0; k < 6; k++) segs.push({ a: [0, 0, H * k / 6], b: [0, 0, H * (k + 1) / 6], w: 1 - k / 6 * 0.85, w2: 1 - (k + 1) / 6 * 0.85, d: 0 });
  function shoot(p, dir, L, w, level, piece = 0) {
    const end = [p[0] + dir[0] * L, p[1] + dir[1] * L, p[2] + dir[2] * L];
    segs.push({ a: p, b: end, w, w2: w * 0.45, d: level, piece });
    tips.push({ p: end, dir, d: level + 1, len: L, base: p, piece });
    if (level >= 3) return;
    const step = level === 1 ? 0.065 : 0.05;
    const m = Math.floor(L / step);
    const [u] = basis(dir);
    for (let j = 1; j <= m; j++) {
      const s = j / (m + 1);
      const q = [p[0] + (end[0] - p[0]) * s, p[1] + (end[1] - p[1]) * s, p[2] + (end[2] - p[2]) * s];
      const sg = j % 2 ? 1 : -1, ang = 0.75 + rand() * 0.35;
      const nd = norm([dir[0] * Math.cos(ang) + u[0] * sg * Math.sin(ang), dir[1] * Math.cos(ang) + u[1] * sg * Math.sin(ang), dir[2] * Math.cos(ang) + u[2] * sg * Math.sin(ang) - 0.12 - (sp.droop ?? 0) * 1.5]);
      shoot(q, nd, (L * (1 - s) * (level === 1 ? 0.5 : 0.4) + 0.04) * (0.8 + rand() * 0.4), w * 0.35, level + 1, piece);
    }
  }
  const whorls = 8 + sp.depth * 4, z0 = 0.6;
  for (let k = 0; k < whorls; k++) {
    const f = k / (whorls - 1), z = z0 + (H - z0) * f * 0.97;
    const Lmax = Math.pow(1 - f, 0.85) + 0.08;
    // Un verticille complet tous les deux étages, une ou deux branches isolées entre les deux.
    const n = k % 2 ? 1 + Math.floor(rand() * 2) : Math.max(5, Math.round(sp.fork * 2.5 + rand() * 2));
    const az0 = rand() * Math.PI * 2;
    // Un morceau par étage : ses branches glissent ensemble sous le vent.
    const at = [0, 0, z], piece = pieces.length;
    pieces.push({ id: piece, at });
    for (let i = 0; i < n; i++) {
      const az = az0 + (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.6;
      const dir = norm([Math.cos(az), Math.sin(az), -0.05 - sp.spread * 0.2 - (sp.droop ?? 0) + f * 0.25]);
      shoot(at, dir, Lmax * (0.72 + rand() * 0.38) * (k % 2 ? 0.8 : 1), 0.3 * (1 - f * 0.75), 1, piece);
    }
  }
  tips.push({ p: [0, 0, H], dir: [0, 0, 1], d: 3, len: 0.15, base: [0, 0, H - 0.15], piece: 0 });
  return { segs, tips, pine: true, pieces };
}

/** Fougère : frondes en arceau, rachis (fin, dessiné) et folioles alternées de chaque côté. */
function growFern(rand, sp) {
  const segs = [], tips = [], leaves = [];
  const pieces = [{ id: 0, at: null }];
  const [f0, f1] = sp.fronds, n = f0 + Math.floor(rand() * (f1 - f0 + 1)), az0 = rand() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const az = az0 + (i / n) * Math.PI * 2 + (rand() - 0.5) * (sp.jitter ?? 0.5);
    const Lf = 0.7 + rand() * 0.3, rise = 0.35 + rand() * 0.2, bend = (rand() - 0.5) * 0.25, tp = rand();
    const pt = (t) => {
      const a = az + bend * t * t, d = Lf * t;
      return [Math.cos(a) * d, Math.sin(a) * d, Lf * rise * Math.sin(Math.PI * Math.min(1, t * 0.85))];
    };
    const N = 8;
    let prev = pt(0);
    const piece = pieces.length;
    pieces.push({ id: piece, at: prev });
    for (let k = 1; k <= N; k++) {
      const q = pt(k / N);
      segs.push({ a: prev, b: q, w: 1 - 0.8 * (k - 1) / N, w2: 1 - 0.8 * k / N, d: 99, twig: true, piece });
      prev = q;
    }
    tips.push({ p: prev, dir: [Math.cos(az), Math.sin(az), 0], d: 1, len: Lf });
    // Folioles : plus longues au milieu de la fronde, alternées, inclinées vers la pointe.
    const m = 22;
    for (let k = 1; k < m; k++) {
      const t = k / m, p = pt(t), q = pt(Math.min(1, t + 0.02));
      const along = Math.atan2(q[1] - p[1], q[0] - p[0]);
      const side = k % 2 ? 1 : -1;
      const len = (sp.pinnaM / CASE_M) * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.05)), 0.6) * (0.9 + rand() * 0.2);
      leaves.push({ p: [p[0], p[1], p[2] + 0.003], ang: along + side * (1.15 - 0.45 * t), L: len, W: 0.22, f: 0.7 + rand() * 0.3, shape: "fern", off: 0, shade: rand(), seed: rand(), tp, piece });
    }
  }
  return { segs, tips, leaves, pieces };
}

/**
 * Rosette (palmier, fougère arborescente, bananier, héliconia, aracées) : des frondes qui partent
 * en arceau du sommet d'un tronc (crownZ, en rayons de couronne), montent puis retombent (rise,
 * droop). Chaque fronde porte des folioles alternées (pinnae) ou une seule grande feuille (blade).
 * Chaque fronde est un morceau qui ondule au vent.
 */
function growRosette(rand, sp) {
  const segs = [], tips = [], leaves = [];
  const pieces = [{ id: 0, at: null }];
  const Z = sp.crownZ ?? 0;
  if (Z > 0.2) {
    // Tronc (stipe, pseudo-tronc) : on ne le voit guère d'en haut, mais il porte l'ombre.
    const lean = [(rand() - 0.5) * 0.25, (rand() - 0.5) * 0.25];
    segs.push({ a: [0, 0, 0], b: [lean[0] * Z * 0.5, lean[1] * Z * 0.5, Z * 0.5], w: 1.1, w2: 1, d: 0 });
    segs.push({ a: segs[0].b, b: [lean[0] * Z, lean[1] * Z, Z], w: 1, w2: 0.9, d: 0 });
  }
  const top = Z > 0.2 ? segs[1].b : [0, 0, Z];
  const [f0, f1] = sp.fronds, n = f0 + Math.floor(rand() * (f1 - f0 + 1)), az0 = rand() * Math.PI * 2;
  const [l0, l1] = sp.frondL ?? [0.7, 1];
  for (let i = 0; i < n; i++) {
    const az = az0 + (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.5;
    const Lf = l0 + rand() * (l1 - l0), rise = (sp.rise ?? 0.4) * (0.8 + rand() * 0.4), droop = (sp.droop ?? 0.3) * (0.7 + rand() * 0.6);
    const bend = (rand() - 0.5) * 0.3, tp = rand();
    const pt = (t) => {
      const a = az + bend * t * t, d = Lf * t;
      return [top[0] + Math.cos(a) * d, top[1] + Math.sin(a) * d, Math.max(0.01, top[2] + Lf * (rise * Math.sin(Math.PI * Math.min(1, t * 0.9)) * (1 - t * 0.4) - droop * t * t))];
    };
    const N = 8, piece = pieces.length, tEnd = sp.pinnae ? 1 : (sp.bladeAt ?? 0.1) + 0.02;
    let prev = pt(0);
    pieces.push({ id: piece, at: prev });
    for (let k = 1; k <= N; k++) {
      const q = pt((k / N) * tEnd);
      segs.push({ a: prev, b: q, w: (sp.rachis ?? 1) * (1 - 0.8 * (k - 1) / N), w2: (sp.rachis ?? 1) * (1 - 0.8 * k / N), d: 99, twig: true, piece });
      prev = q;
    }
    tips.push({ p: pt(1), dir: [Math.cos(az), Math.sin(az), 0], d: 1, len: Lf });
    if (sp.pinnae) {
      // Folioles alternées, plus longues au milieu de la fronde, couchées vers la pointe.
      const m = sp.pinnae;
      for (let k = 1; k < m; k++) {
        const t = 0.06 + 0.94 * (k / m), p = pt(t), q = pt(Math.min(1, t + 0.02));
        const along = Math.atan2(q[1] - p[1], q[0] - p[0]), side = k % 2 ? 1 : -1;
        const len = (sp.pinnaM / CASE_M) * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.02)), 0.5) * (0.85 + rand() * 0.3);
        leaves.push({ p: [p[0], p[1], p[2] + 0.003], ang: along + side * (1.25 - 0.55 * t) + (rand() - 0.5) * 0.15, L: len, W: sp.pinnaW, f: 0.8 + rand() * 0.2, shape: sp.pinnaShape, off: 0, shade: rand(), seed: rand(), tp, piece });
      }
    } else {
      // Une seule grande feuille au bout du pétiole (taille relative : elle suit la couronne).
      const t0 = sp.bladeAt ?? 0.1, p = pt(t0), q = pt(Math.min(1, t0 + 0.05));
      // Vieilles feuilles (bananier) : jaunies, brunies, retombantes.
      const old = sp.old && rand() < sp.old;
      leaves.push({ p: [p[0], p[1], p[2] + 0.004 - (old ? Lf * 0.2 : 0)], ang: Math.atan2(q[1] - p[1], q[0] - p[0]) + (rand() - 0.5) * (sp.jitter ? 0.5 : 0.12), L: Lf * (1 - t0) * (old ? 0.9 : 1.02), rel: true, W: sp.bladeW * (old ? 0.7 : 0.85 + rand() * 0.3), f: 0.85 + rand() * 0.15, shape: sp.blade, off: 0.02, shade: rand(), seed: rand(), tp, piece, ...(old ? { pal: sp.oldPal } : {}) });
    }
  }
  // Cœur (crosses, inflorescences) : son propre morceau, dessiné par-dessus les frondes.
  const heart = pieces.length;
  if (sp.fiddle || sp.bracts || sp.cigar) pieces.push({ id: heart, at: top });
  // Crosses (fougère) : jeunes frondes enroulées au cœur.
  if (sp.fiddle && rand() < (sp.fiddle === true ? 1 : sp.fiddle)) {
    for (let k = 0; k < 2 + Math.floor(rand() * 3); k++) {
      const a = rand() * Math.PI * 2, d = 0.05 + rand() * 0.06;
      leaves.push({ fiddle: true, p: [top[0] + Math.cos(a) * d, top[1] + Math.sin(a) * d, top[2] + 0.12], L: 0.06 + rand() * 0.04, rel: true, ang: a, shade: rand(), seed: rand(), tp: 0, piece: heart });
    }
  }
  // Jeune feuille encore roulée en cigare, dressée au cœur (bananier).
  if (sp.cigar) {
    if (!pieces.some((q) => q.id === heart)) pieces.push({ id: heart, at: top });
    leaves.push({ cigar: true, p: [top[0], top[1], top[2] + 0.6], L: 0.09, rel: true, ang: rand() * Math.PI * 2, shade: rand(), seed: rand(), tp: 0, piece: heart });
  }
  // Inflorescences (héliconia) : au cœur, dressées, penchées vers l'extérieur.
  if (sp.bracts) {
    const [c0, c1] = sp.bracts.count, nb = c0 + Math.floor(rand() * (c1 - c0 + 1));
    for (let k = 0; k < nb; k++) {
      const a = rand() * Math.PI * 2, d = 0.2 + rand() * 0.25, c = sp.bracts.colors[Math.floor(rand() * sp.bracts.colors.length)];
      leaves.push({ bract: true, p: [top[0] + Math.cos(a) * d, top[1] + Math.sin(a) * d, top[2] + 0.75], L: (sp.bracts.m / CASE_M) * (0.8 + rand() * 0.4), ang: a, color: c[0], color2: c[1], shade: rand(), seed: rand(), tp: 0, piece: heart });
    }
  }
  return { segs, tips, leaves, pieces };
}

/**
 * Touffe de marais (roseau, massette, jonc). Tiges dressées depuis une petite base, chacune
 * penchée vers l'extérieur ; feuilles en lanières (le long des tiges, ou au pied) ; fleurs au
 * sommet (plumeau, épi, grappe). Pour le vent : six secteurs qui ondulent chacun à son rythme.
 */
function growClump(rand, sp) {
  const segs = [], tips = [], leaves = [];
  const SECTORS = 6;
  const pieces = [{ id: 0, at: null }];
  for (let i = 1; i <= SECTORS; i++) pieces.push({ id: i, at: [0, 0, 0] });
  const sector = (az) => 1 + (Math.floor(((az / (Math.PI * 2)) % 1 + 1) % 1 * SECTORS) % SECTORS);
  const H = sp.height, Lb = sp.bladeM / CASE_M;
  const blade = (p, ang, L, W, piece, extra = {}) =>
    leaves.push({ p, ang, L, W, f: 0.8 + rand() * 0.4, shape: "blade", off: 0, shade: rand(), seed: rand(), tp: rand(), piece, ...extra });
  // Tiges.
  const [s0, s1] = sp.stems, n = s0 + Math.floor(rand() * (s1 - s0 + 1));
  const lean0 = rand() * Math.PI * 2;
  // Fleurs des champs : une seule espèce par touffe.
  const type = sp.flower?.types ? sp.flower.types[Math.floor(rand() * sp.flower.types.length)] : null;
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2, d = rand() * (sp.spreadR ?? 0.55);
    const base = [Math.cos(a) * d, Math.sin(a) * d, 0];
    // Penchée vers l'extérieur, et un peu dans le sens commun (le vent dominant).
    const out = d > 0.05 ? a : rand() * Math.PI * 2;
    // Les tiges du bord s'ouvrent vers l'extérieur, celles du cœur restent droites : touffe pleine.
    const tilt = sp.lean * (0.6 + rand() * 0.8) * (0.25 + d / (sp.spreadR ?? 0.55));
    const h = H * (0.75 + rand() * 0.35);
    const dx = Math.cos(out) * tilt + Math.cos(lean0) * 0.08, dy = Math.sin(out) * tilt + Math.sin(lean0) * 0.08;
    const top = [base[0] + dx * h, base[1] + dy * h, h];
    const piece = sector(Math.atan2(top[1], top[0]));
    segs.push({ a: base, b: top, w: 1, w2: 0.6, d: 99, twig: true, piece });
    tips.push({ p: top, dir: norm([dx, dy, 1]), d: 1, len: h });
    // Feuilles le long de la tige, alternées, qui s'écartent à l'horizontale.
    const [b0, b1] = sp.blades, nb = b0 + Math.floor(rand() * (b1 - b0 + 1));
    for (let k = 0; k < nb; k++) {
      const t = 0.3 + 0.6 * (k + rand() * 0.5) / Math.max(1, nb);
      const q = [base[0] + dx * h * t, base[1] + dy * h * t, h * t];
      blade(q, out + (k % 2 ? 1 : -1) * (0.6 + rand() * 1.4), Lb * (0.7 + rand() * 0.5), sp.bladeW, piece);
    }
    // Fleur au sommet.
    const fl = sp.flower;
    if (fl && rand() < (fl.prob ?? 0.85)) {
      const color = type ? type[0] : fl.colors[Math.floor(rand() * fl.colors.length)], m = (fl.m / CASE_M) * (0.8 + rand() * 0.4);
      const droop = Math.atan2(dy, dx) + (rand() - 0.5) * 0.6;
      leaves.push({ [fl.kind]: true, p: [top[0], top[1], top[2] + 0.01], ang: droop, L: m, color, color2: type?.[1], petals: type?.[2], shade: rand(), seed: rand(), tp: rand(), piece });
    }
  }
  // Feuilles du pied : longues lames qui montent puis retombent tout autour (massette, jonc).
  if (sp.basal) {
    const [c0, c1] = sp.basal, nb = c0 + Math.floor(rand() * (c1 - c0 + 1));
    for (let i = 0; i < nb; i++) {
      const az = rand() * Math.PI * 2, d = Math.sqrt(rand()) * 0.35;
      const p = [Math.cos(az) * d, Math.sin(az) * d, 0];
      const out = d > 0.05 ? az + (rand() - 0.5) * 0.8 : rand() * Math.PI * 2;
      // Vue d'en haut, une lame dressée paraît plus courte : sa longueur projetée.
      const rise = sp.gerbe ? 0.55 + rand() * 0.35 : 0.25 + rand() * 0.55;
      const L = Lb * (0.65 + rand() * 0.55) * Math.cos(rise);
      const z = H * (sp.gerbe ? 0.5 + rand() * 0.4 : 0.15 + rand() * 0.55);
      const piece = sector(out);
      blade([p[0], p[1], z], out, L, sp.bladeW / Math.max(0.3, Math.cos(rise)), piece);
      tips.push({ p: [p[0] + Math.cos(out) * L, p[1] + Math.sin(out) * L, z], dir: [Math.cos(out), Math.sin(out), 0], d: 1, len: L });
      // Jonc : petite grappe brune sur le côté de certaines tiges.
      const fl = sp.flower;
      if (sp.gerbe && fl && rand() < (fl.prob ?? 0.2)) {
        const t = 0.6 + rand() * 0.25;
        const color = fl.colors[Math.floor(rand() * fl.colors.length)];
        leaves.push({ tuft: true, p: [p[0] + Math.cos(out) * L * t, p[1] + Math.sin(out) * L * t, z + 0.01], ang: out, L: (fl.m / CASE_M) * (0.8 + rand() * 0.5), color, shade: rand(), seed: rand(), tp: rand(), piece });
      }
    }
  }
  return { segs, tips, leaves, pieces };
}

/** Nénuphars : feuilles rondes fendues, à plat sur l'eau, et quelques fleurs. */
function growLily(rand, sp) {
  const tips = [], leaves = [];
  const [p0, p1] = sp.pads, n = p0 + Math.floor(rand() * (p1 - p0 + 1));
  const placed = [];
  for (let i = 0; i < n * 4 && placed.length < n; i++) {
    const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * 0.85;
    const L = ((sp.padM[0] + rand() * (sp.padM[1] - sp.padM[0])) / CASE_M);
    const p = [Math.cos(a) * d, Math.sin(a) * d, 0.004 + rand() * 0.004];
    placed.push({ p, L });
    leaves.push({ pad: true, p, L, ang: rand() * Math.PI * 2, shade: rand(), seed: rand(), tp: 0 });
    tips.push({ p: [p[0], p[1], 0], dir: [1, 0, 0], d: 1, len: 0 });
  }
  const [f0, f1] = sp.flowers, nf = f0 + Math.floor(rand() * (f1 - f0 + 1));
  for (let i = 0; i < nf && placed.length; i++) {
    const host = placed[Math.floor(rand() * placed.length)];
    const c = sp.flowerColors[rand() < 0.75 ? 0 : 1];
    leaves.push({ flower: true, p: [host.p[0] + (rand() - 0.5) * host.L * 0.3, host.p[1] + (rand() - 0.5) * host.L * 0.3, 0.02], L: (0.13 + rand() * 0.06) / CASE_M, ang: rand() * Math.PI * 2, color: c[0], color2: c[1], shade: rand(), seed: rand(), tp: 0 });
  }
  return { segs: [], tips, leaves };
}

/** Souche : racines qui plongent tout autour, plateau de bois coupé au centre. */
function growStump(rand, sp) {
  const segs = [], tips = [];
  const [r0, r1] = sp.roots ?? [4, 6], [l0, l1] = sp.rootL ?? [0.3, 0.6];
  const nr = r0 + Math.floor(rand() * (r1 - r0 + 1)), ar = rand() * Math.PI * 2;
  for (let i = 0; i < nr; i++) {
    const a = ar + (i / nr) * Math.PI * 2 + (rand() - 0.5) * 0.6, L = l0 + rand() * (l1 - l0);
    const rw = sp.rootW ?? 1.1;
    let prev = [Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.25], wa = rw;
    for (let k = 1; k <= 4; k++) {
      const t = k / 4, ab = a + (rand() - 0.5) * 0.3;
      const q = [Math.cos(ab) * (0.2 + L * t), Math.sin(ab) * (0.2 + L * t), 0.25 * (1 - t)];
      const wb = rw * (1 - 0.8 * Math.sqrt(t));
      segs.push({ a: prev, b: q, w: wa, w2: wb, d: 1, root: true });
      prev = q; wa = wb;
    }
    tips.push({ p: prev, dir: [Math.cos(a), Math.sin(a), 0], d: 1, len: L });
  }
  return { segs, tips, stumpR: (sp.topR ?? 0.36) + rand() * 0.06 };
}

/**
 * Tronc couché : un fût un peu courbe qui s'affine, à plat ; à son pied, la galette de racines
 * arrachées ; quelques moignons de branches cassées.
 */
function growLog(rand) {
  const segs = [], tips = [], z = 0.12, bend = (rand() - 0.5) * 0.25, n = 6;
  const at = (t) => [-1 + 2 * t, Math.sin(t * Math.PI) * bend, z];
  let prev = at(0);
  for (let k = 1; k <= n; k++) {
    const q = at(k / n);
    segs.push({ a: prev, b: q, w: 1 - 0.3 * ((k - 1) / n), w2: 1 - 0.3 * (k / n), d: 0 });
    prev = q;
  }
  tips.push({ p: prev, dir: [1, 0, 0], d: 1, len: 0 });
  const leaves = [];
  // Bout cassé net : bois clair et cernes.
  leaves.push({ endcut: true, w: 0.7, p: [prev[0], prev[1], z + 0.02], ang: 0, L: 0, shade: 0, seed: rand(), tp: 0 });
  // Mousse en coussins sur le dessus, champignons en console sur les flancs.
  for (let k = 0; k < 14; k++) {
    const t = 0.1 + rand() * 0.8, q = at(t), w = 1 - 0.3 * t, o = (rand() - 0.5) * 0.12 * w;
    leaves.push({ moss: true, p: [q[0], q[1] + o, z * 2.2], L: 0.09 + rand() * 0.13, rel: true, ang: rand() * Math.PI * 2, shade: rand(), seed: rand(), tp: 0 });
  }
  for (let k = 0; k < 5 + Math.floor(rand() * 5); k++) {
    const t = 0.2 + rand() * 0.7, q = at(t), w = 1 - 0.3 * t, side = rand() < 0.5 ? -1 : 1;
    leaves.push({ bracket: true, p: [q[0], q[1] + side * 0.14 * w, z * 1.5], L: (0.16 + rand() * 0.16) / CASE_M, ang: side > 0 ? Math.PI / 2 : -Math.PI / 2, color: ["#c8a46a", "#a88250", "#d8c090"][Math.floor(rand() * 3)], shade: rand(), seed: rand(), tp: 0 });
  }
  // Racines au pied : en éventail, du côté de la souche.
  const nr = 5 + Math.floor(rand() * 4);
  for (let i = 0; i < nr; i++) {
    const a = Math.PI + (i / (nr - 1) - 0.5) * 2.6 + (rand() - 0.5) * 0.3, L = 0.18 + rand() * 0.22;
    let p0 = [-1 + Math.cos(a) * 0.05, Math.sin(a) * 0.12, z], wa = 0.55;
    for (let k = 1; k <= 3; k++) {
      const t = k / 3, ab = a + (rand() - 0.5) * 0.4;
      const q = [-1 + Math.cos(ab) * (0.05 + L * t), Math.sin(ab) * (0.12 + L * t), z * (1 - 0.6 * t)];
      segs.push({ a: p0, b: q, w: wa, w2: wa * 0.6, d: 1, root: true });
      p0 = q; wa *= 0.6;
    }
    tips.push({ p: p0, dir: [Math.cos(a), Math.sin(a), 0], d: 1, len: L });
  }
  // Moignons de branches.
  const nb = 2 + Math.floor(rand() * 3);
  for (let i = 0; i < nb; i++) {
    const t = 0.25 + rand() * 0.6, base = at(t), sgn = rand() < 0.5 ? -1 : 1;
    const a = sgn * (0.7 + rand() * 0.6), L = 0.12 + rand() * 0.25;
    const q = [base[0] + Math.cos(a) * L, base[1] + Math.sin(a) * L, z * 1.2];
    segs.push({ a: base, b: q, w: 0.35, w2: 0.18, d: 1 });
    tips.push({ p: q, dir: [Math.cos(a), Math.sin(a), 0], d: 1, len: L });
  }
  return { segs, tips, leaves };
}

/** Ligne qui serpente : points de a vers l'angle donné, avec un cap qui dérive. */
function wander(rand, [x, y], ang, L, n, turn) {
  const pts = [[x, y]];
  let bend = (rand() - 0.5) * turn;
  for (let k = 0; k < n; k++) {
    bend = bend * 0.72 + (rand() - 0.5) * turn;
    ang += bend;
    x += Math.cos(ang) * (L / n); y += Math.sin(ang) * (L / n);
    pts.push([x, y]);
  }
  return { pts, ang };
}

/** Racines nues : souche au centre, racines principales, puis deux générations de radicelles ; de la mousse sur le bois. */
function growRoots(rand, sp) {
  const segs = [], tips = [], leaves = [];
  const root = (from, ang, L, w0, z, gen) => {
    const n = gen ? 7 : 11, { pts, ang: end } = wander(rand, from, ang, L, n, gen ? 0.55 : 0.4);
    for (let k = 0; k < n; k++) {
      const w = w0 * Math.pow(1 - k / n, 0.75) + 0.05, w2 = w0 * Math.pow(1 - (k + 1) / n, 0.75) + 0.05, za = z * (1 - k / n) + 0.02;
      segs.push({ a: [...pts[k], za], b: [...pts[k + 1], za - 0.01], w, w2, d: 1 + gen });
      if (gen < 2 && k > 1 && rand() < (gen ? 0.3 : 0.42)) root(pts[k], ang + (rand() < 0.5 ? -1 : 1) * (0.5 + rand() * 0.7), L * (0.35 + rand() * 0.3), w * 0.55, za - 0.02, gen + 1);
      if (!gen && w > 0.3 && rand() < 0.22) leaves.push({ moss: true, p: [...pts[k], za + 0.06], L: 0.07 + rand() * 0.07, rel: true, ang: end, shade: rand(), seed: rand(), tp: 0 });
    }
    tips.push({ p: [...pts[n], 0], dir: [Math.cos(end), Math.sin(end), 0], d: 1, len: L });
  };
  const [m0, m1] = sp.mains, m = m0 + Math.floor(rand() * (m1 - m0 + 1)), a0 = rand() * Math.PI * 2;
  for (let i = 0; i < m; i++) {
    const a = a0 + (i / m) * Math.PI * 2 + (rand() - 0.5) * 0.5;
    root([Math.cos(a) * 0.05, Math.sin(a) * 0.05], a, 0.65 + rand() * 0.4, 0.62 + rand() * 0.3, 0.16, 0);
  }
  // Souche noueuse : quelques bosses de bois au centre.
  for (let k = 0; k < 5; k++) { const a = rand() * 6.28, d = rand() * 0.06; segs.push({ a: [0, 0, 0.18 + k * 0.01], b: [Math.cos(a) * d, Math.sin(a) * d, 0.19 + k * 0.01], w: 1.25 - k * 0.2, w2: 1.1 - k * 0.2, d: 0 }); }
  for (let k = 0; k < 4; k++) { const a = rand() * 6.28; leaves.push({ moss: true, p: [Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0.3], L: 0.1 + rand() * 0.08, rel: true, ang: a, shade: rand(), seed: rand(), tp: 0 }); }
  return { segs, tips, leaves };
}

/** Lianes : des brins qui suivent la même courbe en se croisant, des vrilles, et des feuilles en cœur le long. */
function growLiana(rand, sp) {
  const segs = [], tips = [], leaves = [], N = 30, bend = (rand() - 0.5) * 1.1, wave = 0.12 + rand() * 0.12, ph = rand() * 6.28;
  const spine = (t) => [-1 + 2 * t, bend * (4 * t * (1 - t) - 0.5) + wave * Math.sin(t * 7 + ph)];
  const [s0, s1] = sp.strands, n = s0 + Math.floor(rand() * (s1 - s0 + 1));
  const strand = (at, w0, z) => {
    let prev = at(0);
    for (let k = 1; k <= N; k++) {
      const t = k / N, q = at(t), w = w0 * (1 - 0.45 * t), p = [prev, q];
      segs.push({ a: [...p[0], z(t - 1 / N)], b: [...p[1], z(t)], w: w0 * (1 - 0.45 * (t - 1 / N)), w2: w, d: 1 });
      if (rand() < 0.8) {
        const ang = Math.atan2(q[1] - prev[1], q[0] - prev[0]) + (k % 2 ? 1 : -1) * (0.7 + rand() * 0.6);
        leaves.push({ p: [...q, z(t) + 0.004], ang, L: (sp.leafM / CASE_M) * (0.6 + rand() * 0.8), W: 0.42, f: 0.8 + rand() * 0.3, shape: "glossy", off: 0.3, shade: rand(), seed: rand(), tp: 0 });
      }
      prev = q;
    }
    tips.push({ p: [...prev, 0], dir: [1, 0, 0], d: 1, len: 0 }, { p: [...at(0), 0], dir: [1, 0, 0], d: 1, len: 0 });
  };
  for (let i = 0; i < n; i++) {
    const f = 5 + rand() * 6, p0 = rand() * 6.28, amp = 0.05 + rand() * 0.09, drift = (rand() - 0.5) * 0.3, zp = rand() * 6.28;
    // Un brin passe tour à tour dessus et dessous les autres.
    strand((t) => { const [x, y] = spine(t); return [x, y + amp * Math.sin(t * f + p0) + drift * (2 * t - 1) ** 2]; }, i ? 0.5 + rand() * 0.45 : 1.15, (t) => 0.3 + 0.1 * Math.sin(t * f * 1.3 + zp));
  }
  // Vrilles qui s'échappent sur les côtés.
  for (let i = 0; i < 5; i++) {
    const from = spine(0.12 + rand() * 0.76), { pts } = wander(rand, from, rand() * 6.28, 0.25 + rand() * 0.3, 8, 0.7);
    for (let k = 0; k < 8; k++) segs.push({ a: [...pts[k], 0.25], b: [...pts[k + 1], 0.24], w: 0.36 * (1 - k / 9), w2: 0.36 * (1 - (k + 1) / 9), d: 2 });
    leaves.push({ p: [...pts[8], 0.26], ang: rand() * 6.28, L: (sp.leafM / CASE_M) * 0.8, W: 0.42, f: 0.9, shape: "glossy", off: 0.1, shade: rand(), seed: rand(), tp: 0 });
  }
  return { segs, tips, leaves };
}

/** Tapis du sous-bois : de petites rosettes serrées, chacune d'une espèce (forme et teinte), les plus hautes au milieu. */
function growCover(rand, sp) {
  const segs = [], tips = [], leaves = [], placed = [], [p0, p1] = sp.plants, n = p0 + Math.floor(rand() * (p1 - p0 + 1));
  for (let i = 0; i < n * 8 && placed.length < n; i++) {
    const a = rand() * 6.28, d = Math.sqrt(rand()) * 0.84, x = Math.cos(a) * d, y = Math.sin(a) * d * 0.9;
    if (placed.some((q) => Math.hypot(q[0] - x, q[1] - y) < 0.24)) continue;
    placed.push([x, y]);
    const kind = Math.floor(rand() * 5), pal = sp.pals[kind === 4 && rand() < 0.6 ? 0 : kind], shape = ["lance", "glossy", "beech", "fern", "heart"][Math.floor(rand() * 5)];
    const [m, W, L] = { lance: [9, 0.17, 0.3], glossy: [7, 0.32, 0.25], beech: [9, 0.36, 0.2], fern: [10, 0.2, 0.33], heart: [6, 0.42, 0.22] }[shape], z = 0.05 + (1 - d) * 0.25 + rand() * 0.05, a1 = rand() * 6.28;
    // Deux étages : les feuilles du bas, plus longues, puis celles du cœur.
    for (const [ring, cnt, k] of [[0, m, 1], [1, Math.ceil(m * 0.6), 0.62]]) for (let j = 0; j < cnt; j++) {
      const ang = a1 + ring * 0.4 + (j / cnt) * 6.283 + (rand() - 0.5) * 0.35;
      leaves.push({ p: [x + Math.cos(ang) * 0.015, y + Math.sin(ang) * 0.015, z + ring * 0.02 + rand() * 0.008], ang, L: L * k * (0.8 + rand() * 0.4), rel: true, W, f: 0.75 + rand() * 0.3, shape, off: 0.05, pal, shade: ring ? 0.55 + rand() * 0.45 : rand() * 0.6, seed: rand(), tp: 0 });
    }
    if (rand() < 0.16) { const c = sp.flowers[Math.floor(rand() * sp.flowers.length)]; for (let j = 0; j < 3; j++) leaves.push({ daisy: true, p: [x + (rand() - 0.5) * 0.16, y + (rand() - 0.5) * 0.16, z + 0.05], L: 0.075 + rand() * 0.03, rel: true, ang: rand() * 6.28, color: c, color2: "#f2d25a", petals: 5, shade: rand(), seed: rand(), tp: 0 }); }
  }
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28; tips.push({ p: [Math.cos(a), Math.sin(a), 0], dir: [1, 0, 0], d: 1, len: 0 }); }
  return { segs, tips, leaves };
}

/** Feuilles tombées, brindilles, petites fleurs isolées : à plat, sans se toucher. */
function growFall(rand, sp) {
  const segs = [], tips = [], leaves = [], [c0, c1] = sp.count, n = c0 + Math.floor(rand() * (c1 - c0 + 1)), spot = () => { const a = rand() * 6.28, d = Math.sqrt(rand()) * 0.95; return [Math.cos(a) * d, Math.sin(a) * d]; };
  for (let i = 0; i < n; i++) leaves.push({ p: [...spot(), 0.004 + rand() * 0.004], ang: rand() * 6.28, L: 0.085 + rand() * 0.07, rel: true, W: 0.36, f: 0.6 + rand() * 0.4, shape: ["beech", "oak", "birch"][Math.floor(rand() * 3)], lobes: 4, off: 0.12, pal: sp.pals[Math.floor(rand() * sp.pals.length)], shade: rand(), seed: rand(), tp: 0 });
  for (let i = 0; i < 3; i++) { const { pts } = wander(rand, spot(), rand() * 6.28, 0.3 + rand() * 0.35, 5, 0.5); for (let k = 0; k < 5; k++) segs.push({ a: [...pts[k], 0.012], b: [...pts[k + 1], 0.012], w: 0.9 - k * 0.13, w2: 0.77 - k * 0.13, d: 1 }); }
  if (rand() < 0.6) { const [x, y] = spot(), c = sp.flowers[Math.floor(rand() * sp.flowers.length)]; for (let j = 0; j < 2 + rand() * 3; j++) leaves.push({ daisy: true, p: [x + (rand() - 0.5) * 0.16, y + (rand() - 0.5) * 0.16, 0.02], L: 0.07 + rand() * 0.04, rel: true, ang: rand() * 6.28, color: c, color2: "#f2d25a", petals: 5, shade: rand(), seed: rand(), tp: 0 }); }
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28; tips.push({ p: [Math.cos(a), Math.sin(a), 0], dir: [1, 0, 0], d: 1, len: 0 }); }
  return { segs, tips, leaves };
}

/** Champignons : quelques chapeaux serrés, une même espèce par grappe. */
function growCaps(rand, sp) {
  const tips = [], leaves = [];
  // Genoux de cyprès : bosses de bois. Champignons : une espèce par touffe.
  const KINDS = {
    bolete: { m: [0.1, 0.22], colors: ["#6e4422", "#8a5a2e", "#5c3a1e", "#7a4e28"] },
    agaric: { m: [0.1, 0.2], colors: ["#b8281c", "#c93a22", "#a51f18"], dots: true },
    chanterelle: { m: [0.05, 0.1], colors: ["#e09a28", "#eaa83a", "#d48a1e"], funnel: true, more: 2 },
    white: { m: [0.03, 0.06], colors: ["#e8e2d4", "#d8d0c0", "#cfc6b2"], more: 3 }
  };
  const kind = sp.knees ? null : ["bolete", "agaric", "chanterelle", "white"][Math.floor(rand() * 4)];
  const K = kind ? KINDS[kind] : null;
  const [c0, c1] = sp.count ?? [3, 8], [m0, m1] = K ? K.m : sp.capM ?? [0.04, 0.11];
  const n = Math.round((c0 + Math.floor(rand() * (c1 - c0 + 1))) * (K?.more ?? 1));
  const colors = K ? K.colors : sp.capColors;
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * 0.8;
    const size = (m0 + rand() * (m1 - m0)) / CASE_M;
    const p = [Math.cos(a) * d, Math.sin(a) * d, size * (0.5 + rand())];
    leaves.push({ cap: true, p, L: size, ang: rand() * Math.PI * 2, color: colors[Math.floor(rand() * colors.length)], dots: !!K?.dots, funnel: !!K?.funnel, knee: !!sp.knees, shade: rand(), seed: rand(), tp: 0 });
    tips.push({ p: [p[0], p[1], 0], dir: [1, 0, 0], d: 1, len: 0 });
  }
  return { segs: [], tips, leaves };
}

/**
 * Rochers et éboulis : des blocs tassés les uns contre les autres. Le plus gros au milieu (rocher)
 * ou tous semés dans le disque (éboulis). Leur taille suit celle de la plante (rel).
 */
function growStones(rand, sp) {
  const tips = [], leaves = [], placed = [];
  const [c0, c1] = sp.count, n = c0 + Math.floor(rand() * (c1 - c0 + 1)), [r0, r1] = sp.stoneR;
  for (let i = 0; i < n * 6 && placed.length < n; i++) {
    const r = i === 0 && n < 6 ? r1 * (0.85 + rand() * 0.15) : r0 + rand() * (r1 - r0) * (n < 6 ? 0.7 : 1);
    const a = rand() * Math.PI * 2, d = placed.length ? Math.sqrt(rand()) * (1 - r) : 0;
    const x = Math.cos(a) * d, y = Math.sin(a) * d;
    // Les blocs se touchent à peine : pas plus d'un tiers de recouvrement.
    if (placed.some((q) => Math.hypot(q.x - x, q.y - y) < (q.r + r) * 0.75)) continue;
    placed.push({ x, y, r });
    leaves.push({ stone: true, snow: !!sp.snow, rel: true, p: [x, y, r * 0.5], L: r * 2, ang: rand() * Math.PI * 2, color: sp.colors[Math.floor(rand() * sp.colors.length)], shade: rand(), seed: rand(), tp: 0 });
    // Mousse sur le dessus, et en bourrelet au pied.
    if (sp.mossy) for (let k = 0; k < 3 + r * 6; k++) { const b = rand() * 6.28, e = r * (k % 2 ? 0.95 : rand() * 0.55); leaves.push({ moss: true, p: [x + Math.cos(b) * e, y + Math.sin(b) * e * 0.8, k % 2 ? 0.001 : r * 0.5 + 0.01], L: r * (0.4 + rand() * 0.4), rel: true, ang: b, shade: rand(), seed: rand(), tp: 0 }); }
    for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) tips.push({ p: [x + dx, y + dy, 0], dir: [1, 0, 0], d: 1, len: 0 });
  }
  return { segs: [], tips, leaves };
}

/** Contour (coins) et sommet d'un rocher de rayon rr posé en (x, y) ; r : tirage, poursuivi par le dessin. */
export function stoneOutline(l, rr, x, y, r = mulberry32((l.seed * 4294967296) >>> 0)) {
  const n = 6 + Math.floor(r() * 4), pts = [];
  for (let k = 0; k < n; k++) { const a = l.ang + (k / n) * Math.PI * 2 + (r() - 0.5) * 0.6, q = rr * (0.62 + r() * 0.42); pts.push([x + Math.cos(a) * q, y + Math.sin(a) * q * (0.78 + r() * 0.15)]); }
  // Sommet un peu vers la lumière, plus ou moins haut.
  return { pts, top: [x - rr * (0.05 + r() * 0.35), y - rr * (0.05 + r() * 0.35)] };
}

/** Mise à l'échelle : la couronne a exactement le rayon voulu (en cases). */
function fit(tree, R) {
  let m = 0;
  for (const t of tree.tips) m = Math.max(m, Math.hypot(t.p[0], t.p[1]));
  for (const s of tree.segs) m = Math.max(m, Math.hypot(s.b[0], s.b[1]));
  const k = R / (m || 1);
  const seen = new Set();
  const sc = (p) => { if (p && !seen.has(p)) { seen.add(p); p[0] *= k; p[1] *= k; p[2] *= k; } };
  for (const s of tree.segs) { sc(s.a); sc(s.b); }
  for (const t of tree.tips) { sc(t.p); sc(t.base); if (t.len) t.len *= k; }
  for (const q of tree.pieces ?? []) sc(q.at);
  // Feuilles déjà posées (fougère, champignons) : leur position suit, leur taille reste réelle.
  for (const l of tree.leaves ?? []) { sc(l.p); if (l.rel) l.L *= k; }
  if (tree.stumpR) tree.stumpR *= k;
  tree.R = R;
  tree.k = k;
  tree.zmax = tree.segs.reduce((z, s) => Math.max(z, s.b[2]), 0) || 1;
  return tree;
}

/* -------------------------------------------- */
/*  Feuillage                                   */
/* -------------------------------------------- */

/**
 * Feuilles à leur taille réelle, en quantité réelle (indice foliaire), chacune accrochée par
 * son pétiole à un rameau. `detail` < 1 : moins de feuilles, plus grandes (aperçu rapide).
 */
function foliage(tree, rand, sp, detail = 1) {
  const leaves = [];
  const R = tree.R, crown = Math.PI * R * R;
  const grow = 1 / Math.sqrt(detail);
  const Lc0 = (sp.leafM / CASE_M) * grow;
  if (tree.pine) {
    const Lc = Lc0;
    // Touffes de 5 aiguilles le long des rameaux.
    const needleArea = Lc * (0.0015 / CASE_M) * grow * 2.5;
    const target = Math.min(MAX_LEAVES, Math.round(sp.lai * crown / (needleArea * 5)));
    const total = tree.tips.reduce((a, t) => a + t.len, 0) || 1;
    let acc = 0;
    for (const t of tree.tips) {
      // Répartition au prorata de la longueur, sans perdre les restes (beaucoup de petits rameaux).
      acc += target * t.len / total;
      const n = Math.floor(acc), tp = rand();
      acc -= n;
      for (let i = 0; i < n; i++) {
        const s = 0.1 + 0.9 * rand(), off = 0.012 * rand(), a = rand() * Math.PI * 2;
        const p = [t.base[0] + (t.p[0] - t.base[0]) * s + Math.cos(a) * off, t.base[1] + (t.p[1] - t.base[1]) * s + Math.sin(a) * off, t.base[2] + (t.p[2] - t.base[2]) * s + 0.02 + rand() * 0.04];
        leaves.push({ needle: true, p, L: Lc * (0.8 + rand() * 0.4), ang: Math.atan2(t.dir[1], t.dir[0]) + (rand() - 0.5) * 0.8, seed: rand(), shade: rand(), tp, piece: t.piece ?? 0 });
      }
    }
    return leaves;
  }
  const W = sp.leaf === "oak" ? 0.42 : sp.leaf === "beech" ? 0.36 : sp.leaf === "willow" ? 0.15 : sp.leaf === "glossy" ? 0.4 : 0.34;
  let Lc = Lc0;
  const want = sp.lai * crown / (Lc * Lc * W * 1.2);
  // Très grande couronne : au-delà du plafond, des feuilles un peu plus grandes plutôt qu'une
  // couronne clairsemée.
  if (want > MAX_LEAVES) Lc *= Math.sqrt(want / MAX_LEAVES);
  const target = Math.min(MAX_LEAVES, Math.round(want));
  // Les rameaux (fins, dessinés) partent des branches des deux derniers niveaux ; les feuilles
  // s'y alternent de chaque côté, plus une au bout.
  // Un buisson en fleurs n'a qu'une couleur.
  const bloomC = sp.bloom ? sp.bloom.colors[Math.floor(rand() * sp.bloom.colors.length)] : null;
  const bearing = tree.segs.filter((g) => g.d >= sp.depth - 1);
  const segLen = (g) => Math.hypot(g.b[0] - g.a[0], g.b[1] - g.a[1], g.b[2] - g.a[2]);
  const total = bearing.reduce((a, g) => a + segLen(g), 0) || 1;
  const reach = Math.max(0.12, R * 0.09);
  const perTwig = sp.perTwig;
  const twigCount = Math.max(1, Math.round(target / perTwig));
  const twigW = (0.008 / CASE_M) / (R * sp.trunkW);
  let acc = 0;
  for (const g of bearing) {
    acc += twigCount * segLen(g) / total;
    const n = Math.floor(acc);
    acc -= n;
    for (let i = 0; i < n; i++) {
      const s = 0.1 + 0.9 * rand();
      const a = [g.a[0] + (g.b[0] - g.a[0]) * s, g.a[1] + (g.b[1] - g.a[1]) * s, g.a[2] + (g.b[2] - g.a[2]) * s];
      let ox, oy, oz, r2;
      do { ox = rand() * 2 - 1; oy = rand() * 2 - 1; oz = rand() * 2 - 1; r2 = ox * ox + oy * oy + oz * oz; } while (r2 > 1 || r2 < 0.05);
      const dir = norm([ox, oy, oz * 0.5 + 0.35]);
      const L = reach * (0.55 + rand() * 0.6);
      tree.segs.push({ a, b: [a[0] + dir[0] * L, a[1] + dir[1] * L, a[2] + dir[2] * L], w: twigW * (1.2 + rand() * 0.6), w2: twigW, d: 99, twig: true, piece: g.piece ?? 0 });
      const tw = Math.atan2(dir[1], dir[0]), flat = Math.hypot(dir[0], dir[1]), tp = rand();
      const m = Math.max(1, Math.round(perTwig * (0.6 + rand() * 0.8)));
      for (let k = 0; k < m; k++) {
        const last = k === m - 1, t = last ? 1 : 0.12 + 0.88 * (k / Math.max(1, m - 1));
        const p = [a[0] + dir[0] * L * t, a[1] + dir[1] * L * t, a[2] + dir[2] * L * t + 0.004];
        const ang = flat < 0.3 ? rand() * Math.PI * 2 : last ? tw + (rand() - 0.5) * 0.3 : tw + (k % 2 ? 1 : -1) * (0.55 + rand() * 0.55);
        leaves.push({ p, ang, L: Lc * (0.75 + rand() * 0.5), W, f: 0.45 + rand() * 0.55, lobes: 3.5 + Math.floor(rand() * 2), shade: rand(), seed: rand(), tp, piece: g.piece ?? 0 });
      }
      // Fleurs (hibiscus) : une grande fleur au bout de certains rameaux.
      if (sp.bloom && rand() < sp.bloom.prob) {
        const c = bloomC;
        const bud = rand() < 0.3;
        leaves.push({ bloom: true, bud, p: [a[0] + dir[0] * L, a[1] + dir[1] * L, a[2] + dir[2] * L + 0.012], L: (sp.bloom.m / CASE_M) * (bud ? 0.35 : 0.85 + rand() * 0.3), ang: rand() * Math.PI * 2, color: c[0], color2: c[1], shade: rand(), seed: rand(), tp, piece: g.piece ?? 0 });
      }
      // Fruits : une petite grappe au bout de certains rameaux.
      if (sp.fruit && rand() < sp.fruit.prob) {
        const [c0, c1] = sp.fruit.cluster, n = c0 + Math.floor(rand() * (c1 - c0 + 1));
        const tip = [a[0] + dir[0] * L, a[1] + dir[1] * L, a[2] + dir[2] * L + 0.01];
        const d = sp.fruit.m / CASE_M;
        for (let k = 0; k < n; k++) {
          const q = [tip[0] + (rand() - 0.5) * d * 2, tip[1] + (rand() - 0.5) * d * 2, tip[2] + rand() * 0.004];
          leaves.push({ fruit: true, matte: !!sp.fruit.matte, p: q, L: d * (0.85 + rand() * 0.3), ang: 0, color: sp.fruit.colors[Math.floor(rand() * sp.fruit.colors.length)], shade: rand(), seed: rand(), tp, piece: g.piece ?? 0 });
        }
      }
    }
  }
  return leaves;
}

/** Contour d'une feuille : points [x, y] (base en 0, pointe en 1, largeur relative). */
export function leafShape(l, kind, N = 36) {
  const top = [], bot = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    let w;
    if (kind === "beech") {
      // Ovale pointue, bord légèrement ondulé.
      w = l.W * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.85) * (1 + 0.05 * Math.sin(t * 38));
    } else if (kind === "willow") {
      // Lancéolée, longue et étroite.
      w = l.W * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.9)), 1.1);
    } else if (kind === "blade") {
      // Lanière : large au pied, qui s'affine jusqu'à la pointe.
      w = l.W * Math.pow(1 - t, 0.55) * Math.min(1, t * 10 + 0.4);
    } else if (kind === "glossy") {
      // Grande feuille vernie, ovale, à pointe d'égouttement.
      w = l.W * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.9) * (t > 0.8 ? 1 - (t - 0.8) * 2.2 : 1);
    } else if (kind === "palm") {
      // Foliole de palme : longue lanière pliée en V, pointue.
      w = l.W * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.55)), 1.3);
    } else if (kind === "paddle" || kind === "monstera") {
      // Bananier : pagaie à bout arrondi, déchirée jusqu'à la nervure par endroits.
      // Monstera : cœur pointu, découpé de profondes fentes des deux côtés.
      const heart = kind === "monstera", sm = (e, x) => { const k = Math.min(1, Math.max(0, x / e)); return k * k * (3 - 2 * k); };
      w = heart
        // Cœur : base large et arrondie (oreillettes), plus large au tiers, pointe courte.
        ? l.W * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 0.7)
        // Pagaie : s'élargit doucement depuis le pétiole, bords presque parallèles, bout arrondi.
        : l.W * sm(0.16, t) * Math.sqrt(Math.max(0, 1 - Math.pow(t, 6)));
    } else if (kind === "lance") {
      // Héliconia, gingembre : lame lancéolée, entière, pointue.
      w = l.W * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.85);
    } else if (kind === "heart") {
      // Feuille de liane : cœur pointu.
      w = l.W * Math.pow(Math.max(0, 1 - t), 0.8) * Math.min(1, 0.5 + t * 4);
    } else if (kind === "fern") {
      // Foliole étroite, dentée en peigne.
      w = l.W * Math.pow(1 - t, 0.7) * Math.min(1, t * 6) * (i % 2 ? 1 : 0.55);
    } else if (kind === "oak") {
      const env = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.85)), 0.7);
      w = l.W * env * (0.58 + 0.42 * Math.pow(Math.abs(Math.cos(Math.PI * l.lobes * t)), 0.55));
    } else {
      w = l.W * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.7)), 0.95) * (1 + (i % 2 ? 0.06 : -0.03));
    }
    let wt = w, wb = w * (0.92 + 0.08 * Math.sin(t * 9));
    if (kind === "paddle" || kind === "monstera") {
      // Bananier : déchirures irrégulières (nombre, place et profondeur au hasard), fines, qui
      // descendent perpendiculaires à la nervure. Monstera : profondes entailles en V, plus
      // larges au bord, régulières.
      const cut = (side) => {
        const lr = mulberry32(((l.seed * 4294967296) ^ (side ? 0x9e37 : 0x51ed)) >>> 0);
        let f = 1;
        if (kind === "monstera") {
          for (let c = 0; c < 6; c++) {
            const tc = 0.2 + c * 0.12 + (lr() - 0.5) * 0.03, hw = 0.022 + lr() * 0.01, d = Math.abs(t - tc);
            if (d < hw) f = Math.min(f, 0.3 + 0.7 * Math.pow(d / hw, 0.9));
          }
        } else {
          const n = 3 + Math.floor(lr() * 10);
          for (let c = 0; c < n; c++) {
            const tc = 0.12 + lr() * 0.82, hw = 0.004 + lr() * 0.007, depth = 0.05 + lr() * 0.75, d = Math.abs(t - tc);
            if (d < hw) f = Math.min(f, depth + (1 - depth) * (d / hw));
          }
        }
        return f;
      };
      wt *= cut(0); wb *= cut(1);
    }
    top.push([t, -wt]); bot.push([t, wb]);
  }
  return { top, bot };
}

/** Squelette d'une plante, à sa taille et sans feuillage : tronc, racines, blocs de pierre (pas tourné). */
export function skeleton(kind, seed, radius) {
  const sp = SPECIES[kind] ?? SPECIES.oak;
  const rand = mulberry32(seed >>> 0);
  const grow = { conifer: growConifer, fern: growFern, stump: growStump, caps: growCaps, clump: growClump, lily: growLily, log: growLog, rosette: growRosette, stones: growStones, roots: growRoots, liana: growLiana, cover: growCover, fall: growFall }[sp.form] ?? growBroadleaf;
  const tree = fit(grow(rand, sp), radius);
  for (const g of tree.segs) if (g.w2 === undefined) g.w2 = g.w * 0.75;
  if (!tree.segs.length) tree.zmax = Math.max(0.05, ...(tree.leaves ?? []).map((l) => l.p[2]));
  return { sp, tree };
}

/**
 * Un arbre complet : squelette (segs), feuilles, et ses dimensions.
 * @param {string} kind    essence (SPECIES)
 * @param {number} seed
 * @param {number} radius  rayon de la couronne, en cases
 * @param {{detail?:number, rotation?:number}} [opts]  rotation en degrés
 */
export function buildTree(kind, seed, radius, { detail = 1, rotation = 0, cull = true } = {}) {
  const { sp, tree } = skeleton(kind, seed, radius);
  const leaves = tree.leaves ?? foliage(tree, mulberry32((seed ^ 0x9e3779b9) >>> 0), sp, detail);
  delete tree.leaves;
  if (sp.plates) platesOnly(tree, leaves, sp.plates);
  if (sp.lianas) addLianas(tree, leaves, sp, mulberry32((seed ^ 0x51ed270b) >>> 0));
  // L'arbre est tourné avant d'être dessiné : la lumière et l'ombre restent en haut à gauche.
  if (rotation) {
    const r = rotation * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r), seen = new Set();
    const rot = (p) => { if (p && !seen.has(p)) { seen.add(p); const x = p[0]; p[0] = x * c - p[1] * sn; p[1] = x * sn + p[1] * c; } };
    for (const g of tree.segs) { rot(g.a); rot(g.b); }
    for (const t of tree.tips) { rot(t.p); rot(t.base); rot(t.dir); }
    for (const q of tree.pieces ?? []) rot(q.at);
    for (const l of leaves) { rot(l.p); l.ang += r; }
  }
  if (sp.form === "broad" && !sp.plates) domes(tree, leaves);
  const all = leaves.length;
  return { kind, sp, seed, tree, leaves: cull ? cullHidden(leaves) : leaves, all };
}

/** Direction de la lumière au sol : elle vient du haut à gauche. */
const SUN = [-0.62, -0.78];
/**
 * Houppiers : le feuillage se lit en grosses touffes bombées, chacune claire côté soleil et sombre de
 * l'autre côté. Chaque feuille reçoit sa place sur sa touffe (vol, de -1 à 1), et les touffes se
 * recouvrent l'une l'autre d'un seul tenant.
 */
function domes(tree, leaves) {
  const R = tree.R, gap = Math.max(0.24, 0.3 - R * 0.012) * R, tops = [];
  for (const t of [...tree.tips].sort((a, b) => b.p[2] - a.p[2])) if (!tops.some((c) => Math.hypot(c[0] - t.p[0], c[1] - t.p[1]) < gap)) tops.push(t.p.slice());
  if (!tops.length) return;
  // Chaque touffe a sa hauteur propre, pour que les voisines se recouvrent franchement.
  tops.forEach((c, i) => { c.z = c[2] + ((i * 0.618) % 1) * 0.12 * R; });
  const r = gap * 0.8, zs = tree.zmax || 1;
  for (const l of leaves) {
    let best = null, bd = Infinity;
    // La touffe la plus haute l'emporte un peu plus loin que ses voisines.
    for (const c of tops) { const d = Math.hypot(l.p[0] - c[0], l.p[1] - c[1]) - (c[2] / zs) * gap * 0.25; if (d < bd) { bd = d; best = c; } }
    const u = (l.p[0] - best[0]) / r, v = (l.p[1] - best[1]) / r, d = Math.hypot(u, v), whole = (l.p[0] * SUN[0] + l.p[1] * SUN[1]) / R;
    // Bombé : clair autour du point tourné vers le soleil, sombre tout autour du bord.
    l.vol = Math.max(-1, Math.min(1, 1 - Math.hypot(u - SUN[0] * 0.42, v - SUN[1] * 0.42) * 1.25 + whole * 0.4));
    l.z = best.z + (l.p[2] - best[2]) * 0.25 + Math.sqrt(Math.max(0, 1 - d * d)) * 0.03 * R;
  }
}

/**
 * Couronne en étages (fromager) : le feuillage ne garde que des plateaux plats au bout des
 * branches d'un niveau donné, séparés par des trous où l'on voit les branches et le sol.
 */
function platesOnly(tree, leaves, { gap, r }) {
  // Centres des plateaux : bouts de branches, regroupés (un centre par paquet de bouts proches).
  const R = tree.R, centers = [];
  const tips = tree.tips.filter((t) => t.p[2] > 0.3 * tree.zmax).sort((a, b) => Math.hypot(b.p[0], b.p[1]) - Math.hypot(a.p[0], a.p[1]));
  for (const t of tips) if (!centers.some((c) => Math.hypot(c[0] - t.p[0], c[1] - t.p[1]) < gap * R)) centers.push(t.p);
  if (!centers.length) return;
  const rr = r * R;
  const nearest = (x, y) => { let best = null, bd = rr; for (const c of centers) { const d = Math.hypot(x - c[0], y - c[1]); if (d < bd) { bd = d; best = c; } } return best ? [best, bd] : null; };
  const keep = [];
  for (const l of leaves) {
    const hit = nearest(l.p[0], l.p[1]);
    if (!hit) continue;
    const [c, d] = hit;
    // Plateau plat, un peu bombé au centre.
    l.p[2] = c[2] + 0.04 * R * (1 - d / rr) + (l.p[2] - c[2]) * 0.15;
    keep.push(l);
  }
  leaves.length = 0;
  leaves.push(...keep);
  // Rameaux nus hors des plateaux : retirés (on ne voit que les branches).
  tree.segs = tree.segs.filter((g) => !(g.twig && !nearest(g.b[0], g.b[1])));
}

/**
 * Lianes : sur certains arbres (sp.lianas.prob), une à trois tiges qui grimpent par le bord de
 * la couronne, courent sur le feuillage en serpentant, puis retombent de l'autre côté ; feuilles
 * en cœur vert-jaune, plus claires que l'arbre.
 */
function addLianas(tree, leaves, sp, rand) {
  const li = sp.lianas;
  if (rand() > li.prob || !leaves.length) return;
  const R = tree.R, cell = R * 0.12;
  // Dessus du feuillage : hauteur la plus haute par cellule, et le morceau qui la porte.
  const topZ = new Map();
  const key = (x, y) => `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
  for (const l of leaves) {
    const k = key(l.p[0], l.p[1]), cur = topZ.get(k);
    if (!cur || l.p[2] > cur.z) topZ.set(k, { z: l.p[2], piece: l.piece ?? 0 });
  }
  const surface = (x, y) => {
    let best = null;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const c = topZ.get(key(x + dx * cell, y + dy * cell));
      if (c && (!best || c.z > best.z)) best = c;
    }
    return best;
  };
  const twigW = (0.07 / CASE_M) / (R * sp.trunkW), Lv = li.leafM / CASE_M;
  const vines = 1 + Math.floor(rand() * 3);
  for (let v = 0; v < vines; v++) {
    const a0 = rand() * Math.PI * 2;
    let x = Math.cos(a0) * R * 0.98, y = Math.sin(a0) * R * 0.98, dir = a0 + Math.PI + (rand() - 0.5) * 1.2;
    let prev = null, z = 0;
    const steps = 10 + Math.floor(rand() * 14);
    for (let k = 0; k < steps; k++) {
      const s = surface(x, y);
      z = s ? s.z + 0.015 : Math.max(0.05, z - R * 0.08);
      const p = [x, y, z], piece = s?.piece ?? 0;
      if (prev) tree.segs.push({ a: prev, b: p, w: twigW, w2: twigW, d: 99, twig: true, vine: true, piece });
      // Feuilles en cœur, alternées.
      for (let j = 0; j < 4; j++) {
        const s2 = (j >> 1) * 0.5, px = x + Math.cos(dir) * R * 0.13 * s2, py = y + Math.sin(dir) * R * 0.13 * s2;
        leaves.push({ p: [px, py, z + 0.004], ang: dir + (j ? 1 : -1) * (0.9 + rand() * 0.6), L: Lv * (0.8 + rand() * 0.5), W: 0.5, f: 0.9, shape: "heart", off: 0.12, pal: li.pal, shade: rand(), seed: rand(), tp: rand(), piece });
      }
      prev = p;
      dir += (rand() - 0.5) * 0.9;
      x += Math.cos(dir) * R * 0.13; y += Math.sin(dir) * R * 0.13;
      if (Math.hypot(x, y) > R * 1.05 && k > 3) break;
    }
  }
}

/**
 * Feuilles invisibles retirées. Vu de dessus, une feuille recouverte par au moins `layers`
 * épaisseurs de feuilles plus hautes ne se voit pas — même quand le vent fait bouger celles
 * du dessus, d'où la marge d'une épaisseur. On ne compte comme couvert que le cœur des
 * feuilles (le long de la nervure), et une feuille n'est retirée que si toute sa surface l'est :
 * dans le doute, elle reste.
 */
export function cullHidden(leaves, layers = 2) {
  if (!leaves.length) return leaves;
  const L = leaves.reduce((a, l) => a + l.L, 0) / leaves.length;
  const cell = L * 0.3;
  const cover = new Map();
  const key = (x, y) => Math.floor(x / cell) * 73856093 ^ Math.floor(y / cell) * 19349663;
  const order = leaves.map((l, i) => i).sort((a, b) => (leaves[b].z ?? leaves[b].p[2]) - (leaves[a].z ?? leaves[a].p[2]));
  const keep = new Uint8Array(leaves.length);
  for (const i of order) {
    const l = leaves[i], ca = Math.cos(l.ang), sa = Math.sin(l.ang);
    if (l.fruit || l.cap || l.bloom || l.bract || l.fiddle || l.endcut || l.moss || l.bracket || l.cigar || l.stone || l.daisy) { keep[i] = 1; continue; }
    const W = l.needle ? 0.25 : l.W * (l.f ?? 1);
    const at = (u, v) => [l.p[0] + ((u + 0.14) * ca - v * sa) * l.L, l.p[1] + ((u + 0.14) * sa + v * ca) * l.L];
    // Surface de la feuille : quelques points jusqu'au bord.
    let hidden = true;
    for (const [u, v] of [[0, 0], [0.3, -W], [0.3, W], [0.55, -W], [0.55, W], [0.5, 0], [1, 0], [0.8, -W * 0.6], [0.8, W * 0.6]]) {
      const [x, y] = at(u, v);
      if ((cover.get(key(x, y)) ?? 0) < layers) { hidden = false; break; }
    }
    if (hidden) continue;
    keep[i] = 1;
    // Ce qu'elle couvre à coup sûr : son cœur, le long de la nervure.
    const core = l.needle ? [[0.3, 0], [0.6, 0]] : [[0.25, 0], [0.45, 0], [0.65, 0], [0.4, -W * 0.5], [0.4, W * 0.5], [0.55, -W * 0.45], [0.55, W * 0.45]];
    for (const [u, v] of core) { const k = key(...at(u, v)); cover.set(k, (cover.get(k) ?? 0) + 1); }
  }
  return leaves.filter((l, i) => keep[i]);
}
