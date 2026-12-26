// Page admin (non liée dans l'interface) : morceaux retirés, rescan, changement de dossier.

import * as kv from './kv.js';
import { creerSource } from './source.js';
import { lireDonnees, titreParDefaut } from './donnees.js';

const $ = (id) => document.getElementById(id);
const source = creerSource();
const canal = 'BroadcastChannel' in window ? new BroadcastChannel('lecteur') : null;

// Le lecteur, s'il est ouvert, se recharge pour tenir compte du changement.
const prevenir = () => canal?.postMessage('maj');

async function afficher() {
  let etat;
  try {
    etat = await source.init();
  } catch {
    etat = 'installer';
  }
  $('autoriser').hidden = etat !== 'autoriser';
  $('changer').hidden = source.type !== 'pc';
  $('rescanner').hidden = etat !== 'pret';
  $('masques').replaceChildren();
  $('listes').replaceChildren();
  $('zone-listes').hidden = true;
  $('aucun').hidden = true;
  if (etat !== 'pret') {
    $('resume').textContent = etat === 'autoriser'
      ? `Dossier « ${source.nomDossier} » : accès à autoriser.`
      : 'Aucun dossier de musique choisi.';
    return;
  }

  const donnees = await lireDonnees(source);
  const presents = new Set(await source.listTracks());
  const meta = (await kv.lire('meta').catch(() => null)) || {};
  const ou = source.type === 'pc' ? `Dossier « ${source.nomDossier} »` : 'Stockage de l’appareil';
  $('resume').textContent = `${ou} : ${presents.size} morceau(x), dont ${donnees.masques.length} retiré(s).`;
  $('aucun').hidden = donnees.masques.length > 0;

  for (const id of donnees.masques) {
    ajouterLigne('masques', (meta[id] && meta[id][0]) || titreParDefaut(id),
      presents.has(id) ? id : `${id} — fichier absent`,
      (frais) => { frais.masques = frais.masques.filter((m) => m !== id); });
  }

  $('zone-listes').hidden = !donnees.listesRetirees.length;
  for (const { dossier, nom } of donnees.listesRetirees) {
    const nombre = [...presents].filter((id) => id.startsWith(`${dossier}/`)).length;
    ajouterLigne('listes', nom, `Dossier « ${dossier} » : ${nombre} morceau(x)`, (frais) => {
      const liste = frais.listesRetirees.find((l) => l.dossier === dossier);
      frais.listesRetirees = frais.listesRetirees.filter((l) => l !== liste);
      if (liste) frais.listes.push(liste);
    });
  }
}

// Une ligne avec un bouton « Remettre », qui applique « remettre » aux données enregistrées.
function ajouterLigne(ou, titre, detail, remettre) {
  const li = document.createElement('li');
  const texte = document.createElement('span');
  texte.textContent = titre;
  const petit = document.createElement('small');
  petit.textContent = detail;
  texte.append(petit);
  const bouton = document.createElement('button');
  bouton.type = 'button';
  bouton.textContent = 'Remettre';
  bouton.addEventListener('click', async () => {
    const frais = await lireDonnees(source);
    remettre(frais);
    await source.writeData(frais);
    prevenir();
    afficher();
  });
  li.append(texte, bouton);
  $(ou).append(li);
}

$('autoriser').addEventListener('click', async () => {
  await source.autoriser().catch(() => false);
  afficher();
});

// Oublie les titres déjà lus : tout le dossier sera relu au prochain lancement.
$('rescanner').addEventListener('click', async () => {
  await kv.effacer('meta').catch(() => {});
  prevenir();
  afficher();
});

$('changer').addEventListener('click', async () => {
  try {
    await source.choisirDossier();
  } catch {
    return; // choix annulé
  }
  prevenir();
  afficher();
});

afficher();
