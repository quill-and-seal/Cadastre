/**
 * Hauteurs communes : murs et objets sans relief dessiné ; codage de la carte des hauteurs d'où la
 * scène tire les ombres au soleil (relief.js → shade-layer.js).
 */
/** Hauteur et profondeur les plus grandes codées, hauteur des murs (cases). */
export const MAX_HEIGHT = 4;
export const MAX_DEPTH = 2;
export const WALL_HEIGHT = 2.2;
/** Objets plats, sans ombre (tapis, flaques…), d'après leur nom ou leurs étiquettes. */
const FLAT = /tapis|rug|carpet|decal|flaque|puddle|tache|stain|sol\b|floor/i;

/** Hauteur d'un objet posé (cases) : la moitié de son petit côté, bornée. */
export function propHeight(def, p) {
  const words = [def.name, ...(def.tags ?? [])].filter(Boolean).join(" ");
  if (FLAT.test(words)) return 0;
  return Math.max(0.15, Math.min(1.6, 0.5 * Math.min(def.w, def.h) * (p.k ?? 1)));
}
