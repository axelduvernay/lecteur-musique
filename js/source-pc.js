// Source « PC » : Chrome, accès direct au dossier de musique (File System Access API).

import * as kv from './kv.js';

export const AUDIO = /\.(mp3|m4a|aac|wav)$/i;
const FICHIER_DONNEES = '.lecteur-data.json';
const DROITS = { mode: 'readwrite' };

// Nom accepté par Windows pour un dossier.
export function nomDeDossier(nom) {
  const propre = nom.replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^[.$\s]+|[.\s]+$/g, '').slice(0, 60).trim();
  return !propre || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(propre) ? 'Liste' : propre;
}

// Premier nom inutilisé : « Titre.mp3 », « Titre (2).mp3 »…
export async function nomInutilise(repertoire, nom) {
  const point = nom.lastIndexOf('.') > 0 ? nom.lastIndexOf('.') : nom.length;
  for (let n = 1; ; n++) {
    const essai = n === 1 ? nom : `${nom.slice(0, point)} (${n})${nom.slice(point)}`;
    try {
      await repertoire.getFileHandle(essai);
    } catch (e) {
      if (e.name === 'NotFoundError') return essai;
      if (e.name !== 'TypeMismatchError') throw e; // TypeMismatchError : un dossier porte ce nom
    }
  }
}

// Appelle trouve(chemin relatif, poignée) pour chaque morceau d'un dossier et de ses sous-dossiers.
async function parcourir(repertoire, prefixe, trouve) {
  for await (const [nom, element] of repertoire.entries()) {
    if (/^[.$]/.test(nom)) continue; // fichiers cachés, corbeille de Windows
    if (element.kind === 'directory') {
      try {
        await parcourir(element, prefixe + nom + '/', trouve);
      } catch {
        // Sous-dossier illisible : on l'ignore.
      }
    } else if (AUDIO.test(nom)) {
      trouve(prefixe + nom, element);
    }
  }
}

export function creerSourcePC() {
  let dossier = null;
  let fichiers = new Map(); // chemin relatif → FileSystemFileHandle

  return {
    type: 'pc',

    // 'installer' (aucun dossier choisi), 'autoriser' (permission à redonner) ou 'pret'.
    async init() {
      dossier = await kv.lire('dossier');
      if (!dossier) return 'installer';
      return (await dossier.queryPermission(DROITS)) === 'granted' ? 'pret' : 'autoriser';
    },

    get nomDossier() {
      return dossier ? dossier.name : '';
    },

    async choisirDossier() {
      dossier = await window.showDirectoryPicker({ id: 'musique', mode: 'readwrite', startIn: 'music' });
      await kv.ecrire('dossier', dossier);
      await kv.effacer('meta');
    },

    async autoriser() {
      return (await dossier.requestPermission(DROITS)) === 'granted';
    },

    async listTracks() {
      const trouves = new Map();
      await parcourir(dossier, '', (id, poignee) => trouves.set(id, poignee));
      fichiers = trouves; // remplacé d'un coup : la lecture en cours n'est pas gênée
      return [...fichiers.keys()];
    },

    async getFile(id) {
      return fichiers.get(id).getFile();
    },

    // Clé USB ou dossier à copier. Lecture seule : rien n'y est jamais modifié.
    async choisirEmplacement() {
      const lieu = await window.showDirectoryPicker({ id: 'import', mode: 'read' });
      return {
        nom: lieu.name,
        async lister() {
          const trouves = [];
          await parcourir(lieu, '', (chemin, poignee) => trouves.push({ chemin, lire: () => poignee.getFile() }));
          return trouves;
        },
      };
    },

    async creerDossier(nom) {
      const libre = await nomInutilise(dossier, nomDeDossier(nom));
      return (await dossier.getDirectoryHandle(libre, { create: true })).name;
    },

    // Copie un fichier dans le dossier d'une liste, avec ses sous-dossiers.
    async ajouterFichier(nomDossier, chemin, fichier) {
      const parties = [nomDossier, ...chemin.split('/')];
      const voulu = parties.pop();
      let repertoire = dossier;
      for (const partie of parties) repertoire = await repertoire.getDirectoryHandle(partie, { create: true });
      const nom = await nomInutilise(repertoire, voulu);
      const poignee = await repertoire.getFileHandle(nom, { create: true });
      try {
        const flux = await poignee.createWritable();
        await flux.write(fichier);
        await flux.close();
      } catch (e) {
        await repertoire.removeEntry(nom).catch(() => {}); // pas de fichier vide derrière un échec
        throw e;
      }
      const id = [...parties, nom].join('/');
      fichiers.set(id, poignee);
      return id;
    },

    async readData() {
      let texte;
      try {
        texte = await (await (await dossier.getFileHandle(FICHIER_DONNEES)).getFile()).text();
      } catch (e) {
        if (e.name === 'NotFoundError') return null;
        throw e;
      }
      try {
        return JSON.parse(texte);
      } catch {
        return null;
      }
    },

    async writeData(data) {
      const poignee = await dossier.getFileHandle(FICHIER_DONNEES, { create: true });
      const flux = await poignee.createWritable();
      await flux.write(JSON.stringify(data, null, 1));
      await flux.close();
    },
  };
}
