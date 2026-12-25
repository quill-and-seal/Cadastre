# Feuille de route

Un seul modèle de carte vectoriel pour toutes les échelles : monde, région, ville, bâtiment, étage. Chaque niveau peut ouvrir une carte plus détaillée. Les maps sont produites par un générateur puis retouchées à la main dans l'éditeur, en courbes et zones libres.

## 0.1 — Éditeur vectoriel libre ✅

- Fenêtre d'édition dans Foundry, une par carte, liste des cartes depuis l'onglet Scènes.
- Zones de sol au pinceau et en formes, pièces qui fusionnent, murs courbes à la plume ou à main levée.
- Portes et portes secrètes sur n'importe quel mur ; objets à angle et échelle libres ; gomme.
- Retouche des nœuds et poignées, annulation, aimant optionnel.
- Export en scène : image de fond, grille, murs natifs ; mise à jour d'une scène déjà exportée.
- Bibliothèque d'assets : objets et textures venus de l'extérieur.
- 0.1.1 : remplissage d'une pièce d'un clic, cloisons accrochées aux murs.
- 0.1.2 : chemins (routes, quais, rivières) avec bordure, poignées de rotation et d'échelle sur les objets.
- 0.1.3 : style peint (herbe, terre, eau avec berges), arbres procéduraux.
- 0.1.4 : courant animé des rivières, dans l'éditeur et dans la scène.
- 0.1.5 : vent dans l'herbe, trois niveaux (ondulation, touffes, réaction aux jetons).
- 0.1.6 : herbe faite de brins, brins animés par le vent.
- 0.1.7 : herbe en grille de traits dessinée par la carte graphique, vagues de vent, jetons qui écartent l'herbe.
- 0.1.8 : eau vivante (texture, courant réaliste, obstacles et tourbillons, écume et feuilles).
- 0.1.9 : herbe optimisée (même rendu), calcul en arrière-plan dans l'éditeur, compteur de performances.
- 0.1.10 : eau optimisée (même rendu), calcul en arrière-plan dans l'éditeur.
- 0.1.11 : plages et falaises (sols sable et roche), vagues, gerbes et ressac.
- 0.1.12 : plages plus naturelles (écume, eau peu profonde, bords).
- 0.1.13 : correctif, animations de l'eau et de l'herbe dans les scènes sous Foundry v13 et v14.
- 0.1.14 : réglage « Herbe : rendu » pour retrouver l'herbe d'avant les optimisations.
- 0.1.15 : outil Eau (étendue, profondeur et type par zones, courants tracés et eau calme), jonctions des cours d'eau.
- 0.1.16 : le courant contourne les îles et glisse le long des berges.
- 0.1.17 : arbres générés branche par branche et feuille par feuille, animés par le même vent que l'herbe.
- 0.1.18 : arbres nets à tous les zooms (redessinés plus fins à la volée), feuilles cachées retirées.
- 0.1.19 : outil Biome (toute la carte ou une zone), forêts de feuillus et de conifères (plantes et sols peints élément par élément).
- 0.1.20 : nouveau vent dans les arbres (branches rigides articulées), correctif de fin d'export.
- 0.1.21 : forêts beaucoup plus rapides (variantes du sous-bois, dessins partagés, plus de workers, moins de morceaux).
- 0.1.22 : plus de gel au zoom (affinage des arbres plafonné et progressif), arbres lissés au dézoom (mipmaps).
- 0.1.23 : calques ignorés par Vellum (plus de gel d'une minute au zoom).
- 0.1.24 : fond net de près, découpé en tuiles fines pour Vellum ; arbres préchargés avec la scène.
- 0.1.25 : description des tuiles en .xml (Foundry refuse les .dzi) ; végétation semée retirée sous l'eau, les pièces et les chemins.
- 0.1.26 : mode diagnostic, réexport partiel des tuiles, forêts regroupées au dézoom.
- 0.1.27 : ombres des arbres dans la scène (au-dessus de l'herbe), intensité et hauteur du soleil réglables.
- 0.1.28 : ombres toujours au-dessus des brins d'herbe.
- 0.1.29 : ombres plus sombres, nettes et froides, peintes en dalles fixes ; diagnostic plus juste.
- 0.1.30 : ombres encore plus sombres.
- 0.1.31 : brins animés de près seulement, herbe du fond de loin.
- 0.1.32 : eau animée sous les arbres générés.
- 0.1.33 : l'eau se dessine à l'ombre des arbres (sans reflets, plus sombre).
- 0.1.34 : l'eau peinte retire aussi les arbres posés à la main.
- 0.1.35 : nouvelle interface de l'éditeur (carte plein cadre, commandes flottantes).
- 0.1.36 : éditeur, herbe animée sous les arbres et objets.
- 0.1.37 : heure du soleil en direct, ombres dynamiques (arbres au vent, objets, murs).
- 0.1.38 : ombre portée par chaque branche, qui bouge avec elle.
- 0.2.32 : relief de la carte, liquides qui le suivent, eau troublée, sang des jetons.
- 0.2.33 : relief fin de chaque élément dessiné, boue, ornières, sillon d'un corps traîné.
- 0.2.34 : les ombres du soleil suivent le relief (tranchées, sacs, talus, cratères, falaises).
- 0.2.0 : biome Marais (chenaux, plantes d'eau, bois mort, ponts de planches, lucioles), plantes écartées par les jetons.
- 0.2.1 : courants calculés comme un fluide, courants du marais.
- 0.2.4 : synchronisation entre mondes par un dépôt GitHub ou son propre serveur (atlas fusionné case par case, cartes).
- 0.2.3 : Atlas (biomes peints ou détectés par case d'une carte monde, génération des cartes).
- 0.2.2 : bouton « Générer les courants » ; biome Jungle ; arbres à taille réelle et densités réelles (lumière, trouées, taches) ; couronnes qui s'effacent au-dessus des jetons.

## Biomes (V1 : 20 biomes, un par issue)

- ✅ Forêt de feuillus, forêt de conifères (0.1.19).
- ✅ Marais (0.2.0).
- ✅ Jungle, tailles et densités réelles pour tous les biomes (0.2.2).
- ✅ Plaine, collines et lande, montagne, haute montagne enneigée, taïga enneigée, désert, savane, canyons de grès et rocheux, vignoble, lavande, champs de blé, verger, bocage ; rivière d'un lieu de l'Atlas (0.2.11).
- ✅ Falaises dessinées le long de leur bord, outil Falaise, canyons refaits (0.2.13).
- ✅ Sols au vent, sans répétition visible de loin (0.2.13).
- À venir : berges de rivière, mangrove, plaine rocheuse, garrigue, oasis.

## 0.2 — Palisade, Vellum, étages, zones retouchables


- Vellum actif : fond de scène exporté en SVG, net à tous les zooms.
- Palisade actif : murs exportés reliés comme s'ils avaient été tracés avec Palisade.
- Étages : plusieurs niveaux par carte, exportés vers les niveaux de scène de la v14.
- Zones de sol sélectionnables et déformables comme les murs ; un sol qui suit le mur de sa pièce.
- Calques : masquer, verrouiller, réordonner.
- Sélection de plusieurs objets au rectangle, déplacés et tournés ensemble.
- Dénivelés à l'intérieur des terres ; écume et rapides sur les rivières.
- Arbres : saisons (printemps, automne, hiver nu), d'autres essences ; aperçu du vent dans les arbres dans l'éditeur.
- Eau : remous lus dans une table, simulation des particules sur la carte graphique.

## 0.3 — Générateur de donjons et grottes

- Donjon : salles et couloirs (découpage BSP), portes placées automatiquement.
- Grottes : automate cellulaire, contours lissés.
- Graine et paramètres, puis retouche dans l'éditeur.

## 0.4 — Villes et villages

- ✅ Hameau, village, bourg à l'échelle des battlemaps : ovale, ruelles, place, maisons avec murs et portes, bâtiments spéciaux, cours arborées, enceinte avec tours, champs autour ; cartes jusqu'à 300 cases (0.2.14).
- Grandes villes : carte « plan » à plus grande échelle, chaque bâtiment ouvre sa carte battlemap.
- Lieux de l'Atlas générés en village.
- ✅ Quartiers en Voronoï, réseau de rues, emprises de bâtiments, muraille et portes : type « Ville », portage du générateur de watabou (0.2.14).
- Un bâtiment s'ouvre en carte d'intérieur (étages compris).

## 0.5 — Régions et monde

- Relief, biomes et rivières générés.
- Descente d'une échelle à l'autre : monde → région → ville → bâtiment → étage.
