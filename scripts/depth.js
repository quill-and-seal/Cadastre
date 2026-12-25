/**
 * Hauteurs écrites dans les dessins. Chaque forme SVG d'un objet peut dire à quelle hauteur est
 * ce qu'elle dessine (attribut data-z, en cases) et sa matière (data-m) : la carte de profondeur
 * (relief.js) est tirée des mêmes tracés que l'image, au trait près. Le navigateur les ignore.
 *
 *   "0.5"      dessus plat, à 0,5 case au-dessus du sol
 *   "0.5~0.1"  bombé : 0,5 au milieu, 0,1 au bord
 *   "-0.3~0"   creux dans le sol
 *   "+0.02"    ajouté à ce qui est dessous ; "+-0.02" : une rainure
 */
const SHAPE = /<(rect|circle|ellipse|path)(?=[ >])/;

/**
 * Attribut d'une ombre portée peinte dans un dessin. L'éditeur la montre ; à l'export elle est
 * retirée de l'image (withoutCast) : la scène pose la vraie, selon l'heure du soleil (shade-layer.js).
 */
export const CAST = `data-cast="1"`;
export const withoutCast = (svg) => svg.replace(/<path [^>]*data-cast="1"[^>]*\/>/g, "");

/** Donne une hauteur à la première forme d'un dessin. */
export const up = (z, svg, m = "") => svg.replace(SHAPE, (tag) => `${tag} data-z="${z}"${m ? ` data-m="${m}"` : ""}`);
