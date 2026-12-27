# Changelog

## 0.2.38

- **Avec Vellum, la scène s'ouvre tout de suite.** L'export finit avec le fond habituel (un village : moins d'une minute au lieu de plus de 20). Les tuiles fines cuisent ensuite, avec leur barre de progression, et Vellum les prend dès qu'elles sont toutes envoyées. Réexporter la même carte arrête l'ancienne cuisson.
- Cuisson des tuiles plus rapide : chaque bande ne contient plus que les objets qui la touchent, les tuiles s'encodent en parallèle, et les niveaux moins fins sont tirés des bandes déjà dessinées au lieu d'être redessinés.

## 0.2.37

- **Export des scènes plus rapide.** Le fond de scène et les tuiles fines (Vellum) sont enregistrés en JPEG au lieu du WebP : le navigateur les encode des dizaines de fois plus vite, pour un poids et un rendu équivalents. Un village exporté sans Vellum passe d'environ 70 s à 50 s sur un petit ordinateur.
- Pages d'arbres et d'ombres encodées en même temps.
- Fond en tuiles fines : l'herbe et l'eau figées gardent un seul contexte WebGL pour toutes les bandes, au lieu d'en recréer un (et de renvoyer tous les brins) à chaque bande.
- Le premier export avec Vellum refait toutes les tuiles (nouveau format).

## 0.2.34

- **Les ombres du soleil suivent le relief.** Bords des tranchées, sacs de sable, talus, cratères, falaises et murs de ruine projettent une ombre qui tourne et s'allonge avec l'heure du soleil, jusqu'au fond des creux. Les pentes qui tournent le dos au soleil s'assombrissent.
- L'ombre peinte d'avance dans l'image (toujours au nord-ouest) disparaît des scènes ; l'éditeur la garde.
- Réexporte tes cartes pour l'avoir. Une scène déjà exportée garde ses ombres d'avant.

## 0.2.33

- **Carte de profondeur ultra détaillée**, jusqu'à 48 points par case au lieu de 12. Chaque élément dessiné y a sa vraie hauteur, au trait près : sacs de sable, planches et caillebotis, parois et poteaux, rondins, meubles, char, autel, gravats, mottes, murs de ruine pierre par pierre. Aussi : joints des pavés et des dalles, grain des sols peints, strates et fissures des falaises, galets des rivières, troncs, racines, rochers. Les objets de la bibliothèque prennent la forme de leur image. Réexporte tes cartes pour l'avoir.
- **Voir le relief** montre ce relief fin, ombré par une lumière rasante.
- Les liquides remplissent les joints et contournent ce qui dépasse : planches, cailloux, sacs.
- **Boue.** La terre et l'herbe détrempées par l'eau, le sang ou l'acide deviennent de la boue : les liquides s'y comportent comme sur la boue, les pas y laissent empreintes et ornières, et on en emporte sous ses semelles. En séchant, elle s'éclaircit et se craquelle.
- **Corps traîné** : un sillon bordé de bourrelets dans la terre, l'herbe, le sable, la boue ou la neige, plus ou moins profond selon le sol, en plus de la traînée de sang. Les liquides suivent ce sillon. Le sang frotté est irrégulier : il ondule, s'amasse, s'interrompt, et se mélange à la boue.

## 0.2.32

- **Relief de la carte.** Chaque scène exportée garde une carte de profondeur : tranchées, cratères, lits d'eau, berges, falaises, murs et objets, avec la matière du sol. Réexporte tes cartes pour l'avoir ; une scène sans relief a un sol plat. **Voir le relief** l'affiche en jeu.
- **Liquides qui suivent ce relief.** Une flaque descend les pentes, remplit les creux et le fond des tranchées, s'arrête aux murs et aux objets. La pierre la garde en surface, la terre et le sable la boivent, la neige s'en imbibe autour, la boue l'étale. Outil **Liquides** (goutte, dans les outils des jetons) : verser du sang, de l'eau, de l'huile, de la boue ou de l'acide, éponger, tout nettoyer. L'eau versée délave le sang.
- **L'eau se trouble.** Un jeton qui saigne dans une rivière, un lac ou un marais y laisse un nuage qui tourbillonne, part avec le courant et se dilue. Le sang versé sur une berge finit dans l'eau.
- **Sang des jetons**, d'après leurs points de vie : giclure à l'opposé du coup, gouttes en marchant sous la moitié de la vie, flaque à zéro, traînée d'un corps qu'on déplace, empreintes de qui marche dans une flaque fraîche. Bouton goutte sur le jeton pour blesser à la main ou choisir son sang (rouge, noir, vert, bleu, doré, aucun).
- **Séchage** : le sang fige, brunit par les bords, se craquelle. Durée réglable ; le temps du monde compte aussi.
- Réglages : quantité de sang pour la table, affichage pour chaque joueur, attribut des points de vie, attribut qui compte les blessures (marqueurs de sang de Trench Crusade).

## 0.2.31

- **Guerre de tranchées**, un sous-état des biomes, pensé pour Trench Crusade. Dans l'outil Biome, choisis ton biome, puis **État du biome → Guerre de tranchées**, et applique à toute la carte. Le biome garde son sol, son eau et ce qui reste de sa végétation ; le front passe dessus. Tous les biomes sauf les deux canyons.
- Trois dispositions : **Front** (deux lignes face à face et un no man's land), **Réseau** (lignes parallèles reliées entre elles), **Ruines** (village rasé traversé par une tranchée). Réglages : violence des combats, largeur des tranchées, murs Foundry aux bords (ouverts aux échelles et aux passerelles).
- **Table de Trench Crusade** : un bouton met la carte à 48 × 48 cases, 1 case = 1 pouce dans la scène.
- Tranchées à parois de planches, caillebotis, flaques et sacs de sable ; barbelés ; blockhaus de béton et murs en ruine qui deviennent de vrais murs Foundry ; terre retournée (boue, sable ou neige sale selon le biome).
- Outil Chemin : genre **Tranchée** ou **Barbelés**, pour en tracer à la main. Deux tranchées qui se croisent s'ouvrent l'une sur l'autre.
- 18 objets : cratère, gravats, sol en ruine, arbre haché, échelle, mitrailleuse, mortier, canon, char détruit, abri, sacs de sable, cheval de frise, tombe, autel, calvaire abattu, obus, ossements, brasero.

## 0.2.30

- **Atlas : les rivières peintes au pinceau coulent.** Dans la scène d'une case, une rivière peinte devenait une zone d'eau fermée et immobile, large de plusieurs centaines de mètres. Elle devient maintenant une vraie rivière, de la même largeur que les rivières tracées, avec son courant dans la scène complète.

## 0.2.29

- **Scène complète bien plus rapide.** Les arbres d'une case sont tirés parmi quelques modèles par essence (graine, taille, quart de tour) : une forêt de près de 13 000 arbres n'en dessine plus qu'environ 200, puis les répète. Les arbres gardent aussi plus de finesse, la place dans les pages d'images n'étant plus partagée entre des milliers de dessins.
- Fond en tuiles fines (Vellum) d'une scène complète limité à 64 px par case de 20 m : environ 1 600 tuiles au lieu de 33 500.

## 0.2.28

- **Atlas : formes du fichier des biomes respectées.** Les rivières peintes dans le fichier des biomes deviennent des tracés de rivière (avec leurs bras) quand on applique le fichier ; leurs pixels reprennent le biome des rives. Avant, un trait de rivière devenait dans la scène d'une case un lac large de plus d'un kilomètre.
- Plus de taches d'un autre sol dans le sol de fond : la scène montre seulement les biomes de la carte.
- **Scène complète** : nouveau bouton dans le panneau d'une case. Tout l'hexagone (grille de 20 m) rendu comme une battlemap : herbe au vent, vrais arbres, eau animée, lucioles. Plus long à créer et à charger ; la scène rapide reste disponible.

## 0.2.27

- **Atlas : supprimer un lieu.** Dans le panneau d'une case, une poubelle à côté de chaque lieu généré. Au choix : supprimer le lieu avec sa scène et sa carte, ou seulement le retirer de l'atlas. Une case sans lieu peut de nouveau en générer un.

## 0.2.26

- **Atlas : scènes de case plus naturelles.** Les forêts s'éclaircissent petit à petit vers les biomes voisins, sans marches d'escalier, avec des clairières ; dans les biomes clairsemés (plaine, lande, savane, bocage), les arbres poussent en bosquets. Tailles d'arbres plus variées. Les zones de biome ont des bords irréguliers, et le sol de fond a des taches d'un sol voisin.
- **Arbres vus de loin** : les couronnes se fondent en une canopée, avec un liseré sombre sur le seul contour de la forêt, une ombre d'un seul tenant et de grandes taches claires et sombres. L'image pèse aussi moins lourd (environ 1 Mo au lieu de 2 pour une forêt).

## 0.2.25

- **Atlas : chargement progressif des scènes de case.** La scène s'ouvre tout de suite avec un aperçu flou, puis l'image nette apparaît morceau par morceau, du centre vers les bords, en fondu.
- **Panneau de progression** : une grille de carrés, un par morceau de la carte, qui s'allument en vert à mesure qu'ils arrivent, avec un compteur (5 / 9) et une barre. Il s'affiche au chargement (« Chargement de la scène ») et à la création (« Enregistrement de la scène »), puis s'efface tout seul.

## 0.2.24

- **Atlas : scènes de case encore plus légères.** Nouveau réglage **Image d'une scène de case** : Légère (2048 px), Équilibrée (3072 px, par défaut) ou Nette (4096 px). Plus petite, l'image charge plus vite chez les joueurs. Compression un peu plus forte aussi.
- **Préchargement** : dès qu'une scène de case est créée, elle est préchargée chez tous les joueurs connectés. Quand tu l'actives, l'image est déjà chez eux.

## 0.2.23

- **Atlas : scènes de case qui chargent vite.** La scène d'une case entière tient maintenant dans une seule image de 4096 px au plus (au lieu de 8192), sans calques animés : arbres, herbe au vent, sols, eau et lucioles sont peints dans l'image. Les milliers d'arbres d'une forêt ne sont plus des objets à charger un par un ; pas non plus de tuiles fines Vellum ni de carte des hauteurs pour ces scènes.
- Le texte de l'aperçu de la case dit clairement qu'on crée **une seule scène** de tout l'hexagone, avec une grille de 20 m.

## 0.2.22

- **Atlas : Appliquer le fichier des biomes.** Une fois un fichier des biomes choisi, ce bouton peint toute la carte d'après ses couleurs, en un clic : pas de liste de couleurs, pas de tolérance, pas de lissage. Chaque couleur du fichier donne le biome dont la couleur de départ est la plus proche. Annuler revient en arrière.

## 0.2.21

- **Atlas : fichier des biomes.** Dans la détection, **Fichier des biomes → Choisir…** prend une image au même cadrage que ta carte, peinte d'une couleur par biome (choisie dans Foundry ou envoyée depuis ton ordinateur). **Détecter les biomes**, **Couleurs de l'image**, la pipette et **Rivières de l'image** la lisent à la place de ta carte, qui reste affichée. Ses couleurs ne sont pas lissées entre elles. **×** l'enlève. Le chemin du fichier est partagé avec les autres MJ (mets l'image au même chemin dans chaque monde).

## 0.2.20

- **Atlas : rivières de l'image.** Nouveau bouton dans la section Tracer : les rivières dessinées sur ta carte deviennent des tracés. Il garde les traits fins de la couleur de l'eau qui partent des terres et rejoignent la mer, un lac ou une autre rivière ; les taches, les traits isolés et ceux qui longent la côte sont écartés. Si tes rivières ont leur propre couleur, ajoute-la dans la détection avec le biome **Rivière** (pipette puis liste) : ces traits sont toujours pris. Refaire remplace les rivières détectées ; celles tracées à la main ou inventées restent.

## 0.2.19

- **Atlas : rivières et chemins automatiques.** Deux boutons dans la section Tracer :
  - **Rivières auto** invente des rivières : elles partent des montagnes (à défaut, des terres les plus loin de la côte) et descendent jusqu'à la mer ou un lac ; une rivière qui en croise une autre s'y jette.
  - **Chemins auto** relie les cases choisies (Maj+clic), sinon tous les lieux générés, par le chemin le moins pénible : jamais sur l'eau, en contournant montagnes, marais et jungle, et en suivant les chemins déjà faits.
  - Les refaire remplace les tracés automatiques ; ceux tracés à la main restent. Chaque tracé s'efface avec « Effacer un tracé » et passe dans les scènes des cases comme un tracé à la main.
- Les routes sont dessinées en rouge sur l'atlas, plus lisibles sur les terres brunes.

## 0.2.18

- **Atlas : Deviner les biomes.** Nouveau bouton dans la détection : chaque couleur de la liste reprend le biome deviné d'après sa teinte (mer, terres brunes, désert, montagnes, neige…). Il répare une liste où plusieurs couleurs ont reçu un mauvais biome (par exemple toutes en « Eau »).
- La **pipette** donne maintenant à la couleur cliquée son biome deviné, et non plus le biome choisi pour peindre.

## 0.2.17

- **Atlas : tracés et zones.** Nouvelle section **Tracer** : **Rivière** et **Route** se tracent point par point (clic pour un point, double-clic ou Entrée pour finir, Échap pour annuler), lissées en courbe. **Zone de biome** trace un polygone libre rempli du biome choisi, qui prime sur la peinture en dessous. **Effacer un tracé** retire la ligne ou la zone cliquée.
- Les rivières et routes tracées passent dans la **scène de la case** (rivière d'environ 30 m, route d'environ 8 m, coupées au bord de l'hexagone, sans arbres dessus) et dans les **lieux générés** (une rivière ou une route traverse la carte si le lieu est dessus). Les zones comptent comme du biome peint partout.
- Synchro à plusieurs : tracés et zones sont fusionnés un par un.

## 0.2.16

- **Atlas : couleurs de l'image.** Nouveau bouton dans la détection des biomes : il tire les couleurs principales de ta carte monde et devine le biome de chacune, puis tu corriges dans la liste. Les cartes peintes façon parchemin sont reconnues : mer vert-gris, terres brunes, désert, prairies olive, lac sombre, lave, montagnes et neige ; les traits d'encre et les ombres ne donnent aucun biome.

## 0.2.15

- **Atlas : scène d'une case entière.** Une case choisie montre l'aperçu de toute la case (hexagone aux couleurs des biomes) et son échelle. **Générer la scène de la case** en fait une scène Foundry en hexagone, à environ 250 cases dans sa largeur (5 km → 20 m par case ; la distance de la grille de la scène est réglée en mètres) : sols des biomes aux contours adoucis, eau et rivières, bosquets dans les forêts et quelques arbres dans les plaines. L'échelle suit la taille des cases de l'atlas ; **Refaire la scène de la case** la recalcule.
- **Atlas : plusieurs cases d'un coup.** Avec l'outil Choisir, **Maj+clic** (ou Maj+glisser) ajoute des cases à la sélection, Maj+clic sur une case choisie la retire. **Générer N cases** crée un lieu au centre de chacune, avec la progression affichée ; les cases qui ont déjà un lieu sont passées (sauf avec « Plusieurs lieux par case »), comme celles d'eau ou sans biome, qui restent sélectionnées.

## 0.2.14

- **Outil Agglomération** (touche **V**) : génère un **hameau** (5 à 9 maisons), un **village** (55 à 80 maisons) ou un **bourg** (120 à 170 maisons) à l'échelle des battlemaps (1 case = 1,5 m).
  - Le village tient dans un **ovale**, entouré si on le veut d'une **palissade** ou d'une **muraille** (bande de pierre, tours rondes, une porte sur chaque route ou ruelle qui la traverse).
  - Routes courbes depuis une place, **ruelles** en réseau à peu près en damier, maisons tournées vers la rue (vraies pièces : sol, murs, porte), mobilier en option.
  - Temple, auberge avec cuisine, forge, maison commune près de la place ; puits et étals ; potagers derrière une partie des maisons ; **arbres dans les cours**.
  - **Champs** en parcelles autour (blé, terre cultivée en rangs, prés), puis le biome au-delà, sans grands arbres collés aux maisons.
  - Réglages : type, taille, nombre de routes, enceinte, maisons en bois, pierre ou mélange, mobilier oui / non, biome. Générer remplace le contenu de la carte (Ctrl+Z pour revenir) et l'agrandit au besoin (jusqu'à 200 × 160 cases pour un bourg).
- **Ville** (nouveau type de l'outil Agglomération) : portage en JavaScript du générateur de villes de **watabou** ([TownGeneratorOS](https://github.com/watabou/TownGeneratorOS)). La ville se découpe en quartiers (artisans, marchands, patriciens, faubourgs, parcs…) autour d'une place du marché (fontaine ou statue, étals), avec cathédrale, parfois une citadelle, une **muraille** à tours et portes (ou une palissade, ou rien), des rues pavées, des centaines de maisons fermées avec porte, et des champs au-delà des murs. Le réglage Taille donne plus ou moins de quartiers ; la carte grandit jusqu'à 300 × 300 cases.
- **Licence** : Cadastre passe de MIT à **GPL-3.0**, la licence du code de watabou dont la ville est tirée. Merci à watabou.
- Cartes jusqu'à **300 × 300 cases** (450 m), au lieu de 120.
- Bibliothèque de géométrie (Clipper2) remplacée par le portage **clipper2-ts 3.0** : l'ancien pouvait tourner sans fin sur des cartes très chargées (grandes villes) et figer l'éditeur. Les opérations sur les zones sont aussi plus rapides.
- Plus rapide : la zone de semis d'un biome n'est plus recalculée plusieurs fois, et les murs d'une carte qui en a beaucoup sont réunis d'un coup (biome, remplissage d'une pièce).

## 0.2.13

- **Sols au vent** : les sols naturels bougent avec les mêmes rafales que l'herbe. Blé : épis qui ploient, vagues claires. Désert, sable, neige : de petits grains se détachent des crêtes des rides et voyagent doucement. Litière, aiguilles, jungle : le tapis frémit, une feuille glisse de temps en temps. Savane, lande : herbes sèches qui ploient, un peu de poussière ; terre, gravier, éboulis, grès : un peu de poussière. Boue : reflets d'humidité. Les dalles, planchers, pavés, roches et falaises ne bougent pas.
- Réglage par carte **Animation des sols naturels** (panneau Carte, Vent), 60 % par défaut ; dans Foundry, le niveau de chaque joueur (**Vent dans l'herbe et les sols**) s'applique aussi : Aucun les fige, Léger enlève grains, feuilles et reflets.
- De loin, la tuile d'un sol ne se répète plus visiblement (décalage différent par région, raccords flous, grandes variations de clarté) ; les petits détails s'effacent et ne sont plus calculés.
- **Falaises refaites** : la paroi n'est plus un sol en bandes mais un dessin qui suit son bord, comme vue d'en haut : strates parallèles au bord (plus sombres vers le pied), fissures qui descendent du plateau, stries d'érosion, liseré clair au bord du plateau, ombre portée sur le fond. Lumière fixe du nord-ouest, comme les sols et les rochers : une paroi tournée au soleil est claire, celle d'en face dans l'ombre. Bords déchiquetés tirés d'une graine : une falaise se dessine toujours pareil.
- **Canyons** : leurs deux parois utilisent ces falaises (grès rouge ou roche grise), le long d'un fond au contour adouci. Des blocs ont aussi roulé **jusqu'au milieu du fond**, plus rares que ceux du pied.
- **Outil Falaise** (touche **F**) : trace le pied à main levée ou à la plume ; la paroi monte du côté choisi jusqu'au plateau. Réglages : hauteur de la paroi (cases), côté du plateau, roche grise ou grès rouge, mur Foundry au pied (oui / non). Boutons pour retourner ou supprimer la dernière falaise tracée ; Ctrl+Z annule.
- Export : un **mur Foundry suit le pied** de chaque falaise (sauf si « Mur au pied » est sur Non) ; il n'est pas dessiné sur la carte.
- Rien ne pousse sur une paroi : les plantes d'un biome (appliqué ou peint) qui tomberaient dessus ou la déborderaient ne sont pas semées, et une falaise tracée ou retournée retire celles du biome qui se trouvent sur sa paroi (les objets posés à la main restent).
- **Marais** : plus de berge texturée ni de trait d'encre autour de l'eau. La vase s'assombrit vers l'eau et s'y fond ; l'eau animée devient transparente contre le bord et n'a plus de liseré clair. Les scènes déjà exportées gardent l'ancien bord de l'eau animée jusqu'à leur réexport.
- Léger : seule la partie d'une falaise qui touche la carte est dessinée (le contour d'un canyon court loin hors de la carte), en tracés compacts ; dans l'éditeur, les falaises ne sont redessinées que quand elles changent, pas à chaque coup de pinceau.

## 0.2.12

- Atlas, règles de couleur : bouton **Couleur** (une règle de plus pour le biome choisi) et **Couleurs de départ** (ajoute celles des biomes qui n'ont encore aucune règle, par exemple les nouveaux, sans toucher aux tiennes).

## 0.2.11

- **Trois nouveaux biomes**, à densités réelles, dans l'éditeur comme dans l'Atlas :
  - **Plaine, prairie** : l'herbe partout (elle ondule au vent), grands chênes isolés, buissons en bosquets, touffes d'herbe haute, taches de fleurs des champs d'une même espèce (coquelicots, bleuets, marguerites, boutons d'or, centaurées), rares rochers.
  - **Collines, lande** : nouveau sol de lande (tourbe, bruyère, herbe sèche, mousse), bruyère en nappes, ajoncs en fleurs, genévriers, affleurements rocheux, bouleaux et pins isolés.
  - **Montagne** : nouveau sol d'éboulis (gravier, dalles fissurées, lichens, herbe rase), blocs de toutes tailles, éboulis, pins rabougris, genévriers, fleurs alpines.
- **Quatre de plus** pour les cartes du monde :
  - **Haute montagne enneigée** : nouveau sol de neige (congères, sillons bleutés du vent), rochers enneigés de toutes tailles.
  - **Taïga enneigée** : épicéas sous la neige, arbustes nains roux, rochers enneigés, chablis.
  - **Désert** : nouveau sol de sable ridé par le vent, gravier ; buissons secs très espacés, herbe sèche, blocs, rares arbres morts.
  - **Savane** : nouveau sol de terre ocre et d'herbe sèche ; acacias en parasol, herbe sèche haute, buissons en bosquets.
- **Deux canyons** : un fond qui serpente d'un bord à l'autre de la carte entre deux parois à pic (une corniche au soleil, un à-pic dans l'ombre), le plateau au-dessus ; un **mur Foundry au pied de chaque paroi** (on ne l'escalade pas ; il n'est pas dessiné sur la carte).
  - **Canyon de grès** : plateau de grès rouge lité, parois rouges, fond de sable ; blocs de grès tombés au pied, herbe sèche et buissons secs au fond.
  - **Canyon rocheux** : plateau d'éboulis, parois grises fracturées, lit de torrent à sec (galets, gravier) ; blocs et éboulis au pied, genévriers et pins rabougris en haut.
- **Cinq paysages agricoles** : la carte découpée en parcelles (de biais, comme un vrai parcellaire), chacune cultivée dans son propre sens, séparées par des chemins de terre.
  - **Vignoble** : rangs de vigne (2,2 m entre les rangs, un pied par mètre), herbe entre les rangs, coquelicots au bord.
  - **Champs de lavande** : rangs de boules violettes sur une terre claire et caillouteuse.
  - **Champs de blé** : blé mûr dans les parcelles, bordures d'herbe avec coquelicots et bleuets.
  - **Verger** : pommiers en quinconce dans l'herbe.
  - **Bocage** : prés et champs enclos de haies vives (buissons serrés, un chêne de loin en loin), chemins creux entre deux haies.
- Nouvelles plantes : herbe haute, fleurs des champs, bruyère, ajonc, genévrier ; et des **rochers** (blocs anguleux, faces éclairées, fissures, lichens) et des **éboulis**.
- Petits buissons (myrtilles, bruyère, genévrier…) : ils ne virent plus au noir vus de loin (le trait d'encre noyait leurs minuscules feuilles).
- Atlas, **Rivière** : peinte comme un biome (pinceau fin). Un lieu généré sur une rivière, ou à moins d'un quart de case, est traversé par une rivière qui suit le sens de celle de la carte (méandres, 5 à 10 m de large, courant), entre des rives du biome voisin.
- Atlas : couleurs de départ des nouveaux biomes ; les règles de couleur gardent leur biome quand la liste des biomes change.
- Atlas, **détection lissée** : une carte dessinée est texturée (arbres, ombres, grain), la détection par pixel donnait une bouillie de points. Elle regarde maintenant la couleur moyenne sur un rayon réglable (**Lissage**, en km, une demi-case par défaut) puis retire les points isolés : des zones nettes.
- Atlas, **Tout effacer** : retire tous les biomes peints d'un coup (« Annuler » les remet).
- Atlas : les pastilles de couleur des règles s'affichent (elles étaient grises dans Foundry). Conseil affiché : prendre les couleurs de ta carte à la pipette, et mettre « Aucun » pour ce qui n'est pas un biome (plaines, montagnes, routes).

## 0.2.10

- Atlas, **Case entière** : un outil qui remplit toute la case cliquée (ou celles survolées en glissant) avec le biome choisi.
- Atlas, **détection au choix** : par couleur de pixel, ou par **moyenne de couleur de la case** (toute la case prend un seul biome).

## 0.2.9

- **Biomes peints librement**, au pinceau rond (rayon en km, son cercle suit la souris), au pot ou à la gomme, sur un calque posé sur l'image : une case peut mêler plusieurs biomes. **Détecter les biomes** lit les couleurs de l'image pixel par pixel. Choisir un biome reprend le pinceau.
- **Fluide avec une grille fine** (jusqu'à un million de cases) : la grille est dessinée en motif répété, plus case par case. Elle ne figeait plus la fenêtre au zoom.
- Changer la grille ne touche plus aux biomes peints.
- **Choisir un lieu** : clique n'importe où, puis **Générer un lieu ici** : la carte prend le biome peint à cet endroit (la fenêtre montre la part de chaque biome dans la case). Les lieux générés sont marqués d'un point doré là où tu les as placés.
- Synchro : biomes fusionnés pixel par pixel. Un atlas fait en 0.2.8 garde son image et sa grille, mais ses biomes sont à refaire (détection ou pinceau).

## 0.2.8

- **L'Atlas devient une grande fenêtre**, comme l'éditeur de cartes : on y voit la carte monde avant tout. **Nouvel atlas** : un nom, l'image (choisie ou envoyée depuis ton ordinateur), la forme de la grille. Dans la fenêtre : zoom à la molette, vue déplacée au clic droit ou à la molette enfoncée.
- **Grille réglée sur l'image** : mesurer une distance connue (barre d'échelle, deux villes) et dire combien de km elle fait ; taille d'une case en km ou en px ; décalage au clavier ou **à la souris**. Changer la grille garde les biomes peints (chaque case prend celui sous son centre).
- Peindre, pot, gomme, pipette, détection des couleurs, choisir une case et générer sa carte : comme avant, dans la fenêtre.
- La carte monde ne devient une scène Foundry que sur demande (**Créer la scène**, même image et même grille, pour la montrer aux joueurs).
- Les atlas sont rangés dans le dossier Cadastre (journal), plus dans une scène. Synchro : un atlas reçu d'un autre MJ est créé avec sa grille ; l'image doit être au même chemin dans ton monde, sinon « Changer l'image ». Les atlas faits sur une scène avec les versions précédentes ne sont pas repris.

## 0.2.7

- **Échelle réglée à la main** : un nouvel atlas ne demande plus que l’image, le nom et la grille. Dans la fenêtre Atlas, on clique les deux bouts d’une distance connue sur l’image (barre d’échelle, deux villes), on dit combien de km elle fait et la taille d’une case (par exemple 5 km) : la grille de la scène est refaite à cette échelle, en km.

## 0.2.6

- **Nouvel atlas sans scène préparée** : le bouton Atlas, hors d’une carte monde, demande l’image de référence (choisie ou envoyée depuis ton ordinateur), la largeur réelle de la carte, la taille d’une case et la grille. Il crée la scène à l’échelle, l’affiche et ouvre l’Atlas dessus. « Utiliser la scène affichée » garde l’ancien fonctionnement ; bouton « Nouvel atlas… » en haut de la fenêtre Atlas.

## 0.2.5

- **Fenêtre de synchronisation** (bouton Synchroniser) : toutes les cartes, ici et sur le serveur, avec leur état (à jour, modifiée ici, modifiée sur le serveur, conflit, retirée, pas partagée). Par carte : envoyer ou recevoir maintenant, garder la sienne ou prendre celle du serveur en cas de conflit, partager ou non, retirer du serveur. Liste des atlas partagés. **Tout synchroniser** fait ce que faisait le bouton avant.
- Relais : suppression d'un fichier (`DELETE`), pour « Retirer du serveur ». **Mettre à jour le relais** (`git pull` puis redémarrer le conteneur).
- Atlas : la fenêtre se ferme proprement (elle laissait une barre sur la scène, erreur « _tearDown is not a function »).

## 0.2.4

- **Synchro par un relais** : `server/cadastre-sync.mjs` (Node 18+, sans dépendance), par exemple sur un Arduino UNO Q derrière un tunnel Cloudflare. Les cartes restent dans le dépôt GitHub, mais seul le relais a le jeton GitHub : chaque MJ n'a qu'un jeton du relais. Sans dépôt, le relais range les fichiers lui-même. Réglage « ton serveur » dans le module.
- Relais : **page `/admin`** (avec `ADMIN_TOKEN`) pour créer, lister et révoquer les codes d'accès des MJ, rangés hachés.
- **Synchronisation entre mondes par un dépôt GitHub** : plusieurs MJ, chacun dans son monde Foundry, travaillent sur le même atlas et les mêmes cartes. Bouton **Synchroniser** dans la liste des cartes (reçoit puis envoie) ; dépôt, branche et dossier dans les réglages du module, jeton GitHub propre à chaque MJ (gardé dans son navigateur). Seules les données légères voyagent (atlas, cartes en JSON) : chaque MJ refait les scènes chez lui, à l'identique. Atlas fusionné case par case (chacun garde ce qu'il a peint, reçoit le reste), lieux générés additionnés ; une carte modifiée des deux côtés n'est jamais écrasée (conflit signalé). Un lieu reçu s'exporte en scène au premier clic.
- Atlas : **nom partagé** (le même dans tous les mondes qui partagent l'atlas) ; il donne les graines des cases, pour qu'une case donne la même carte partout.

## 0.2.3

- **Atlas** (bouton dans la liste des cartes) : sur la scène d'une carte monde, avec la grille réglée dans Foundry (hexagones ou carrés, par exemple 1 case = 5 km), on peint un biome par case — pinceau à rayon réglable, pot, gomme, annuler — ou on le détecte d'après les couleurs de l'image de fond (une règle couleur → biome par couleur, pipette, tolérance). « Choisir » une case puis « Générer » crée sa carte Cadastre et sa scène, avec une graine propre à la case ; option « plusieurs lieux par case ». Taille des cartes générées : réglage commun à tout l'atlas. Les cases générées portent un point doré et leurs scènes s'ouvrent depuis la fenêtre.

## 0.2.2

- **Nouveau biome : Jungle** (issue #29). Sol de jungle (terre rouge-brun, grandes feuilles coriaces, racines en surface, mousse). Fromagers géants à couronne en plateaux et contreforts, arbres de canopée à feuilles vernies dont un sur trois porte des **lianes**, palmiers, fougères arborescentes (crosses au cœur), bananiers aux feuilles déchirées, héliconias à bractées rouges et jaunes, hibiscus en fleurs, monsteras, chablis.
- **Arbres à taille réelle** (1 case = 1,5 m) : chêne et hêtre 10 cases de couronne, bouleau et pin 5,5, épicéa 4, saule 4,5, fromager 17… Les cartes enregistrées avant gardent leurs arbres à la taille qu'ils avaient. Le palmier est désormais généré comme les autres arbres.
- **Densités réelles, pour tous les biomes** : trouées de chablis autour d'un géant tombé ; arbres semés d'abord, des plus grands aux plus petits ; puis le sous-bois selon la lumière qui passe sous les couronnes (plantes de lumière dans les trouées, en lisière, au bord de l'eau ; plantes d'ombre sous les arbres), en taches. Réappliquer un biome pour en profiter.
- **Plantes plus réalistes** (sans toucher aux arbres) : champignons par espèce (cèpes, amanites, girolles, petits blancs) ; tronc couché avec son bout cassé, ses coussins de mousse et ses champignons en console ; chicot cassé par le vent (crête d'échardes, cœur pourri, lichens) ; genoux de cyprès en bosses de bois ; fougère en couronne de frondes arquées ; myrtilles vert vif ; massettes, joncs, nénuphars, buisson à baies retouchés ; bananier aux feuilles déchirées au hasard, bords séchés, vieilles feuilles et cigare au cœur ; héliconia à lames lancéolées ; monstera à feuilles en cœur fendues et trouées ; hibiscus aux vraies fleurs (pétales veinés, colonne d'étamines) et boutons.
- **Grain de matière** sur tout ce qui est généré (feuilles, bois, fleurs) et marbrures sur les grandes feuilles : fini les aplats lisses.
- **Couronnes qui s'effacent** : dans la scène, la couronne d'un grand arbre devient transparente au-dessus d'un jeton, comme un toit.
- **Bouton « Générer les courants »** (outil Eau, mode Courants) : pose des courants le long des chenaux de toute l'eau de la carte, peinte à la main ou non. Une eau qui sort de la carte par plusieurs endroits reçoit un courant principal d'une sortie à l'autre, et un affluent depuis chaque autre sortie ; un chenal fermé et allongé reçoit un courant d'un bout à l'autre ; un étang rond reste calme. Les tracés suivent le milieu des chenaux, à la vitesse du curseur. Régénérer remplace les courants générés ; ceux tracés à la main restent. **Retirer** enlève les courants générés.
- Le marais utilise la même génération : ses courants sont posés de façon plus sûre (il arrivait qu'aucun ne le soit).
- **Le bord de la carte ne bloque plus l'eau** : là où l'eau touche le bord de la carte, il n'y a plus de berge (ni bande de terre, ni liseré clair, ni écume) ; le courant y file sans buter ni ralentir, et le fond ne remonte pas.

## 0.2.1

- **Courants plus réalistes.** Les courants tracés ne poussent plus seulement l'eau autour de la flèche : l'eau s'écoule comme un vrai fluide dans toute l'étendue d'eau. Elle remplit le chenal et suit ses virages, accélère dans les passages étroits et ralentit dans les étangs (le même débit passe partout), se partage devant un îlot et file plus vite sur ses côtés, reste dormante dans les bras sans issue, et tourne en rond dans un étang fermé (courant le long de la flèche, retour le long des rives). Le bord de la carte laisse l'eau entrer et sortir.
- **Le marais génère ses courants** : un courant lent le long de chaque grand chenal, tous dans le même sens général, qui se rejoignent aux croisements. Ce sont des courants tracés ordinaires (outil Eau) : on peut les retoucher ou les effacer. Réappliquer ou retirer le biome les remplace.
- Demande un réexport des scènes pour voir les nouveaux courants.

## 0.2.0

- **Nouveau biome : Marais** (issue #19). Sol de vase olive et kaki (flaques, mousse, brins de paille, bulles), grands chenaux d'eau sombre vert-bleu qui se rejoignent et s'élargissent en étangs, îlots de vase, lentilles d'eau en paquets le long des berges.
- Plantes du marais, générées comme les arbres : roseaux à plumeau, massettes, joncs, nénuphars en fleurs (sur l'eau seulement), saules têtards.
- **Bois mort** : chicots aux racines nues, genoux de cyprès qui sortent de l'eau, troncs couchés avec leur galette de racines.
- **Ponts de planches procéduraux** jetés au-dessus des chenaux étroits, d'une rive à l'autre : planches grises inégales, de biais, quelques-unes manquantes ou cassées, longerons et pieux. Réappliquer le biome les remplace. Tout chemin peut devenir une passerelle : case « Planches (passerelle) » quand il est sélectionné.
- **Interaction** : les jetons écartent les petites plantes (roseaux, joncs, fougères…) en passant, qui se redressent ensuite.
- **Lucioles** au-dessus des marais, plus nombreuses quand le soleil baisse ou que la scène est sombre ; elles s'écartent des jetons. Avec **Ember** actif, l'export pose des émetteurs Ember « lucioles » à la place (marqués Cadastre, remplacés à chaque réexport). Réglage « Lucioles » pour les couper.
- **Demande un réexport** des cartes de marais pour les lucioles.

## 0.1.38

- **Les ombres des arbres bougent vraiment** : chaque morceau d'arbre (tronc, branches) porte maintenant sa propre ombre, décalée selon sa hauteur le long des rayons du soleil et tournée comme lui quand le vent le balance. Les ombres des branches bougent avec les branches, et suivent l'heure du soleil.
- Ombres plus nettes et ajourées (on voit la lumière passer entre les branches), peintes d'une seule couleur par le calque des ombres.
- Fonctionne aussi sur les scènes exportées depuis la 0.1.27, sans réexport (les ombres des objets et des murs demandent toujours un export en 0.1.37 ou plus).

## 0.1.37

- **Soleil qui tourne : ombres dynamiques.** Nouveau réglage **Heure du soleil** (5 h à 21 h), changeable en pleine partie : toutes les ombres tournent et s'allongent en direct, chez tous les joueurs. Le soleil se lève à l'est, passe au sud à midi (ombres courtes vers le haut de la carte), se couche à l'ouest ; à l'aube et au crépuscule, ombres longues et plus pâles. Macro : `game.modules.get("cadastre").api.setSunTime(18)`. Remplace le réglage « Hauteur du soleil ».
- **Ombres des arbres au vent** : l'ombre de chaque arbre (pied, tronc, couronne projetée selon sa hauteur) suit son balancement.
- **Ombres des objets et des murs** : elles ne sont plus seulement une petite ombre fixe dans l'image de fond ; une carte des hauteurs exportée avec la scène les projette selon le soleil. L'intérieur des pièces reste à l'abri du soleil.
- Toutes les ombres sont dans un même calque (sur l'herbe, sous les arbres), aplaties pour ne pas s'additionner, et gommées sur l'eau animée, qui se dessine elle-même à l'ombre (masque mis à jour quand le soleil change).
- Réglage « Intensité des ombres » : s'applique aussi aux objets et aux murs.
- **Demande un réexport des cartes.** Une scène exportée avant garde ses ombres d'arbres fixes, posées telles quelles.

## 0.1.36

- **Éditeur : l'herbe animée ne passe plus au-dessus des arbres.** L'aperçu du vent était dessiné par-dessus les chemins, objets, arbres et murs ; il est maintenant entre le sol (et l'eau) et eux, comme dans la scène.

## 0.1.35

- **Nouvelle interface de l'éditeur** : la carte occupe toute la fenêtre et les commandes flottent par-dessus, dans des panneaux sombres translucides aux bords arrondis.
  - En haut à gauche : le nom de la carte, sa taille, et un point orange quand il reste des modifications non enregistrées.
  - En haut : annuler, rétablir, et les pastilles Grille, Aimant, Eau animée, Vent (vertes quand elles sont actives).
  - En haut à droite : Carte (réglages de la carte : nom, taille, vent, eau, ouverts à la demande), Bibliothèque, Enregistrer, Exporter.
  - En bas au centre : les outils dans une barre ronde, l'outil actif en blanc avec son nom au-dessus.
  - À droite : les options de l'outil choisi, avec son aide en bas.
  - En bas : coordonnées sous le curseur, et zoom (−, pourcentage à l'échelle de la scène, +, voir toute la carte).
  - « Voir toute la carte » range la carte entre les panneaux. Fenêtre étroite : les pastilles ne gardent que leur icône.
  - Police Manrope (fournie avec le module, licence SIL OFL), accent vert menthe. Fenêtre plus grande par défaut (1400 × 860).

## 0.1.34

- **Éditeur : peindre de l'eau sous un arbre posé à la main le retire**, comme les plantes semées par un biome. Un arbre posé exprès dans l'eau (eau déjà là quand on le pose) reste, et les objets (rochers, barques…) restent toujours. Annulable comme toute retouche.

## 0.1.33

- **Les ombres des arbres agissent sur l'eau** : sur l'eau animée, l'ombre n'est plus une couche sombre posée par-dessus ; c'est l'eau qui se dessine à l'ombre. Sans soleil, elle perd ses taches de lumière, ses reflets du ciel et ses éclats, s'assombrit en bleuissant, et laisse mieux voir le fond. L'écume et les feuilles qui flottent s'assombrissent aussi. Suit le réglage « Intensité des ombres des arbres ». Avec l'animation de l'eau coupée, l'ombre reste posée sur l'eau du fond comme avant. Pas besoin de réexporter.

## 0.1.32

- **L'eau ne se fige plus sous les arbres** : l'eau animée était masquée sous la couronne des arbres générés (comme du temps où ils étaient peints dans l'image de fond) ; on voyait l'eau figée du fond sous les branches. Les arbres générés étant dans leur propre calque, au-dessus de l'eau, elle continue maintenant de bouger dessous. Demande un réexport de la carte.

## 0.1.31

- **Herbe plus belle vue de loin** : les brins animés ne s'affichent plus que de près. Sous environ 180 pixels d'écran par case, ils s'effacent en fondu (complètement sous 120) et laissent l'herbe figée de l'image de fond, la même, nette à tous les zooms avec Vellum : plus d'aspect moquette floue qui scintille, et l'affichage est plus léger. Ils reviennent en fondu en zoomant. Pas besoin de réexporter.

## 0.1.30

- **Ombres encore plus sombres** : silhouette plus opaque et teinte plus foncée ; l'intensité par défaut passe à « Marquée ». Demande un réexport de la carte.
- **Mode diagnostic** : la ligne « Arbres » signale une scène dont les ombres sont encore les anciennes, peintes dans l'image de fond (à réexporter), et les dalles d'ombres pas encore peintes.

## 0.1.29

- **Ombres plus sombres et plus nettes** : bord plus net, plus foncées, et teintées d'un bleu-vert très sombre au lieu du noir. Une ombre sur l'herbe au soleil est froide : elle se lit comme une ombre, plus comme un sol foncé. L'intensité par défaut passe à « Normale » (0,8). Demande un réexport de la carte.
- **Ombres vues de loin** : elles sont peintes une fois dans des dalles fixes, sans se chevaucher, avec des réductions lissées. Elles gardent leur force au dézoom, ne coûtent plus rien à chaque image (plus de filtre de transparence) et les images d'ombres de chaque arbre sont rendues à la carte graphique une fois les dalles peintes.
- **Mode diagnostic** :
  - le temps de chargement d'un calque est compté depuis le début de son propre chargement (avant, un calque rechargé en cours de partie, par exemple en activant le mode diagnostic, était compté depuis l'ouverture de la scène : « arbres 26 s ») ;
  - quand l'herbe ou l'eau ne sont pas animées, le panneau dit pourquoi (carte sans vent, réglage coupé, scène à réexporter) au lieu de ne rien afficher.

## 0.1.28

- **Ombres des arbres sous les brins d'herbe** : dans Foundry, le calque des ombres pouvait passer sous l'herbe animée ; les brins restaient alors clairs dans l'ombre. Les ombres sont maintenant dessinées avec les arbres, juste avant eux : elles assombrissent toujours l'herbe. Pas besoin de réexporter une scène exportée en 0.1.27.

## 0.1.27

- **Ombres des arbres bien visibles** : elles ne sont plus peintes dans l'image de fond, où l'herbe animée les recouvrait, mais posées dans la scène, sur l'herbe et sous les arbres. Deux ombres qui se croisent ne s'additionnent pas. Au dézoom, elles sont regroupées avec les forêts.
- **Réglage « Intensité des ombres des arbres »** (monde) : légère (comme avant), normale, marquée ou très marquée. Appliqué tout de suite, sans réexport.
- **Réglage « Hauteur du soleil »** (monde) : haut, moyen ou bas. Plus le soleil est bas, plus les ombres s'allongent et sortent de sous les couronnes. Pris en compte au prochain export (et dans l'aperçu de l'éditeur).
- Les scènes exportées avant gardent leurs ombres dans l'image de fond : réexporter la carte pour profiter des nouvelles ombres.

## 0.1.26

- **Mode diagnostic** (réglage client, anciennement « Compteur de performances ») : un panneau en haut à gauche qui dit ce qui coûte, pour viser juste quand quelque chose rame :
  - images par seconde, temps moyen et pire temps d'une image ;
  - **gels** du navigateur (tâches de plus de 50 ms), quel que soit le module responsable ;
  - temps de chargement de la scène, des arbres, de l'herbe et de l'eau ;
  - mémoire graphique totale, et la part de Cadastre (images des arbres, arbres affinés, forêts regroupées) ;
  - une ligne par calque : arbres à l'écran, morceaux, arbres affinés ; brins d'herbe ; particules d'eau ; temps de calcul.
- **Réexport partiel des tuiles** : Cadastre garde une empreinte de la carte à chaque export (un petit rendu de toute la carte). Au réexport, seules les tuiles des cases dont le dessin a changé sont redessinées et renvoyées : une retouche ne prend plus que quelques secondes. Le premier export, un changement de finesse ou de taille, ou une tuile perdue en route refont tout.
- **Forêts regroupées au dézoom** : quand une case fait moins de 26 pixels à l'écran, le vent ne se voit plus ; les arbres sont alors dessinés une fois, par zones de 8 × 8 cases, dans quelques images fixes (préparées petit à petit, sans à-coup), et reviennent en rezoomant. Une grande forêt vue de loin coûte presque rien à afficher.

## 0.1.25

- **Export en tuiles impossible** (« File … has a disallowed extension ".dzi" ») : Foundry refuse d'envoyer les fichiers `.dzi`. La description de la découpe est maintenant envoyée en `.xml` ; il faut **Vellum 0.4.5**, qui sait la lire.
- **Végétation sous l'eau** : la végétation semée par un biome (ou au pinceau Biome) disparaît quand on peint de l'eau, une rivière, une pièce, un chemin, un mur ou un sol nu par-dessus après coup. Les plantes posées à la main restent. Les cartes existantes sont corrigées à leur ouverture dans l'éditeur.

## 0.1.24

- **Fond net de près, avec Vellum** : le fond exporté est en plus découpé en tuiles fines (200, 300 ou 400 pixels par case, 300 par défaut ; réglage *Finesse du fond exporté*), au format des cartes géantes de Vellum. Vellum ne charge que les tuiles visibles, au niveau du zoom : le sol (feuilles mortes, aiguilles), les cailloux, les chemins restent nets de près, au lieu d'un agrandissement flou de l'image à 100 px/case.
  - Les sols peints sont redessinés aussi fins que les tuiles ; l'herbe, l'eau et les ombres des arbres suivent.
  - Changement de scène pas plus long : seul l'aperçu (aussi fin que le fond habituel) est chargé à l'ouverture ; les tuiles arrivent en zoomant.
  - Tuiles dans `worlds/<monde>/cadastre/tuiles/`, remplacées à chaque réexport de la carte. ≈ 50 ko par case de forêt à 300 px/case.
  - Sans Vellum, ou en finesse « Normal », le fond habituel est exporté.
- Les images des arbres sont préchargées avec la scène par **Précharger chez les joueurs** (Vellum 0.4.4).

## 0.1.23

- **Plus de gel d'une minute au zoom avec Vellum** : Vellum prenait chacun des milliers de morceaux d'arbres de la scène pour une image à agrandir, et les retraitait un par un à chaque zoom. Les calques de Cadastre (arbres, herbe, eau) sont maintenant marqués pour que Vellum les laisse de côté : Cadastre gère déjà lui-même leur netteté. Fonctionne avec toutes les versions de Vellum ; Vellum 0.4.3 reconnaît en plus officiellement ce marquage.

## 0.1.22

- **Plus de gel au zoom** : en zoomant, les arbres à l'écran étaient tous redessinés plus fins en même temps, puis envoyés d'un bloc à la carte graphique (plusieurs centaines de Mo pour une forêt) : l'affichage se figeait. Désormais :
  - la mémoire des arbres affinés est plafonnée (≈ 130 Mo), les plus gros arbres sont affinés un peu moins (2 048 px au plus) ;
  - deux arbres au plus sont redessinés à la fois, en commençant par le centre de l'écran ;
  - les images sont envoyées à la carte graphique par petites portions, image après image, et l'arbre n'est remplacé qu'une fois prêt ;
  - en dézoomant, la mémoire est rendue tout de suite ;
  - sans worker disponible, les arbres ne sont plus affinés dans la page (c'est ce qui la bloquait) : ils gardent les images de la scène.
- **Arbres lissés au dézoom** : les images des arbres de la scène ont des versions réduites (mipmaps) et un filtrage anisotrope, les feuilles ne scintillent plus en mouvement ; les morceaux sont plus espacés dans les pages d'images pour que leurs bords ne se mélangent pas.
  - Pour en profiter sur une scène existante : la réexporter.

## 0.1.21

- **Beaucoup plus rapide** (éditeur, export, scène), surtout avec un biome sur toute la carte :
  - **Sous-bois en variantes** : fougères, myrtilles, buissons, souches et champignons existent en quelques variantes par plante (graine et taille), dessinées une seule fois et réutilisées, tournées au hasard à l'affichage. Sur une forêt de 80 × 60 cases (≈ 1 100 plantes), il ne reste que ≈ 360 dessins à faire au lieu de 1 100 ; les arbres, eux, restent tous uniques.
  - **Export** : les plantes identiques sont dessinées une fois et partagent leurs images dans la scène (envoi plus léger).
  - **Plus de calculs en parallèle** : jusqu'à 7 workers selon le processeur (4 avant).
  - **Scène** : moins de morceaux par arbre (chêne et hêtre ≈ 20, bouleau ≈ 50, sapins un par étage) ; le sous-bois est d'un seul tenant (immobile, trop petit pour qu'un balancement se voie) ; les arbres trop petits à l'écran ne sont pas animés.
  - **Chargement des scènes** : les images des arbres tiennent dans un budget de 4 pages au plus (elles pouvaient en faire une trentaine avec une grande forêt, que chaque joueur devait charger et envoyer à sa carte graphique). Une grande forêt est donc envoyée un peu moins fine ; quand on zoome, les arbres à l'écran se redessinent plus fins comme avant. Les données de la scène sont aussi bien plus compactes (les plantes identiques partagent leur description).
  - **Herbe** : elle n'est plus trouée sous chaque arbre généré (ils sont dessinés par-dessus) ; éditeur et export bien plus rapides sur les cartes boisées.
  - Pour en profiter sur une carte existante : réappliquer son biome (outil Biome), puis réexporter.

## 0.1.20

- **Nouveau vent dans les arbres** : l'arbre n'est plus une image que le vent déforme (les feuilles s'étiraient et la couronne ondulait comme de la gelée). Il est découpé en morceaux rigides : le tronc et les grosses branches d'un côté, chaque branche avec ses rameaux et ses feuilles de l'autre. Chaque branche pivote autour de son point d'attache, comme du bois : rien n'est déformé, chaque feuille garde sa forme.
  - Une branche de travers au vent est poussée sous le vent ; une branche dans l'axe du vent bouge à peine.
  - Chaque branche a du poids : elle suit la rafale avec un peu de retard, la dépasse légèrement et revient, et balance à son propre rythme (lent pour les grosses, plus vif pour les petites).
  - Le sapin plie d'un bloc : ses étages glissent sous le vent, d'autant plus qu'ils sont hauts.
  - Toujours le même vent que l'herbe, à la même horloge ; toujours nets à tous les zooms. Les scènes déjà exportées gardent leurs arbres, immobiles, jusqu'à leur prochain export.
- **Correctif** : « Export impossible : Cannot read properties of null (reading 'map') ». L'export était bien fait (la scène était à jour), mais si la fenêtre de l'éditeur avait été fermée pendant l'export (qui peut être long avec beaucoup d'arbres), l'enregistrement du lien vers la scène échouait à la fin. Il est maintenant enregistré même fenêtre fermée, sans toucher au reste de la carte.

## 0.1.19

- **Outil Biome** (touche B) : on choisit un biome et on clique **Appliquer à toute la carte**. Son sol devient le fond de toute la carte (sous les sols peints) et sa végétation est semée partout où elle peut pousser, espacée naturellement : arbres, sous-bois, souches, champignons. Rien ne pousse dans l'eau, les pièces, les chemins, contre les murs ni sur les sols construits, les plages et la roche. Les petites plantes restent sous les arbres (dans l'éditeur comme dans la scène). Un curseur règle la densité.
  - Réappliquer le biome (après avoir tracé de l'eau, des chemins ou des pièces) ressème sa végétation ; changer de biome remplace ses plantes ; **Retirer** enlève le biome et ses plantes. Les plantes posées à la main restent toujours, et celles du biome restent des objets retouchables.
  - Glisser sur la carte peint aussi le biome sur une seule zone.
- **Forêt de feuillus** : sol de litière, chênes, hêtres et bouleaux, buissons, fougères, souches, champignons.
- **Forêt de conifères** : sol d'aiguilles et de mousse, sapins et épicéas, myrtilles, fougères, souches, champignons.
- **Nouvelles plantes** (aussi dans l'outil Arbres) : hêtre (couronne dense, écorce lisse et grise), épicéa (sombre, branches qui retombent), myrtilles (baies bleues), fougère (frondes en arceau), souche (cernes, mousse, racines ; immobile au vent), champignons (cèpes ou amanites ; immobiles).
- Aperçus des arbres dans l'éditeur plus rapides à calculer.
- **Nouveaux sols peints élément par élément**, à taille réelle :
  - **Litière de forêt** : terre humide, trois couches de feuilles mortes (chêne, hêtre, bouleau ; les plus anciennes brunies et rongées), clairières de terre nue, brindilles, écorce, glands, faînes, cailloux, tapis de mousse, pousses et anémones des bois.
  - **Aiguilles et mousse** : tapis d'aiguilles doux, coussins de mousse, pommes de pin et d'épicéa, brindilles, cailloux, lichens, pousses de myrtille.
  - Chaque sol est une grande tuile (8 × 8 cases) qui se raccorde sur ses bords, calculée en arrière-plan à la première utilisation ; en attendant, un motif simple s'affiche.

## 0.1.18

- **Arbres nets dans la scène** : ils étaient dessinés à la résolution de l'image de fond (100 px par case) et devenaient flous dès qu'on zoomait. Ils sont maintenant envoyés avec 2,5 fois cette finesse (250 px par case pour une grille de 100 px). La carte du vent, qui est lisse, est gardée à demi-résolution pour ne pas alourdir la scène.
- **Nets à tous les zooms, comme avec Vellum** : quand on zoome plus loin, les arbres à l'écran sont redessinés plus fins en arrière-plan (jusqu'à 560 px par case), à partir de leur graine, puis remplacés au vol ; l'arbre est le même, feuille pour feuille. En dézoomant, ils reprennent leur image d'origine. Seize arbres au plus sont gardés affinés à la fois.
- **Moitié moins de feuilles, même image** : les feuilles recouvertes par au moins deux épaisseurs d'autres feuilles (invisibles de dessus, même quand le vent bouge celles du dessus) ne sont plus dessinées. Chêne −46 %, bouleau −58 %, buisson −42 % ; moins de 0,2 % des pixels changent, à peine. Arbres calculés plus vite dans l'éditeur et à l'export.
- Les scènes exportées en 0.1.17 sont à réexporter.

## 0.1.17

- **Arbres générés** : chêne, bouleau, sapin et buisson sont maintenant calculés branche par branche et feuille par feuille, comme de vrais arbres vus de dessus.
  - Squelette en 3D : tronc et contreforts, charpentières tout autour, branches qui serpentent, s'affinent et se partagent l'épaisseur à chaque fourche, branches latérales le long des autres ; sapin en étages, avec rameaux sur trois niveaux.
  - Feuilles à leur taille réelle (chêne 11 cm, bouleau 6 cm, aiguille de pin 8 cm) et en quantité réelle (des dizaines de milliers par arbre), chacune accrochée à un rameau ; feuille de chêne lobée, de bouleau dentée, aiguilles en touffes.
  - Écorce selon l'essence (crevasses du chêne, bouleau blanc marqué de noir, plaques du pin), lumière en haut à gauche, ombre portée au sol.
  - Nouvelle essence : **bouleau**. Le palmier garde son ancien dessin. Les arbres déjà posés sur les cartes prennent le nouveau rendu.
- **Les arbres bougent avec le vent**, dans la scène : la couronne se couche un peu sous le vent et balance, chaque grosse branche à son rythme, les feuilles frémissent, et le sapin plie d'un bloc. C'est **le même vent que l'herbe**, à la même horloge : une rafale qui couche l'herbe passe dans l'arbre au même moment. Avec l'effet du vent coupé, les arbres restent visibles, immobiles.
- Dans l'éditeur, chaque arbre est calculé en arrière-plan ; sa silhouette s'affiche le temps du calcul.
- À l'export, les arbres ne sont plus dans l'image de fond (seule leur ombre y reste) : ils sont envoyés avec la scène en pages d'images, que les joueurs n'ont pas à recalculer. L'export affiche sa progression. Une scène exportée avant la 0.1.17 garde ses anciens arbres tant qu'elle n'est pas réexportée.

## 0.1.16

- **Îles** : le courant contourne enfin les îles (trous dans l'eau). Il s'écrase devant en blanchissant, se partage de chaque côté, file plus vite le long des flancs et reste plus lent à l'abri, derrière. Plus généralement, l'eau ne traverse plus une berge : contre une rive en travers du courant, elle glisse le long du bord.

## 0.1.15

- **Outil Eau** (touche W) : toute l'eau se place avec un seul outil, en trois modes.
  - **Étendue** : pinceau, remplissage d'une zone close, forme (rectangle, ellipse, plume), tracé de rivière à main levée et gomme. Un lac, une mer et les rivières qui s'y jettent forment une seule eau. La gomme ne touche qu'à l'eau : elle efface l'eau peinte et coupe les rivières.
  - **Profondeur et type** : un pinceau creuse ou remonte le fond (Alt : l'inverse), ou rend la profondeur automatique ; une carte de couleurs montre la profondeur pendant qu'on peint. Le type d'eau se peint par zones (claire, profonde, boueuse, et la nouvelle eau tropicale) et les zones se fondent à leur limite ; ailleurs, l'eau garde le type par défaut de la carte. Peu profond : eau plus claire, courant plus vif, et les vagues montent plus loin sur une plage.
  - **Courants** : on trace des flèches dans le sens du courant, n'importe où sur l'eau ; il se répartit entre les traits et s'éteint contre les berges. Un pinceau d'eau calme coupe le courant sur une zone. Un clic sur une rivière règle son courant (sens, vitesse, largeur). Les flèches ne s'affichent qu'avec l'outil.
- **Jonctions des cours d'eau** :
  - À son embouchure, une rivière continue en jet dans le lac ou la mer, qui s'élargit et ralentit, au lieu de s'arrêter net au bout de son tracé.
  - À la sortie d'un lac, l'eau converge vers l'entrée de la rivière.
  - Le courant ne ralentit plus contre le bord d'une rivière là où ce bord s'ouvre sur d'autre eau : seulement contre une vraie berge.
  - Aux confluences, les courants se mêlent en douceur, sans saut de direction, et la rivière qui reçoit plus d'eau qu'elle n'en porte accélère (sa vitesse réglée sert de minimum).
- L'outil Chemin et les palettes de sol ne proposent plus l'eau : tout passe par l'outil Eau. Les cartes existantes n'ont rien à changer (eau peinte, rivières et type d'eau sont repris tels quels).

## 0.1.14

- **Herbe : rendu** (réglage du module, propre à chaque joueur) : « Optimisé » (par défaut) ou « Comme en 0.1.8 », l'herbe d'avant les optimisations, gardée telle quelle (brins en rectangles, vent calculé pour chaque brin, tous les brins dessinés même de loin). Plus lourd. Le choix vaut pour la scène, pour l'éditeur (à rouvrir) et pour l'image exportée.

## 0.1.13

- **Correctif important : l'eau et l'herbe s'animent enfin dans les scènes.** Sous Foundry v13 et v14, l'entrée « Bibliothèque » des réglages du module était refusée au démarrage, ce qui empêchait aussi d'enregistrer les réglages de l'eau et du vent : aucune animation dans les scènes exportées, et pas de section Cadastre dans les réglages du jeu. Chaque partie s'enregistre maintenant à part, et l'entrée de la bibliothèque est acceptée.

## 0.1.12

- **Plages, eau plus naturelle** :
  - L'écume n'est plus alignée en rangées perpendiculaires au rivage, et ses bulles sont plus fines.
  - Plus de bande d'eau terne au bord : l'eau peu profonde laisse voir le sable mouillé, de la même teinte de part et d'autre du rivage, et les reflets reviennent dès qu'elle s'approfondit un peu.
  - L'effet de la côte s'éteint en douceur dans l'eau, sans bord net.
  - Au bout d'une plage, là où l'herbe reprend, l'eau ne déborde plus sur l'herbe.
  - Plus de trait sombre le long du rivage d'une plage ou d'une falaise.

## 0.1.11

- **Plages et falaises** : deux nouveaux sols, **sable** et **roche**. Là où l'eau les borde, la côte s'anime d'elle-même, sans rien tracer de plus :
  - **Plage** : l'eau monte sur le sable puis se retire au rythme des vagues, sans déferler. L'écume ne vient qu'avec chaque vague. Le sable reste mouillé jusqu'où montent les vagues, sèche un peu, et la vague suivante le remouille. Au bord, l'eau n'est qu'une mince pellicule transparente, sans reflets ; ils apparaissent plus au large. La surface monte et redescend avec l'eau.
  - **Falaise** : une paroi de roche vue du dessus, fissurée, mouillée et couverte d'algues en bas. À chaque vague, des gerbes partent du pied, montent le long de la paroi et retombent en écume qui repart vers le large ; une dentelle d'écume s'étale puis se défait. Les gerbes éclatent par paquets, plus fortes là où la paroi fait face aux vagues. Les objets posés dans l'eau près d'une côte ont aussi leur gerbe.
  - Les vagues avancent à leur vitesse réelle (environ 6 m/s près du bord, soit 4 cases par seconde) : ce qui avance le plus en mer est touché en premier. Elles viennent du large, déduit de l'orientation des côtes.
  - Les berges des rivières et les rives d'herbe, de terre ou de pavés ne changent pas.
- **Réglages de l'eau** : force des vagues (0 : mer calme), secondes entre deux vagues, hauteur des gerbes.
- Sur une côte de sable ou de roche, l'eau peinte n'a plus de berge de terre ni de trait d'encre : c'est la vague qui fait le bord.

## 0.1.10

- **Eau plus légère, même rendu** :
  - Le fond de l'eau (sable, galets, ombre des rochers) est calculé une seule fois, à la finesse de l'image de la scène ; à chaque image, la surface n'ajoute que ce qui bouge.
  - La surface n'est dessinée que sur les morceaux de carte qui contiennent de l'eau.
  - Les calculs de vitesse de l'eau ne créent plus d'objets temporaires : plus de petits à-coups réguliers.
  - Chaque particule ne regarde que les rochers proches ; les tourbillons d'un rocher sont calculés une fois par image, et non pour chaque particule.
  - Hors de l'écran, ou trop petites pour être vues de loin, les particules sont simulées quatre fois moins souvent.
  - De loin, moins de points d'écume, en fondu, et les éclats trop fins pour l'écran s'effacent (ils scintillaient).
  - Sur une grande rivière (8 500 particules, 12 rochers), le calcul par image passe de 45 ms à 11 ms quand un tiers de la rivière est à l'écran, et à 25 ms quand elle y est entière.
- **Éditeur** : l'eau est calculée en arrière-plan, et seulement quand une retouche la touche ; peindre ailleurs ou changer les reflets ne remet plus l'écume à zéro.
- **Pause** : rien n'est calculé quand l'eau n'est pas à l'écran ou que l'onglet est caché.
- Le compteur de performances couvre maintenant l'herbe et l'eau.

## 0.1.9

- **Herbe plus légère, même rendu** :
  - Ce qui ne bouge jamais dans un brin (écart au vent, angle, longueur, teinte) est calculé une fois pour toutes. Chaque brin tient en 8 octets.
  - Le vent est calculé une fois par image sur une petite grille, que les brins lisent.
  - Les jetons ne sont testés que dans les morceaux de prairie qu'ils touchent.
  - Un brin est un triangle et non plus un rectangle.
- **Rien n'est dessiné pour rien** : sans vent ni jetons, la scène garde simplement l'herbe de son image de fond ; l'éditeur ne dessine pas quand l'onglet est caché ou que rien ne bouge.
- **Éditeur** : les brins sont calculés en arrière-plan, et seuls les morceaux touchés par une retouche sont recalculés, sans à-coup en peignant.
- **Vue de loin** : les brins en trop disparaissent en fondu, sans saut quand on zoome.
- **Compteur de l'herbe** (réglage du module, par joueur) : nombre de brins dessinés et temps par image, pour mesurer.
- L'eau ne déborde plus de la carte quand une rivière en sort.

## 0.1.8

- **Eau vivante** : l'eau est dessinée par la carte graphique, avec un fond de sable et de galets vu à travers l'eau, des reflets de lumière qui ondulent et suivent le courant, des éclats de soleil et un liseré d'écume contre la berge. Trois textures : claire, profonde, boueuse.
- **Courant réaliste** : rapide au milieu d'une rivière, presque nul contre les berges, déporté vers la rive extérieure dans les virages.
- **Obstacles** : un objet posé dans une rivière fait obstacle. L'eau s'écrase devant, passe de chaque côté, tourbillonne derrière, reste hachée en aval, avec des rides en V.
- **Écume et feuilles** portées par le courant ; traits du courant en option.
- Réglages par carte dans le panneau Carte (Eau) ; réglage par joueur dans Foundry (Eau vivante : aucune, surface, complète).
- L'image exportée contient la même eau, figée, sous les chemins, objets et murs.
- Remplace les filets de courant : réexporter les scènes créées avant cette version.

## 0.1.7

- **Nouvelle herbe** : une grille très serrée de brins, de simples traits dessinés par la carte graphique (des centaines de milliers sans ralentir). Le vent les couche dans sa direction, chacun avec un léger écart pour cacher le sol, et des vagues parcourent la prairie : houle régulière, rafales qui avancent, ou les deux.
- Réglages par carte dans le panneau Carte : direction (au degré), force, forme et vitesse des vagues, espacement, longueur et angle des brins, désordre de la grille.
- L'éditeur montre toujours cette herbe ; le bouton vent l'anime. L'image de la scène exportée contient la même herbe, figée.
- Dans Foundry : niveaux Aucun (herbe figée), Léger, Brins animés, Complet (l'herbe s'écarte au passage des jetons et se redresse derrière eux). Vus de loin, les brins sont moins nombreux et plus larges.
- Réexporter les scènes créées avant cette version pour avoir la nouvelle herbe.

## 0.1.6

- **Herbe en brins** : le sol herbe est un tapis serré de brins peignés, qui penchent tous à peu près du même côté, sur de grandes nappes de couleur douces ; y compris dans l'image de la scène.
- **Vent** : les touffes laissent place à des dizaines de brins animés par case, de la même palette que le sol, qui se couchent ensemble sous les rafales et s'écartent autour des jetons. Réglage « Brins animés par case » (0 à 120) dans le panneau Carte.

## 0.1.5

- **Vent dans l'herbe**, vu de dessus : des rafales avancent dans le sens du vent et l'herbe se couche sur leur passage. Direction, force, rafales et densité des touffes réglables par carte (panneau Carte de l'éditeur).
- Trois niveaux au choix de chaque joueur dans Foundry : ondulation (vagues de lumière), touffes qui se couchent, complet (l'herbe s'écarte au passage des jetons).
- Aperçu animé dans l'éditeur ; la souris y écarte l'herbe comme un jeton.
- Les touffes évitent l'eau et ses berges, les chemins, les pièces, les murs et tout ce qui est posé sur l'herbe.

## 0.1.4

- **Courant des rivières** : une rivière tracée avec l'outil Chemin et le sol « eau » a des filets de courant qui glissent dans le sens du tracé, plus vite au milieu. Sens, vitesse ou eau calme réglables par rivière.
- Dans Foundry, le courant est animé sur la scène exportée, au-dessus du fond et sous les jetons ; réglage par joueur pour le couper.
- Dans l'éditeur, le courant est animé ; bouton pour le mettre en pause.

## 0.1.3

- **Style peint** : l'herbe et la terre sont peintes (bruit fractal, sans répétition visible), avec touches de couleur.
- **Eau** : eau profonde au centre, claire le long des rives, fond de galets, reflet sur le bord, berge de terre irrégulière cerclée d'encre. Eau peinte au pinceau et rivières tracées avec l'outil Chemin (sol « eau ») ne forment qu'une seule eau.
- **Arbres procéduraux** (outil Arbres, touche 0) : feuillu, palmier, conifère, buisson, ou un mélange. Clic pour un arbre, glisser pour en semer ; chaque arbre est unique et se retouche comme un objet.

## 0.1.2

- Outil **Chemin** (touche 9) : une courbe à la plume ou à main levée devient une bande de sol (route, quai, rivière), avec une bordure optionnelle de chaque côté. Largeur, sol et bordure réglables, puis modifiables sur le chemin sélectionné ; points et poignées retouchables comme un mur ; la gomme coupe les chemins.
- **Poignées de transformation** sur l'objet sélectionné : coins pour l'échelle, rond pour la rotation (par 15°, Alt : libre).
- Les raccourcis existants ne changent pas.

## 0.1.1

- Outil **Remplir une pièce** (touche 3) : un clic pose le sol jusqu'aux murs, portes fermées comprises ; dehors, il remplit tout ce qui n'est pas enclos. Aperçu de la zone au survol. Un petit écart entre une cloison et un mur compte comme fermé.
- Les murs tracés s'accrochent aux murs voisins, plus seulement à leurs nœuds.
- Raccourcis des outils renumérotés de 1 à 8.

## 0.1.0

Première version : un éditeur de cartes vectoriel, sans grille imposée.

- Liste des cartes (bouton **Cadastre** dans l'onglet Scènes) : nouvelle carte, ouvrir, dupliquer, supprimer. Cartes rangées en entrées de journal dans un dossier **Cadastre**.
- Éditeur dans sa propre fenêtre, en courbes et zones libres : pinceau de sol à main levée, formes (rectangle, ellipse, plume) en sol seul ou en pièce, murs à la plume ou à main levée, portes et portes secrètes sur n'importe quel mur, objets à angle et échelle libres, gomme.
- Retouche : sélection, déplacement, nœuds et poignées de Bézier, ajout de nœud sans déformer la courbe, coin ↔ courbe, duplication. Aimant à la grille et aux nœuds voisins, optionnel.
- Pièces qui se chevauchent fusionnées ; un mur coupé garde ses vraies courbes.
- Six sols et huit objets dessinés en vectoriel ; transitions fondues entre sols naturels.
- Export en scène : image WebP, scène sans marge à la taille de la carte, grille réglée, murs natifs (courbes suivies par des segments, portes et portes secrètes, ces dernières invisibles sur l'image). Mise à jour d'une scène déjà exportée en gardant ce qui a été ajouté à la main.
- Bibliothèque d'assets : images de l'extérieur (packs, fichiers du MJ) utilisées comme objets ou comme textures de sol. Ajout d'un fichier, d'un dossier entier (sous-dossiers en étiquettes) ou par téléversement ; type et taille devinés à l'import, modifiables ensuite ; recherche, filtres, export et import de la liste en JSON.
- Éditeur : assets de la bibliothèque dans les palettes de sols et d'objets, avec recherche. Les cartes gardent une copie des assets qu'elles utilisent.
- Export : images d'assets intégrées au rendu de la scène ; une image introuvable est signalée.
