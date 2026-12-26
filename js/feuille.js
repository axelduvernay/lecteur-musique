// Petite fenêtre « Nouvelle liste » / « Modifier la liste » : emplacements à copier et nom.

const $ = (id) => document.getElementById(id);

const NOM_CLE = 'Clé USB';
const ICONE = '<svg viewBox="0 0 24 24" class="trait" aria-hidden="true"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2.5h7.5A2.5 2.5 0 0 1 21 10v7.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/></svg>';
const CROIX = '<svg viewBox="0 0 24 24" class="trait" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

// Une clé ouverte à sa racine s'appelle « E:\ » : ce n'est pas un nom à montrer.
const nomLisible = (nom) => (/\p{L}{2}/u.test(nom) ? nom : NOM_CLE);

export function creerFeuille(source, calme) {
  const feuille = $('feuille');
  const ipad = source.type === 'ipad';
  let emplacements = [];
  let creation = true;
  let nomLibre = true; // le nom suit les emplacements tant que personne ne l'a tapé
  let finir = null;
  let session = 0;

  function fermer(resultat) {
    const rendre = finir;
    if (!rendre) return;
    finir = null;
    session++;
    const clore = () => {
      feuille.classList.remove('sort');
      feuille.close();
      rendre(resultat);
    };
    if (calme) return clore();
    feuille.classList.add('sort');
    setTimeout(clore, 180);
  }

  function peindre() {
    $('feuille-lieux').replaceChildren(...emplacements.map((lieu) => {
      const li = document.createElement('li');
      li.innerHTML = ICONE;
      const nom = document.createElement('span');
      nom.className = 'lieu-nom';
      nom.textContent = lieu.nom;
      const compte = document.createElement('span');
      compte.className = 'lieu-compte';
      const n = lieu.fichiers ? lieu.fichiers.length : 0;
      compte.textContent = !lieu.fichiers ? 'Recherche…'
        : n ? `${n.toLocaleString('fr-FR')} ${n > 1 ? 'morceaux' : 'morceau'}` : 'Aucun morceau';
      const retirer = document.createElement('button');
      retirer.type = 'button';
      retirer.innerHTML = CROIX;
      retirer.setAttribute('aria-label', `Enlever ${lieu.nom}`);
      retirer.addEventListener('click', () => {
        emplacements = emplacements.filter((l) => l !== lieu);
        peindre();
      });
      li.append(nom, compte, retirer);
      return li;
    }));

    $('feuille-choisir-texte').textContent = ipad
      ? (emplacements.length ? 'Choisir d’autres morceaux' : 'Choisir des morceaux')
      : emplacements.length || !creation ? 'Ajouter une autre clé ou un dossier' : 'Choisir une clé USB ou un dossier';

    if (creation && nomLibre) {
      $('feuille-nom').value = !emplacements.length ? '' : emplacements.length > 1 ? 'Clés USB' : emplacements[0].nom;
    }
    const cherche = emplacements.some((l) => !l.fichiers);
    $('feuille-valider').disabled = cherche || (creation && !emplacements.some((l) => l.fichiers.length));
  }

  $('feuille-choisir').addEventListener('click', async () => {
    const moi = session;
    let choix;
    try {
      choix = await source.choisirEmplacement();
    } catch {
      return; // choix annulé
    }
    if (moi !== session || !choix) return;
    const lieu = { nom: nomLisible(choix.nom), fichiers: null };
    emplacements.push(lieu);
    peindre();
    lieu.fichiers = await choix.lister().catch(() => []);
    if (moi === session) peindre();
  });

  $('feuille-nom').addEventListener('input', () => { nomLibre = !$('feuille-nom').value.trim(); });
  $('feuille-annuler').addEventListener('click', () => fermer(null));
  feuille.addEventListener('cancel', (e) => {
    e.preventDefault();
    fermer(null);
  });
  // Chrome peut fermer la fenêtre malgré tout (Échap deux fois).
  feuille.addEventListener('close', () => { finir?.(null); finir = null; });

  // Deux clics pour supprimer : le premier demande confirmation.
  $('feuille-supprimer').addEventListener('click', () => {
    const bouton = $('feuille-supprimer');
    if (bouton.dataset.sur) return fermer({ supprimer: true });
    bouton.dataset.sur = '1';
    bouton.textContent = 'Oui, supprimer';
    $('feuille-texte').textContent = 'Supprimer cette liste ? Ses morceaux ne seront plus dans le lecteur. Aucun fichier n’est effacé.';
    $('feuille-texte').hidden = false;
  });

  $('feuille-forme').addEventListener('submit', (e) => {
    e.preventDefault();
    if ($('feuille-valider').disabled) return;
    fermer({
      nom: $('feuille-nom').value.trim(),
      emplacements: emplacements.filter((l) => l.fichiers.length),
    });
  });

  // nom : liste existante à modifier (absent pour une nouvelle liste).
  // fixe : la musique d'origine, qui ne peut être que renommée.
  // Renvoie { nom, emplacements }, { supprimer: true } ou null.
  return {
    get ouverte() { return feuille.open; },
    ouvrir({ nom, fixe = false } = {}) {
      session++;
      emplacements = [];
      creation = nom === undefined;
      nomLibre = creation;
      $('feuille-titre').textContent = creation ? 'Nouvelle liste' : 'Modifier la liste';
      $('feuille-texte').textContent = ipad
        ? 'Choisissez les morceaux à mettre dans cette liste.'
        : 'Branchez la clé, puis choisissez où se trouve la musique.';
      $('feuille-texte').hidden = !creation;
      $('feuille-choisir').hidden = fixe;
      $('feuille-nom').value = nom || '';
      $('feuille-valider').textContent = creation ? 'Créer la liste' : 'Enregistrer';
      const supprimer = $('feuille-supprimer');
      supprimer.hidden = creation || fixe;
      supprimer.textContent = 'Supprimer';
      delete supprimer.dataset.sur;
      peindre();
      feuille.showModal();
      return new Promise((ok) => { finir = ok; });
    },
  };
}
