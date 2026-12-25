# Cadastre

**Foundry VTT v14** : un éditeur de cartes dans Foundry, de la pièce au monde.

Le cadastre, c'est le plan qui découpe le terrain, de la parcelle au territoire. Cadastre fait la même chose dans Foundry : tu peins les sols à main levée, tu traces pièces et murs en courbes libres, tu poses portes et mobilier, et la carte devient une scène prête à jouer, avec ses murs déjà posés.

Un module de l'atelier [Quill & Seal](https://github.com/quill-and-seal).

> **État : 0.1.** Éditeur vectoriel libre : zones de sol, pièces, murs courbes, portes, objets, export en scène avec murs natifs. La suite est dans [ROADMAP.md](ROADMAP.md).

## Installation

Dans Foundry, **Modules complémentaires → Installer un module**, puis colle ce lien de manifeste :

```
https://github.com/quill-and-seal/Cadastre/releases/latest/download/module.json
```

Active ensuite le module dans ton monde. Il fonctionne seul. [Palisade](https://github.com/quill-and-seal/Palisade) et [Vellum](https://github.com/quill-and-seal/Vellum) sont recommandés : Cadastre s'appuiera sur eux à partir de la 0.2.

## Ouvrir l'éditeur

Dans l'onglet **Scènes**, le bouton **Cadastre** (MJ seulement) ouvre la liste des cartes : nouvelle carte, ouvrir, dupliquer, supprimer. Chaque carte s'ouvre dans sa propre fenêtre, redimensionnable, à côté de la scène en cours.

Les cartes sont rangées comme des entrées de journal dans un dossier **Cadastre**, invisibles des joueurs. Elles voyagent donc avec le monde et peuvent aller dans un compendium.

## Dessiner librement

Rien n'est calé sur la grille. Elle reste affichée comme repère, et l'aimant (bouton aimant, **Ctrl** pour l'inverser le temps d'un geste) cale les points à la demi-case quand tu le veux. Les extrémités de murs s'accrochent aussi aux nœuds et aux murs voisins : une cloison tracée jusqu'à un mur ferme bien sa pièce.

La façon la plus rapide de bâtir : pose l'emprise du bâtiment avec des **formes** en mode pièce (les rectangles qui se touchent fusionnent), trace les **cloisons** au mur, puis **remplis** chaque pièce d'un clic avec son sol. Finis avec les portes, le mobilier et le terrain autour.

| Outil | Touche | Ce qu'il fait |
|---|---|---|
| Sélection | 1 | Clic pour choisir un mur, un chemin, une porte ou un objet, glisser pour le déplacer. Un objet sélectionné a des poignées : les coins pour l'échelle, le rond au-dessus pour le faire tourner (par 15°, **Alt** pour une rotation libre). Un mur sélectionné montre ses nœuds et poignées : glisse-les pour le déformer (**Alt** : poignées indépendantes). Double-clic sur un nœud : coin ↔ courbe. Double-clic sur le mur : nouveau nœud, sans changer la forme. **Suppr** efface, **Ctrl+D** duplique. |
| Pinceau de sol | 2 | Peint une zone à main levée. Le nouveau sol remplace les autres là où il passe. **Alt** : efface le sol. `[` et `]` changent la taille. |
| Remplir une pièce | 3 | Clic dans une pièce : le sol est posé jusqu'aux murs, portes fermées comprises. Clic dehors : tout ce qui n'est pas enclos (pratique pour l'herbe autour d'un bâtiment). Le survol montre la zone avant de cliquer. |
| Forme | 4 | Rectangle, ellipse (**Maj** : carré, cercle) ou plume. Crée une **pièce** (sol + mur tout autour) ou **le sol seul**. Deux pièces qui se chevauchent n'en font qu'une : les murs à l'intérieur disparaissent, les courbes restent des courbes. |
| Chemin | 9 | Route, quai, rivière : une courbe tracée à la plume ou à main levée devient une bande de sol, avec une bordure optionnelle de chaque côté (un quai pavé bordé de planches, un chemin de terre sans bord). Largeur, sol et bordure se règlent dans le panneau, puis sur le chemin sélectionné. Avec la sélection, ses points et poignées se déplacent comme ceux d'un mur. |
| Falaise | F | Trace le **pied** d'une falaise, à main levée ou à la plume : la paroi monte du côté choisi (« Plateau ») sur la hauteur réglée, en grès rouge ou en roche grise, éclairée du nord-ouest. Un mur Foundry suit le pied à l'export (désactivable). « Retourner la dernière » change de côté, « Supprimer la dernière » l'enlève. |
| Mur | 5 | **Plume** : clic pour un coin, clic-glisser pour une courbe, **Entrée** ou double-clic pour finir, clic sur le premier point pour fermer. **Main levée** : le tracé est lissé en courbe retouchable. |
| Porte | 6 | Clic sur un mur, droit ou courbe : porte, ou porte secrète, de la largeur choisie. Avec la sélection, une porte glisse le long de son mur. |
| Objet | 7 | Tonneau, caisse, coffre, table, chaise, lit, pilier, escalier. Angle et échelle libres : **R** et **Maj+R** tournent de 15°. |
| Arbres | 0 | Arbres générés branche par branche et feuille par feuille : chêne, hêtre, bouleau, sapin, épicéa, buisson, myrtilles, fougère, souche, champignons, palmier, ou un mélange. Clic : un arbre ; glisser : sème des arbres dans la zone du pinceau, espacés selon la densité. Chaque arbre est unique (graine) et devient un objet : sélection, déplacement, rotation, taille. Dans la scène, ils bougent avec le vent de l'herbe. |
| Biome | B | Fait de toute la carte un biome : son sol en fond et sa végétation semée partout où elle peut pousser ; glisser le peint sur une seule zone (voir **Biomes**). |
| Gomme | 8 | Efface en glissant : tout, ou seulement les sols, les murs ou les objets. Un mur gommé est coupé proprement. |

Navigation : clic droit, molette enfoncée ou **Espace** + clic pour déplacer la vue, molette pour zoomer. **Échap** annule le tracé en cours. **Ctrl+Z** / **Ctrl+Maj+Z** pour annuler et rétablir, **Ctrl+S** pour enregistrer.

Le panneau de droite règle l'outil en cours et la carte : nom, largeur et hauteur en cases, pixels par case dans la scène, couleur de fond.

Sols disponibles : dalles, plancher, pavés, terre, herbe, eau. L'herbe est une grille serrée de brins animés par le vent (voir plus bas), la terre est peinte, et toutes deux se fondent dans leurs voisins ; les sols construits gardent un bord net. L'eau a son propre rendu, vivant (voir plus bas), bordé d'une berge de terre irrégulière cerclée d'encre. Une rivière se peint au pinceau ou se trace avec l'outil Chemin et le sol « eau » : les deux se rejoignent en une seule eau. Tout est dessiné en vectoriel par le module : aucune image à fournir.

## Eau vivante

L'eau est dessinée par la carte graphique : fond de sable et de galets vu à travers l'eau, reflets de lumière qui ondulent sur le fond et suivent le courant, éclats de soleil sur les rides, liseré d'écume contre la berge.

### L'outil Eau (touche W)

Toute l'eau se place avec l'outil **Eau**, en trois modes :

- **Étendue** : où il y a de l'eau. Pinceau, remplissage d'une zone close, forme (rectangle, ellipse, plume), rivière tracée à main levée, gomme. Lacs, mer et rivières forment une seule eau ; la gomme n'efface que l'eau et coupe les rivières.
- **Profondeur et type** : un pinceau creuse ou remonte le fond (Alt : l'inverse) ou rend la profondeur automatique (le fond descend en s'éloignant du bord) ; une carte de couleurs la montre pendant qu'on peint. Le type d'eau (claire, profonde, boueuse, tropicale) se peint par zones qui se fondent à leur limite ; ailleurs, c'est le type par défaut du panneau **Carte**. Peu profond : eau plus claire, courant plus vif, vagues qui montent plus loin sur une plage.
- **Courants** : glisse dans le sens du courant pour tracer une flèche, n'importe où. Les flèches donnent l'élan, puis l'eau s'écoule comme un vrai fluide dans toute l'étendue d'eau : elle remplit le chenal, suit ses virages, accélère dans les passages étroits et ralentit dans les étangs, contourne les îlots, reste dormante dans les bras sans issue et tourne en rond dans un étang fermé (le long de la flèche, retour le long des rives). Le bord de la carte n'est pas une berge : l'eau y entre et en sort. **Générer les courants** en pose d'office le long des chenaux de toute l'eau (d'une sortie de la carte à l'autre, avec leurs affluents ; un étang rond reste calme), à la vitesse du curseur ; régénérer remplace ceux générés, **Retirer** les enlève, ceux tracés à la main restent. Un pinceau d'eau calme le coupe sur une zone. Une rivière a d'office un courant le long de son tracé, rapide au milieu, presque nul contre les berges, déporté vers la rive extérieure dans les virages : un clic dessus permet de l'inverser, de régler sa vitesse ou de le couper. À son embouchure, elle continue en jet qui s'élargit dans le lac ou la mer ; à la sortie d'un lac, l'eau converge vers elle ; aux confluences, les courants se mêlent et la rivière qui reçoit les autres accélère.

Tout objet posé dans une rivière (rocher de ta bibliothèque, tonneau, caisse…) fait obstacle : l'eau s'écrase devant, ralentit, passe de chaque côté, tourbillonne derrière, puis reste hachée sur une bonne distance, avec deux rides en V qui s'ouvrent vers l'aval. De l'écume et quelques feuilles flottent sur le courant ; l'écume se rassemble là où l'eau bouillonne.

### Plages et falaises

Peins du **sable** ou de la **roche** au bord de l'eau : la côte s'anime d'elle-même. Sur une plage, l'eau monte sur le sable puis se retire au rythme des vagues ; l'écume vient avec chaque vague et le sable reste mouillé jusqu'où elles montent. Contre une falaise, une paroi de roche apparaît au bord de l'eau ; à chaque vague, des gerbes partent du pied, montent le long de la paroi et retombent, puis l'écume repart vers le large. Les vagues avancent à leur vitesse réelle et touchent d'abord ce qui avance le plus en mer ; elles viennent du large, déduit de l'orientation des côtes. Les berges des rivières et les rives d'herbe ou de pavés ne changent pas.

Réglages par carte, dans le panneau **Carte** de l'éditeur (**Eau**) :

| Réglage | Par défaut | Rôle |
|---|---|---|
| Texture de l'eau | Claire | Claire (fond de galets visible), profonde ou boueuse. |
| Reflets de lumière | 60 % | |
| Traits du courant | non | Des milliers de traits qui suivent le courant. |
| Particules | oui | Écume, feuilles et brindilles portées par l'eau. |
| Particules par case d'eau | 60 | |
| Remous | 35 % | |
| Tourbillons derrière les rochers | 60 % | Force du sillage et des perturbations derrière les obstacles. |
| Force des vagues | 60 % | Plages et falaises ; 0 : mer calme. |
| Secondes entre deux vagues | 7 s | |
| Hauteur des gerbes | 60 % | Contre les falaises et les rochers. |

Dans l'éditeur, le bouton vague de la barre du haut met l'eau en pause. L'image de la scène exportée contient la même eau, figée, sous les chemins, objets et murs.

Dans Foundry, chaque joueur choisit son niveau dans les réglages du module (**Eau vivante**) : aucune (l'eau figée de l'image de fond), surface animée, ou complète (écume, feuilles et traits du courant). Une scène exportée avant la 0.1.8 doit être réexportée pour avoir la nouvelle eau.

## Vent dans l'herbe

L'herbe est une grille très serrée de brins, de simples traits dessinés par la carte graphique. Vus de dessus, au repos, les brins pointent au hasard ; le vent les couche dans sa direction, chacun avec un léger écart, et des vagues passent sur la prairie. Tout se règle par carte, dans le panneau **Carte** de l'éditeur (**Vent dans l'herbe**) :

| Réglage | Par défaut | Rôle |
|---|---|---|
| Souffle vers | 40° | Direction du vent (0° : est, 90° : sud). |
| Force | 60 % | De calme à tempête. |
| Vagues | Houle + rafales | Houle régulière, rafales qui avancent, ou les deux. |
| Vitesse des vagues | × 0,5 | |
| Espacement des brins | 2,5 px | Pour une case de 100 px. Plus petit : herbe plus dense. |
| Longueur des brins | 24 px | Pour une case de 100 px. |
| Angle des brins | ± 25° | Écart des brins autour du sens du vent : ils se croisent et cachent le sol. |
| Désordre de la grille | 0 % | |
| Animation des sols naturels | 60 % | Force des sols au vent (voir plus bas). 0 : sols figés. |

Dans l'éditeur, l'herbe est toujours dessinée ; le bouton vent de la barre du haut l'anime, et la souris y écarte l'herbe comme le ferait un jeton. L'image de la scène exportée contient la même herbe, figée.

Dans Foundry, chaque joueur choisit son niveau dans les réglages du module (**Vent dans l'herbe**) :

| Niveau | Ce qu'on voit |
|---|---|
| Aucun | L'herbe figée de l'image de fond. |
| Léger | Les brins bougent, un peu moins nombreux : pour un ordinateur peu puissant. |
| Brins animés | Tous les brins bougent. |
| Complet (par défaut) | En plus, l'herbe s'écarte au passage des jetons et se redresse derrière eux. |

Les brins animés ne s'affichent que de près (plus de 180 pixels d'écran par case) : de plus loin, ils s'effacent en fondu et laissent l'herbe figée de l'image de fond, la même, nette à tous les zooms avec Vellum. Le réglage **Mode diagnostic (performances)** affiche en haut à gauche les images par seconde, les gels, le temps de chargement, la mémoire graphique et, pour les arbres, l'herbe et l'eau, ce qui est dessiné et le temps de calcul par image. Les brins ne poussent que sur le sol **herbe**, jamais sur l'eau, les chemins, les pièces ni sous ce qui est posé (arbres, objets, tentes de ta bibliothèque). Une scène prend son vent à l'export ; une scène exportée avant la 0.1.7 doit être réexportée pour avoir la nouvelle herbe.

### Sols au vent

Les sols naturels bougent aussi, avec les mêmes rafales que l'herbe :

| Sols | Ce qui bouge |
|---|---|
| Blé | Les épis ploient et frémissent, des vagues claires courent sur le champ. |
| Désert, sable, neige | De petits grains se détachent du haut des rides et voyagent doucement avec le vent (blancs sur la neige). |
| Litière, aiguilles, jungle | Le tapis frémit, une feuille (une aiguille) glisse de temps en temps un peu plus loin. |
| Savane, lande | Les herbes sèches ploient un peu ; un peu de poussière au ras du sol. |
| Terre, gravier, éboulis, grès | Un peu de poussière au ras du sol pendant les rafales. |
| Boue | De petits reflets d'humidité s'allument et s'éteignent (sans vent). |

Dalles, plancher, pavés, roche et falaises ne bougent pas. Le calque redessine ces sols par-dessus l'image de fond sans que leur tuile se répète visiblement de loin ; les grains, feuilles et reflets s'effacent quand on dézoome (et ne sont plus calculés). Ils ne passent jamais sur l'eau, les chemins, les pièces, les objets posés ni les parois des falaises. Le niveau de chaque joueur (**Vent dans l'herbe et les sols**) vaut aussi pour eux : **Aucun** les fige, **Léger** garde le mouvement d'ensemble sans grains, feuilles ni reflets. Dans l'éditeur, le bouton vent les anime. Une scène exportée avant la 0.2.13 doit être réexportée.

Le réglage **Herbe : rendu** permet de revenir à l'herbe d'avant les optimisations (**Comme en 0.1.8** : brins en rectangles, vent calculé pour chaque brin, tous les brins dessinés même de loin). Plus lourd ; il vaut aussi pour l'éditeur (à rouvrir) et l'image exportée.

## Sang et liquides

À l'export, la carte donne à la scène son **relief** : la profondeur de chaque point et la matière du sol, jusqu'à 48 points par case. Tout ce qui est dessiné y a sa vraie hauteur : chaque sac de sable, planche, pavé, rondin, pierre, tronc et meuble, les strates des falaises, les galets des rivières. Les objets de ta bibliothèque prennent la forme de leur image. Tous les liquides coulent dessus. Une carte exportée avant la 0.2.33 est à réexporter pour ce relief fin ; exportée avant la 0.2.32, la scène a un sol plat, barré par ses murs.

- **Au sol** : une flaque s'étale, descend les pentes, remplit les creux, s'arrête aux murs. Elle reste en surface sur la pierre et le bois, la terre et le sable la boivent, la neige s'en imbibe autour, l'herbe la cache en partie.
- **Boue** : la terre et l'herbe détrempées (eau, sang, acide) deviennent de la boue. Les pas y laissent des empreintes et des ornières où le liquide revient, et salissent le sol autour. Elle sèche et se craquelle.
- **Corps traîné** : un jeton mort qu'on déplace creuse un sillon dans la terre, l'herbe, le sable, la boue ou la neige, en plus du sang. Il n'en laisse pas sur la pierre ni le bois.
- **Dans l'eau** : le sang se dissout en un nuage qui part avec le courant et se dilue. Il apparaît quand un jeton qui saigne traverse l'eau, ou quand une flaque coule d'une berge.
- **Jetons** : le sang suit leurs points de vie (giclure à chaque perte, gouttes sous la moitié, flaque à zéro). Le bouton goutte du jeton blesse à la main, arrête le saignement, nettoie autour, et choisit la couleur de son sang. Les créatures artificielles et les élémentaires ne saignent pas (types de D&D 5 et Pathfinder 2).
- **Outil Liquides** (goutte, dans les outils des jetons, MJ seulement) : verser sang, eau, huile, boue ou acide, éponger, tout nettoyer, voir le relief.
- **Séchage** : le sang fige en quelques minutes, puis brunit et se craquelle (30 minutes réelles par défaut). Le temps qu'on fait passer dans le monde compte aussi.

Si tes jetons ne saignent pas tout seuls, indique l'attribut de leurs points de vie dans les réglages. Pour une fiche qui compte des marqueurs de sang (Trench Crusade), indique cet attribut et coche **Cet attribut compte les blessures**.

## Atlas

Bouton **Atlas** dans la liste des cartes. Il ouvre une grande fenêtre, comme l'éditeur : **Nouvel atlas** demande un nom, l'image de ta carte monde (choisie ou envoyée depuis ton ordinateur) et la forme de la grille (hexagones pointe ou côté en haut, carrés). La grille se règle sur l'image : **Mesurer une distance connue** (clique les deux bouts de la barre d'échelle ou de deux villes, dis combien de km elle fait), **taille d'une case** en km (par exemple 5) ou en px, **décalage** au clavier ou à la souris. Molette : zoom ; clic droit ou molette enfoncée : déplacer la vue.

Peins les biomes librement sur l'image (pinceau rond réglé en km, case entière, pot, gomme) ou clique **Détecter les biomes** : chaque couleur de l'image donne un biome, pixel par pixel ou par moyenne de couleur de chaque case, selon des règles que tu modifies (la pipette ajoute la couleur cliquée, avec le biome deviné ; **Deviner les biomes** redonne à toute la liste le biome deviné d'après chaque teinte ; **Couleurs de l'image** ajoute d'un coup les couleurs principales de ta carte, chacune avec un biome deviné à vérifier). Tu peux aussi donner un **fichier des biomes** : une image au même cadrage que ta carte, peinte d'une couleur par biome (par exemple exportée d'un autre logiciel) ; la détection, la pipette et les rivières de l'image la lisent à la place de ta carte, qui reste affichée. **Appliquer le fichier des biomes** peint directement la carte d'après ses couleurs, sans liste de couleurs ni tolérance. Changer la grille ne touche pas aux biomes peints. Plutôt que peindre, tu peux **tracer** : **Rivière** et **Route** posent des points à chaque clic (double-clic ou Entrée pour finir, Échap pour annuler), la ligne est lissée en courbe ; **Zone de biome** trace un polygone libre rempli du biome choisi, qui prime sur la peinture ; **Effacer un tracé** retire la ligne ou la zone cliquée. **Rivières auto** invente des rivières qui partent des montagnes (ou du cœur des terres) et descendent jusqu'à la mer ou un lac ; **Rivières de l'image** repère les rivières dessinées sur ta carte (traits fins de la couleur de l'eau, ou d'une couleur réglée sur « Rivière » dans la détection, qui rejoignent la mer, un lac ou une autre rivière) et en fait des tracés ; **Chemins auto** relie les cases choisies (Maj+clic), sinon tous les lieux générés, en évitant l'eau et en contournant montagnes, marais et jungle. Les refaire remplace les tracés automatiques ; ceux faits à la main restent. Les rivières et routes tracées passent dans les scènes des cases (à leur largeur réelle, les arbres s'en écartent) et dans les lieux générés. Avec l'outil **Choisir un lieu**, clique n'importe où puis **Générer un lieu ici** : la carte Cadastre et sa scène sont créées avec le biome peint à cet endroit, à la taille réglée pour tout l'atlas. Une case choisie montre aussi l'**aperçu de la case entière** (un hexagone aux couleurs des biomes) et son échelle : **Générer la scène de la case** en fait une scène Foundry en hexagone, à environ 250 cases dans sa largeur (5 km → 20 m par case, distance de la grille réglée en conséquence), avec les sols des biomes, l'eau, les rivières et des bosquets. L'échelle suit la taille des cases de l'atlas : **Refaire la scène de la case** la recalcule. **Maj+clic** (ou Maj+glisser) choisit plusieurs cases : **Générer N cases** crée un lieu au centre de chacune, l'une après l'autre (les cases qui ont déjà un lieu sont passées, sauf avec l'option suivante ; celles d'eau aussi). Avec **Plusieurs lieux par case**, une même case peut donner plusieurs cartes. **Créer la scène** fait de la carte monde une scène Foundry (même image, même grille), si tu veux la montrer aux joueurs.

### Travailler à plusieurs

Plusieurs MJ peuvent partager un atlas et ses cartes, chacun dans son monde. Crée un dépôt GitHub (privé si tu veux), puis dans les réglages du module : **dépôt** (propriétaire/nom), **branche**, **dossier**, et pour chaque MJ son **jeton GitHub** (jeton personnel avec le droit *Contents* en lecture et écriture sur ce dépôt ; il reste dans son navigateur). Un atlas est envoyé avec sa grille et le chemin de son image : mets l'image au même chemin dans chaque monde (sinon « Changer l'image »). Puis clique **Synchroniser** dans la liste des cartes : les cartes et l'atlas sont reçus puis envoyés. L'atlas est fusionné case par case : chacun garde ce qu'il a peint et reçoit le reste ; les tracés et zones aussi, un par un. Une carte modifiée des deux côtés depuis la dernière synchro n'est pas écrasée : elle est signalée. **Par un relais (par exemple un Arduino UNO Q ou un mini PC) et un tunnel Cloudflare** : les cartes restent dans le dépôt GitHub, mais seul le relais a le jeton GitHub ; les MJ n'ont besoin que d'un jeton du relais, et le tunnel donne l'adresse HTTPS. Lance `server/cadastre-sync.mjs` (Node 18 ou plus, aucune dépendance), puis renseigne l'adresse du tunnel dans le réglage **ton serveur** et, pour chaque MJ, un des jetons du relais :

```
# Sur le relais (Debian, par exemple l'UNO Q) : Node et cloudflared
sudo apt install nodejs
curl -L -o cloudflared.deb https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-arm64.deb && sudo dpkg -i cloudflared.deb

# Le relais : les cartes dans le dépôt GitHub, un jeton par MJ
CADASTRE_TOKENS=jeton-mj1,jeton-mj2 GITHUB_REPO=moi/cartes GITHUB_TOKEN=github_pat_xxx PORT=8787 node server/cadastre-sync.mjs

# Le tunnel : essai rapide (adresse en trycloudflare.com, qui change à chaque lancement)…
cloudflared tunnel --url http://localhost:8787
# …ou une adresse fixe sur ton domaine
cloudflared tunnel login && cloudflared tunnel create cadastre && cloudflared tunnel route dns cadastre cartes.mondomaine.fr
cloudflared tunnel run --url http://localhost:8787 cadastre
```

Le bouton **Synchroniser** ouvre la fenêtre de synchro : chaque carte avec son état (à jour, modifiée ici ou sur le serveur, conflit, retirée, pas partagée) et ses actions (envoyer, recevoir, garder la sienne ou prendre celle du serveur, partager ou non, retirer du serveur), la liste des atlas, et **Tout synchroniser**.

**Codes d'accès des MJ** : avec `ADMIN_TOKEN=un-long-secret`, la page `https://ton-relais/admin` crée un code par MJ (montré une seule fois), liste les codes et les révoque, sans redémarrer. Ils sont rangés hachés dans `TOKENS_FILE` (`./tokens.json` par défaut, à garder hors de `DATA_DIR`). `CADASTRE_TOKENS` reste possible en plus.

Sans `GITHUB_REPO`, le serveur range les fichiers lui-même, dans `DATA_DIR` :

```
CADASTRE_TOKENS=jeton-mj1,jeton-mj2 DATA_DIR=/srv/cadastre PORT=8787 node server/cadastre-sync.mjs
```

ou avec Docker :

```
docker run -d --name cadastre-sync -p 8787:8787 -v /srv/cadastre:/data -v "$PWD/server/cadastre-sync.mjs:/app/sync.mjs:ro" -e DATA_DIR=/data -e CADASTRE_TOKENS=jeton-mj1,jeton-mj2 node:20-alpine node /app/sync.mjs
```

Les scènes ne voyagent pas : chaque monde les refait à l'identique, à condition d'avoir la même version de Cadastre (et les mêmes images de bibliothèque, si les cartes en utilisent).

## Villes et villages

Outil **Agglomération** (touche V) : hameau, village, bourg ou ville, avec toits (chaume, tuiles, bardeaux, ardoise), rues pavées ou en terre, marché, puits, jardins, muraille ou palissade. Deux réglages à connaître :

- **État** : *Intacte*, *Attaquée* (toits crevés ou en feu, impacts, sang, étals renversés) ou *Ruine* (lieu abandonné depuis longtemps : toits effondrés ou disparus, murs écroulés, mobilier rongé, plantes selon le biome). Une **brèche** laisse passer et voir ; l'outil Porte en pose aussi à la main.
- **Au bord de l'eau** : un quai, des pontons et des bateaux sur un côté de la carte.

Chaque bâtiment est meublé selon son rôle : maison (cheminée, lit, table, rangements), auberge (salle, comptoir, cuisine), temple, halle, forge. Les meubles sont des objets ordinaires, dans l'outil **Objet** : cheminée, comptoir, étagères, tapis, établi, râtelier, autel, statue… Chacun existe intact ou abîmé, et un village attaqué a des intérieurs saccagés. À l'export, les foyers et les chandelles deviennent de vraies lumières de la scène (40 au plus), remplacées à chaque export ; celles que tu poses à la main restent.

Le bouton **Toits**, en haut, les cache pour travailler l'intérieur des maisons. Un mur sélectionné a son aspect, son toit et ses dégâts, modifiables un par un.

Dans la scène, un toit s'efface pour le joueur dont un jeton entre dans la maison. Le MJ les ouvre en sélectionnant un jeton ou en passant la souris au-dessus. Avec le module **Ember** actif au moment de l'export, flammes et fumées sont ses émetteurs (40 au plus) ; sans lui, elles sont peintes.

## Biomes

L'**outil Biome** (touche B) fait de toute la carte un biome : choisis-le puis **Appliquer à toute la carte**. Son sol devient le fond de la carte (sous les sols peints) et sa végétation est semée partout où elle peut pousser, espacée naturellement — pas dans l'eau, les pièces, les chemins, contre les murs ni sur les sols construits, les plages et la roche. Les arbres sont à **taille réelle** (1 case = 1,5 m : un chêne adulte fait 10 cases de couronne) et chaque biome suit les **densités d'une vraie forêt** : quelques trouées de chablis par hectare, chacune autour d'un géant tombé ; les arbres d'abord, des plus grands aux plus petits ; puis le sous-bois selon la lumière qui passe sous les couronnes (les plantes de lumière dans les trouées, en lisière et au bord de l'eau, les plantes d'ombre sous les arbres), en taches plutôt qu'en semis régulier. Le curseur **Densité** en met plus ou moins. Réappliquer ressème la végétation (après avoir tracé de l'eau ou des chemins, par exemple), **Retirer** enlève le biome ; les plantes posées à la main restent, et celles du biome restent des objets retouchables. Glisser sur la carte peint le biome sur une seule zone.

| Biome | Sol | Végétation |
|---|---|---|
| Forêt de feuillus | Litière de forêt | Chênes, hêtres, bouleaux, buissons, tapis du sous-bois fleuri, fougères, racines nues, rochers moussus, feuilles tombées, souches, champignons |
| Forêt de conifères | Aiguilles et mousse | Sapins, épicéas, myrtilles, sous-bois, fougères, racines nues, rochers moussus, souches, champignons |
| Jungle | Sol de jungle | Fromagers géants (couronne en plateaux), arbres de canopée (un sur trois porte des lianes), palmiers, fougères arborescentes, bananiers, héliconias et hibiscus dans les trouées, tapis du sous-bois, lianes et racines au sol, rochers moussus, monsteras et fougères à l'ombre, chablis |
| Plaine, prairie | Herbe (qui ondule au vent) | Grands chênes isolés, buissons d'aubépine en bosquets, touffes d'herbe haute, taches de fleurs des champs (coquelicots, bleuets, marguerites, boutons d'or, centaurées), rares rochers |
| Collines, lande | Lande (tourbe, bruyère, herbe sèche) | Bruyère en nappes, ajoncs en fleurs, genévriers, touffes d'herbe, affleurements rocheux en groupes, bouleaux et pins isolés |
| Montagne | Éboulis (gravier, dalles, lichens) | Blocs de toutes tailles, éboulis, pins rabougris, genévriers, touffes d'herbe et fleurs alpines |
| Haute montagne enneigée | Neige (congères, sillons du vent) | Rochers enneigés de toutes tailles, rien qui pousse |
| Taïga enneigée | Neige | Épicéas sous la neige, arbustes nains, rochers enneigés, souches et chablis |
| Désert | Sable du désert (rides du vent, gravier) | Buissons secs très espacés, herbe sèche, blocs et éboulis, rares arbres morts |
| Savane | Savane (terre ocre, herbe sèche) | Herbe sèche haute partout, acacias en parasol, buissons en bosquets, quelques blocs |
| Canyon de grès | Grès (plateau), falaise de grès, sable au fond | Un fond qui traverse la carte entre deux falaises (mur Foundry au pied) ; blocs de grès tombés au pied et jusqu'au milieu, herbe sèche et buissons secs |
| Canyon rocheux | Éboulis (plateau), falaise grise, lit de galets au fond | Même forme, falaises grises ; blocs et éboulis au pied, quelques blocs au milieu, touffes d'herbe au fond, genévriers et pins rabougris sur le plateau |
| Vignoble | Herbe, chemins de terre | Rangs de vigne par parcelles (chacune dans son sens), coquelicots et herbes folles au bord |
| Champs de lavande | Lit de galets (terre claire et caillouteuse) | Rangs de lavande par parcelles, chemins de terre, quelques chênes |
| Champs de blé | Herbe (bordures), blé mûr (parcelles) | Chemins de terre, coquelicots, bleuets, un arbre isolé |
| Verger | Herbe | Pommiers en quinconce par parcelles, fleurs, chemins |
| Bocage | Herbe, blé | Prés et champs enclos de haies (buissons, chênes), chemins creux entre deux haies |
| Marais | Vase | Chenaux, étangs et îlots, courants lents le long des grands chenaux, nénuphars, joncs, massettes, roseaux, saules têtards, bois mort (chicots, genoux de cyprès, troncs couchés), ponts de planches, lucioles (celles d'Ember s'il est actif) |

Dans la scène, la couronne d'un grand arbre s'efface au-dessus d'un jeton (comme un toit), pour qu'on voie ce qui se passe dessous.

En forêt et dans la jungle, un **chemin de terre** tracé avant d'appliquer le biome reste lisible : les grands troncs s'en écartent, et des feuilles tombées et des racines viennent sur ses bords.

Les sols de forêt sont peints élément par élément à taille réelle (feuilles mortes, brindilles, glands, mousse, aiguilles, pommes de pin…) ; leur tuile est calculée à la première utilisation.

### Guerre de tranchées

Un biome de carte entière peut passer en **guerre de tranchées** (outil Biome, **État du biome**) : tranchées, cratères, terre retournée, arbres hachés, barbelés, abris et blockhaus recouvrent le biome choisi. Trois dispositions, reprises des champs de bataille de Trench Crusade :

- **Front** : deux lignes face à face, avec boyaux, sapes et no man's land ;
- **Réseau** : des lignes parallèles reliées entre elles, on se bat surtout dedans ;
- **Ruines** : un village rasé, traversé par une tranchée.

**48 × 48, 1 case = 1 pouce** met la carte à la taille d'une table du jeu. Les murs Foundry au bord des tranchées sont en option : ils laissent un passage à chaque échelle et sous chaque passerelle. Les tranchées et les barbelés sont des chemins ordinaires : déplace leurs points, change leur largeur, gomme-les, ou traces-en d'autres avec l'outil Chemin. Le front contourne l'eau, les pièces, les murs et les routes déjà posés. Les canyons n'ont pas cet état.

## Arbres

Chêne, hêtre, bouleau, sapin, épicéa, buisson, myrtilles, fougère, souche et champignons sont générés comme de vrais arbres vus de dessus : un squelette en 3D (tronc, charpentières, branches, rameaux), puis des feuilles à leur taille et en quantité réelles, chacune accrochée à un rameau. La graine de l'arbre (tirée au hasard quand on le pose) donne sa forme : deux arbres ne se ressemblent jamais. Palmier, fougère arborescente, bananier, héliconia et monstera poussent en rosette de frondes ou de grandes feuilles. Les cartes enregistrées avant la 0.2.2 gardent leurs arbres à la taille qu'ils avaient.

Dans l'éditeur, chaque arbre est calculé en arrière-plan ; sa silhouette s'affiche le temps du calcul. À l'export, les arbres et leurs ombres sont envoyés avec la scène, avec une carte des hauteurs des objets et des murs.

**Soleil et ombres.** Le réglage **Heure du soleil** (5 h à 21 h, changeable en pleine partie, appliqué en direct chez tous les joueurs) fait tourner et s'allonger toutes les ombres : arbres, objets, murs et relief (tranchées, sacs de sable, talus, cratères, falaises), dans les scènes exportées depuis la 0.2.34. Le soleil se lève à l'est, passe au sud à midi (ombres courtes vers le haut de la carte) et se couche à l'ouest ; à l'aube et au crépuscule, les ombres sont longues et plus pâles. Les ombres des arbres suivent leur balancement au vent. L'intérieur des pièces reste à l'abri du soleil. Sur l'eau animée, c'est l'eau qui se dessine à l'ombre (sans reflets, plus sombre). **Intensité des ombres** règle leur force. Macro : `game.modules.get("cadastre").api.setSunTime(18)`.

 Dans la scène, ils restent nets à tous les zooms : au-delà de la finesse envoyée avec la scène, les arbres à l'écran sont redessinés plus fins, à la volée, depuis leur graine.

Dans la scène, ils bougent avec **le même vent que l'herbe** (direction, force, vagues et rafales réglées dans **Vent dans l'herbe**), à la même horloge : une rafale qui couche l'herbe passe dans l'arbre au même moment. Chaque branche est un morceau rigide qui pivote autour de son point d'attache, avec du poids (retard, léger dépassement, retour) et son propre rythme ; rien n'est déformé. Le sapin plie d'un bloc. Avec le niveau **Aucun**, les arbres restent immobiles.

## Bibliothèque d'assets

Les sols et objets intégrés ne suffisent pas : la bibliothèque ajoute tes propres images, ou celles d'un pack d'assets (Forgotten Adventures, 2-Minute Tabletop…), comme **objets** ou comme **textures de sol** qui se répètent.

Elle s'ouvre depuis la liste des cartes (**Bibliothèque**), depuis la palette de l'éditeur (bouton livre à côté de « Bibliothèque ») ou dans les réglages du module. Trois façons d'ajouter des images :

- **Fichier** : une image déjà présente dans les données de Foundry ;
- **Dossier** : toutes les images d'un dossier et de ses sous-dossiers, d'un coup (5000 au plus) ; les sous-dossiers deviennent des étiquettes ;
- **Téléverser** : des images de ton ordinateur, envoyées dans `worlds/<ton monde>/cadastre/assets/`.

À l'import, Cadastre devine le type (un dossier ou un nom qui parle de « textures », « sols », « floors », « terrain »… donne une texture, le reste un objet) et calcule la taille en cases à partir des pixels par case des images (200 par défaut, la norme de la plupart des packs). Une taille écrite dans le nom du fichier, comme `Table_Long_3x1.webp`, l'emporte pour les objets. Tout se corrige ensuite asset par asset : nom, type, taille, étiquettes, bord fondu pour un sol naturel. Réimporter un fichier met à jour son asset au lieu de le dupliquer.

Dans l'éditeur, les assets apparaissent sous les sols et objets intégrés, avec une recherche par nom et étiquette. Une carte garde une copie des assets qu'elle utilise : elle reste affichable si l'asset est retiré de la bibliothèque, et suit ses changements de taille ou de nom tant qu'il y est. Les images elles-mêmes restent à leur place : déplacer ou supprimer un fichier le fait disparaître de la carte.

La liste se partage entre mondes avec **Exporter la liste** et **Importer une liste** (fichier JSON). Les images doivent être au même endroit dans les données de Foundry.

## Exporter en scène

**Exporter en scène** rend la carte en image (WebP), l'enregistre dans `worlds/<ton monde>/cadastre/` et crée une scène :

- à la taille de la carte (largeur × pixels par case), sans marge, grille carrée à la bonne taille ;
- images d'assets comprises, intégrées au rendu (une image introuvable est signalée et laissée vide) ;
- avec les murs de Foundry déjà posés : les courbes sont suivies par des segments droits (écart de 5 % de case au plus), chaque porte devient une porte, chaque porte secrète une porte secrète ;
- les portes secrètes sont dessinées comme des murs sur l'image : les joueurs ne les voient pas.

Une carte déjà exportée propose de **mettre à jour** sa scène : le fond et les murs posés par Cadastre sont remplacés, et tout ce que tu as ajouté à la main (jetons, lumières, murs, notes) reste en place. Tu peux aussi créer une nouvelle scène.

Au-delà de 8192 px de côté, l'image est réduite et Foundry l'étire à la taille de la scène : les murs, eux, restent exacts.

### Fond net de près (avec Vellum)

Avec [Vellum](https://github.com/quill-and-seal/Vellum) actif, le fond est en plus découpé en **tuiles fines** (réglage *Finesse du fond exporté* : 200, 300 ou 400 pixels par case, 300 par défaut). Vellum ne charge que les tuiles visibles, au niveau du zoom : le sol, les feuilles mortes, les aiguilles, les cailloux et les chemins restent nets de près. Le changement de scène n'est pas plus long : seul l'aperçu (aussi fin que le fond habituel) est chargé à l'ouverture.

- Les tuiles sont rangées dans `worlds/<ton monde>/cadastre/tuiles/` ; un réexport remplace celles de la carte.
- Compte ≈ 50 ko par case à 300 px/case pour une forêt (≈ 100 Mo pour 50 × 40 cases), et un export plus long (une à deux minutes pour une grande carte).
- Sans Vellum, ou avec la finesse « Normal », le fond habituel est exporté, sans tuiles.
- Il faut **Vellum 0.4.5** ou plus récent.
- Au réexport, seules les tuiles des zones modifiées sont redessinées (empreinte gardée dans la scène).
- Clic droit sur une scène → **Précharger chez les joueurs** (Vellum 0.4.4) : fond, premières tuiles et images des arbres partent chez les joueurs sans que la scène s'affiche.

## API

```js
const cadastre = game.modules.get("cadastre").api;
cadastre.openManager();            // liste des cartes
cadastre.openMap(entryOrId);       // ouvre une carte
cadastre.openLibrary();            // bibliothèque d'assets
cadastre.library.get();            // liste des assets
await cadastre.library.add(["assets/pack/Barrel_1x1.webp"], { ppc: 200 });
await cadastre.library.importFolder("assets/pack", { kind: "prop" });
cadastre.renderSVG(map, { scale }); // rendu SVG d'une carte
await cadastre.exportMap(map, { scene }); // export (scene : scène à mettre à jour)
cadastre.wound(token, 0.4);        // blesse un jeton (gravité 0 à 1 ; { dead: true } : il s'effondre)
cadastre.stopBleeding(token);      // arrête son saignement
cadastre.pour("blood", x, y, 1.5); // verse un liquide en un point de la scène (pixels)
cadastre.model;                    // fonctions du modèle de carte
```

## Développement

- `node --test tests/*.test.mjs` : tests des courbes, des zones, du modèle, du rendu et de l'export des murs.
- `tools/editor-lab.html` : l'éditeur hors de Foundry. Depuis la racine du dépôt, `python3 -m http.server`, puis ouvrir `http://localhost:8000/tools/editor-lab.html`. Le bouton d'export y ouvre le SVG rendu. Pour la bibliothèque, glisse des images sur la page (ou bouton livre de la palette) : un nom qui contient « texture », « sol »… en fait une texture.

## Licence

GPL-3.0 (voir `LICENSE`). Jusqu'à la version 0.2.13, Cadastre était sous licence MIT ; il passe en GPL-3.0 parce que son générateur de villes (`scripts/city/`) est un portage JavaScript de [TownGeneratorOS](https://github.com/watabou/TownGeneratorOS) de watabou, lui-même sous GPL-3.0. Merci à watabou.

Cadastre embarque [Clipper2](https://github.com/AngusJohnson/Clipper2) (portage [clipper2-ts](https://github.com/countertype/clipper2-ts) 3.0.0) pour les opérations sur les zones, sous licence Boost : voir `scripts/vendor/clipper2.LICENSE.txt`.
