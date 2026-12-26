// Données de l'app (favoris, morceaux masqués, listes, volume, vue) et valeurs par défaut.

export const ARTISTE_INCONNU = 'Artiste inconnu';

// listes : [{ dossier, nom, morceaux }]. Une liste contient ce qui se trouve dans son dossier, plus
// « morceaux » : des fichiers rangés ailleurs, déjà là au moment de l'import, donc pas recopiés.
// listesRetirees : [{ dossier, nom, morceaux }], leurs fichiers restent en place mais ne sont plus montrés.
// nomOrigine : nom de la liste des morceaux qui ne viennent d'aucun import.
const DEFAUT = {
  version: 1, favoris: [], masques: [], listes: [], listesRetirees: [], nomOrigine: 'Ma musique', volume: 0.8, vue: 'tout',
};

const lireListes = (lu) => (Array.isArray(lu) ? lu : [])
  .filter((l) => l && typeof l.dossier === 'string' && l.dossier)
  .map((l) => ({ dossier: l.dossier, nom: String(l.nom || l.dossier), morceaux: Array.isArray(l.morceaux) ? [...l.morceaux] : [] }));

export async function lireDonnees(source) {
  const lu = (await source.readData()) || {};
  return {
    ...DEFAUT,
    ...lu,
    favoris: Array.isArray(lu.favoris) ? [...lu.favoris] : [],
    masques: Array.isArray(lu.masques) ? [...lu.masques] : [],
    listes: lireListes(lu.listes),
    listesRetirees: lireListes(lu.listesRetirees),
  };
}

// Nom du fichier sans dossier ni extension.
export function titreParDefaut(id) {
  return id.split('/').pop().replace(/\.[^.]+$/, '');
}

// Titre, artiste et durée d'un morceau. « lu » = [titre, artiste, durée] trouvés dans le fichier.
// Sans étiquette : on essaie « Artiste - Titre », sinon le nom du fichier seul.
export function decrire(id, lu) {
  let titre = lu && lu[0];
  let artiste = lu && lu[1];
  if (!titre) {
    const nom = titreParDefaut(id);
    const coupe = nom.match(/^(.+?)\s+[-–]\s+(.+)$/);
    if (!coupe) {
      titre = nom;
    } else {
      titre = coupe[2];
      if (!/^\d+$/.test(coupe[1])) artiste = artiste || coupe[1]; // « 01 - Titre » : pas un artiste
    }
  }
  return { titre, artiste: artiste || ARTISTE_INCONNU, duree: (lu && lu[2]) || 0 };
}
