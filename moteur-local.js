// =====================================================================
//  OENISCAN — moteur sans IA (lecture OCR sur le téléphone + règles)
//  1. Tesseract lit le texte de chaque photo, sur le téléphone.
//  2. Des règles + les dictionnaires (référentiel + fiches validées)
//     rangent le texte dans les champs.
//  3. Les corrections déjà faites dans la base sont réappliquées.
// =====================================================================
import { APPELLATIONS, CEPAGES, DEPARTEMENTS } from './referentiel.js';

export const VERSION_LOCALE = 'local-v1';

// ---------------------------------------------------------------------
// Outils texte
// ---------------------------------------------------------------------
export const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[’']/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();

function levenshtein(a, b) {
  if (a === b) return 0;
  const v = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prec = v[0];
    v[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = v[j];
      v[j] = Math.min(v[j] + 1, v[j - 1] + 1, prec + (a[i - 1] === b[j - 1] ? 0 : 1));
      prec = tmp;
    }
  }
  return v[b.length];
}
const ressemblance = (a, b) => (a || b ? 1 - levenshtein(a, b) / Math.max(a.length, b.length) : 0);

const PETITS_MOTS = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'en', 'sur', 'sous', 'a', 'au', 'aux']);
function casse(s) {
  s = String(s).replace(/\s+/g, ' ').trim();
  if (s !== s.toUpperCase() || !/[A-ZÀ-Ý]/.test(s)) return s;
  return s.toLowerCase().split(' ').map((mot, i) => (i > 0 && PETITS_MOTS.has(mot) ? mot
    : mot.split('-').map((m) => m.replace(/^(d'|l')?(.)/, (_, ap, c) => (ap ?? '') + c.toUpperCase())).join('-'))).join(' ');
}

// ---------------------------------------------------------------------
// Lecture OCR (Tesseract, gratuit, tourne sur le téléphone)
// ---------------------------------------------------------------------
let chargement = null;
function chargerTesseract() {
  if (window.Tesseract) return Promise.resolve();
  if (!chargement) {
    chargement = new Promise((ok, ko) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
      s.onload = ok;
      s.onerror = () => { chargement = null; ko(new Error('Impossible de charger le lecteur de texte (connexion ?)')); };
      document.head.appendChild(s);
    });
  }
  return chargement;
}

// Niveaux de gris + contraste étiré : aide nettement Tesseract sur les étiquettes
async function pretraiter(blob) {
  const img = await createImageBitmap(blob);
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height);
  const px = d.data;
  let min = 255, max = 0;
  for (let i = 0; i < px.length; i += 4) {
    const g = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    px[i] = g;
    if (g < min) min = g;
    if (g > max) max = g;
  }
  const etendue = Math.max(1, max - min);
  for (let i = 0; i < px.length; i += 4) {
    const g = ((px[i] - min) * 255) / etendue;
    px[i] = px[i + 1] = px[i + 2] = g;
  }
  ctx.putImageData(d, 0, 0);
  return c;
}

/** photos : [{ code: 'avant-1', blob }] → [{ photo, texte }] */
export async function lirePhotos(photos, progression = () => {}) {
  progression('Chargement du lecteur de texte…');
  await chargerTesseract();
  const worker = await window.Tesseract.createWorker('fra');
  const textes = [];
  try {
    for (const [i, p] of photos.entries()) {
      progression(`Lecture de la photo ${i + 1}/${photos.length}…`);
      const { data } = await worker.recognize(await pretraiter(p.blob));
      textes.push({ photo: p.code, texte: (data.text ?? '').trim() });
    }
  } finally {
    await worker.terminate();
  }
  return textes;
}

// ---------------------------------------------------------------------
// Connaissances tirées de la base (ce qui fait progresser le moteur)
// ---------------------------------------------------------------------
export async function chargerConnaissances(sb, exclureScanId = null) {
  // exclureScanId : pour le banc d'essai, on retire ce que la bouteille testée
  // a elle-même apporté à la base (sinon le moteur « tricherait »).
  let reqVins = sb.from('vins').select('domaine, appellation, cepage').limit(5000);
  let reqCorr = sb.from('detections').select('champ, valeur_detectee, valeur_finale').eq('statut', 'corrige').limit(5000);
  if (exclureScanId) {
    reqVins = reqVins.neq('scan_id', exclureScanId);
    reqCorr = reqCorr.neq('scan_id', exclureScanId);
  }
  const [{ data: vins }, { data: corr }] = await Promise.all([reqVins, reqCorr]);
  const uniques = (liste) => [...new Map(liste.filter(Boolean).map((v) => [norm(v), v.trim()])).values()];
  const cepagesBase = (vins ?? []).flatMap((v) => String(v.cepage ?? '').split(/[,/;]| et /));
  const corrections = new Map();
  for (const c of corr ?? []) {
    if (c.valeur_detectee) corrections.set(`${c.champ}|${norm(c.valeur_detectee)}`, c.valeur_finale ?? '');
  }
  return {
    domaines: uniques((vins ?? []).map((v) => v.domaine)),
    appellations: uniques([...APPELLATIONS, ...(vins ?? []).map((v) => v.appellation)]),
    cepages: uniques([...CEPAGES, ...cepagesBase]),
    corrections,
  };
}

// ---------------------------------------------------------------------
// Rangement du texte dans les champs
// ---------------------------------------------------------------------
export function extraireChamps(textes, savoir) {
  const lignes = [];
  for (const t of textes) {
    for (const brut of t.texte.split('\n')) {
      const txt = brut.replace(/\s+/g, ' ').trim();
      if (txt.length > 1) lignes.push({ txt, n: norm(txt), photo: t.photo });
    }
  }
  // l'avant d'abord
  lignes.sort((a, b) => (a.photo.startsWith('avant') === b.photo.startsWith('avant') ? 0 : a.photo.startsWith('avant') ? -1 : 1));
  const tout = ' ' + lignes.map((l) => l.n).join(' ') + ' ';
  const res = new Map();
  const poser = (champ, valeur, confiance, photo) => {
    valeur = String(valeur ?? '').trim();
    if (!valeur) return;
    const actuel = res.get(champ);
    if (!actuel || confiance > actuel.confiance) res.set(champ, { champ, valeur, confiance: Math.min(1, confiance), photo });
  };
  const chercher = (regex) => {
    for (const l of lignes) {
      const m = l.txt.match(regex);
      if (m) return { m, l };
    }
    return null;
  };
  const ligneDe = (motNorm) => lignes.find((l) => (' ' + l.n + ' ').includes(' ' + motNorm + ' '))?.photo ?? '';

  // Millésime : l'année la plus fréquente
  const annees = new Map();
  const anneeMax = new Date().getFullYear();
  for (const l of lignes) {
    for (const m of l.txt.matchAll(/\b(19[5-9]\d|20[0-4]\d)\b/g)) {
      if (Number(m[1]) > anneeMax || /depuis|fond[ée]|since|t[ée]l|lot/i.test(l.txt)) continue;
      const a = annees.get(m[1]) ?? { n: 0, photo: l.photo };
      a.n++;
      annees.set(m[1], a);
    }
  }
  const [annee, infoAnnee] = [...annees.entries()].sort((a, b) => b[1].n - a[1].n)[0] ?? [];
  if (annee) poser('millesime', annee, 0.6 + 0.1 * Math.min(infoAnnee.n - 1, 3), infoAnnee.photo);

  // Degré
  let r = chercher(/(\d{1,2}(?:[.,]\d{1,2})?)\s*%\s*(?:vol|alc)/i) ?? chercher(/(?:alc\.?|alcool)\s*:?\s*(\d{1,2}(?:[.,]\d)?)\s*%/i);
  if (r) {
    const v = Number(r.m[1].replace(',', '.'));
    if (v >= 5 && v <= 23) poser('volume_alcool', String(v), 0.85, r.l.photo);
  }

  // Format
  r = chercher(/(\d{2,3}(?:[.,]5)?)\s*c\s?l\b/i);
  if (r) poser('format', `${r.m[1].replace('.', ',')} cl`, 0.85, r.l.photo);
  else if ((r = chercher(/\b(\d{3,4})\s*m\s?l\b/i))) poser('format', `${Number(r.m[1]) / 10} cl`.replace('.', ','), 0.8, r.l.photo);
  else if ((r = chercher(/\b(0[.,]375|0[.,]75|1[.,]5|3)\s*l\b/i))) poser('format', `${Number(r.m[1].replace(',', '.')) * 100} cl`.replace('.', ','), 0.75, r.l.photo);

  // Code postal, ville, département, région, adresse
  r = chercher(/\b(\d{5})\s+([A-ZÀ-Ýa-zà-ÿ][A-Za-zÀ-ÿ'’\- ]{1,40})/);
  if (r) {
    const cp = r.m[1];
    const code = cp.startsWith('20') ? (Number(cp) < 20200 ? '2A' : '2B') : cp.slice(0, 2);
    if (DEPARTEMENTS[code]) {
      poser('cp', cp, 0.8, r.l.photo);
      const ville = r.m[2].split(/\s[-–]\s|,|\bfrance\b/i)[0];
      poser('ville', casse(ville), 0.7, r.l.photo);
      poser('departement', DEPARTEMENTS[code][0], 0.7, 'deduit');
      poser('region', DEPARTEMENTS[code][1], 0.7, 'deduit');
      poser('pays', 'France', 0.7, 'deduit');
      const rue = /\b(rue|route|chemin|avenue|av\.|place|lieu[- ]dit|quartier|impasse|boulevard|bd|all[ée]e|hameau)\b/i;
      const avant = r.l.txt.slice(0, r.l.txt.indexOf(cp)).replace(/[,\s–-]+$/, '');
      if (rue.test(avant)) poser('adresse', avant.split(/,\s*/).filter((p) => rue.test(p) || /^\d/.test(p)).join(', ') || avant, 0.55, r.l.photo);
      else {
        const i = lignes.indexOf(r.l);
        if (i > 0 && rue.test(lignes[i - 1].txt)) poser('adresse', lignes[i - 1].txt, 0.5, lignes[i - 1].photo);
      }
    }
  }
  if (/ (produit de france|product of france|vin de france) /.test(tout)) poser('pays', 'France', 0.9, ligneDe('france'));

  // Couleur
  const couleurs = [['rouge', 'Rouge'], ['blanc', 'Blanc'], ['rose', 'Rosé']];
  for (const [mot, val] of couleurs) {
    if (tout.includes(` vin ${mot} `)) poser('couleur', val, 0.85, ligneDe(mot));
  }
  if (!res.has('couleur')) {
    // mot seul, hors des lignes de nom (« Château la Rose », « Clos Blanc »…)
    const nomPropre = /\b(domaine|ch[aâ]teau|clos|mas|maison|cuv[ée]e)\b/i;
    const texteLibre = ' ' + lignes.filter((l) => !nomPropre.test(l.txt)).map((l) => l.n).join(' ') + ' ';
    for (const [mot, val] of couleurs) if (texteLibre.includes(` ${mot} `)) poser('couleur', val, 0.5, ligneDe(mot));
  }

  // Appellation
  const dictAppel = savoir.appellations.map((a) => ({ v: a, n: norm(a) })).sort((a, b) => b.n.length - a.n.length);
  const meilleureRessemblance = (texteNorm, dict) => {
    let best = null;
    for (const e of dict) {
      if (Math.abs(e.n.length - texteNorm.length) > 3) continue;
      const s = ressemblance(texteNorm, e.n);
      if (!best || s > best.s) best = { v: e.v, s };
    }
    return best;
  };
  r = chercher(/appellation\s+(.+?)\s+(?:contr[oô]l[ée]e|prot[ée]g[ée]e|d['’ ]origine)/i);
  if (r) {
    const b = meilleureRessemblance(norm(r.m[1]), dictAppel);
    if (b && b.s >= 0.75) poser('appellation', b.v, 0.9, r.l.photo);
    else poser('appellation', casse(r.m[1]), 0.6, r.l.photo);
  }
  if (!res.has('appellation')) {
    const e = dictAppel.find((x) => tout.includes(' ' + x.n + ' '));
    if (e) poser('appellation', e.v, e.n.length <= 6 ? 0.6 : 0.8, ligneDe(e.n));
  }
  if (!res.has('appellation')) {
    let best = null;
    for (const l of lignes) {
      const mots = l.n.split(' ');
      for (let i = 0; i < mots.length; i++) {
        for (let k = 1; k <= 4 && i + k <= mots.length; k++) {
          const b = meilleureRessemblance(mots.slice(i, i + k).join(' '), dictAppel);
          if (b && (!best || b.s > best.s)) best = { ...b, photo: l.photo };
        }
      }
    }
    if (best && best.s >= 0.82) poser('appellation', best.v, best.s * 0.8, best.photo);
  }

  // Cru
  r = null;
  for (const motif of [/premier grand cru class[ée]/i, /grand cru class[ée]/i, /cru bourgeois/i, /cru class[ée]/i, /cru artisan/i, /premier cru|1er cru/i, /grand cru/i]) {
    if ((r = chercher(new RegExp('\\b(' + motif.source + ')(?![\\wÀ-ÿ])', 'i')))) break;
  }
  if (r) poser('cru', casse(r.m[1].toUpperCase()).replace(/^1er/i, 'Premier'), 0.8, r.l.photo);

  // Domaine : d'abord les domaines déjà connus, sinon les mots-clés
  const dictDom = savoir.domaines.map((d) => ({ v: d, n: norm(d) })).filter((d) => d.n.length > 3).sort((a, b) => b.n.length - a.n.length);
  const connu = dictDom.find((d) => tout.includes(' ' + d.n + ' '));
  if (connu) poser('domaine', connu.v, 0.9, ligneDe(connu.n.split(' ')[0]));
  else {
    const cle = /\b(domaine|ch[aâ]teau|clos|mas|maison|caves?|vignobles?|cellier|bodega)\b/i;
    for (const l of lignes) {
      if (/mis(e)? en bouteilles?/i.test(l.txt) && !/\bpar\b/i.test(l.txt)) continue;
      const m = l.txt.match(cle);
      if (!m) continue;
      const brut = l.txt.slice(m.index).split(/[,–(]|\s-\s|\s[àa]\s|\d/)[0].split(' ').slice(0, 6).join(' ');
      if (norm(brut).split(' ').length < 2) continue;
      const b = meilleureRessemblance(norm(brut), dictDom);
      if (b && b.s >= 0.85) poser('domaine', b.v, 0.85, l.photo);
      else poser('domaine', casse(brut), 0.6, l.photo);
      break;
    }
  }

  // Cuvée
  r = chercher(/cuv[ée]e\s*[:«"“]?\s*([^»"”\n]{2,40})/i);
  if (r) poser('cuvee', casse(r.m[1].replace(/[».,;]+$/, '')), 0.6, r.l.photo);

  // Cépages
  const trouves = [];
  for (const c of savoir.cepages.map((x) => ({ v: x, n: norm(x) })).sort((a, b) => b.n.length - a.n.length)) {
    if (c.n.length < 3 || !tout.includes(' ' + c.n + ' ')) continue;
    if (trouves.some((t) => (' ' + t.n + ' ').includes(' ' + c.n + ' '))) continue;
    trouves.push(c);
  }
  if (trouves.length) poser('cepage', trouves.map((t) => t.v).join(', '), 0.75, ligneDe(trouves[0].n.split(' ')[0]));

  // Vigneron (prénom + NOM)
  r = chercher(/\b(?:par|famille|vigneron?s?|propri[ée]taires?(?:[- ]r[ée]coltants?)?)\s*:?\s+([A-ZÀ-Ý][a-zà-ÿ]+(?:-[A-ZÀ-Ý][a-zà-ÿ]+)?)\s+([A-ZÀ-Ý]{2,}(?:[- ][A-ZÀ-Ý]{2,})?)\b/);
  if (r) {
    poser('vigneron_prenom', r.m[1], 0.5, r.l.photo);
    poser('vigneron_nom', casse(r.m[2]), 0.5, r.l.photo);
  }

  // Autres mentions (hors fiche)
  if ((r = chercher(/mis(e)? en bouteilles?.*/i))) poser('mise_en_bouteille', r.m[0], 0.7, r.l.photo);
  if ((r = chercher(/contient des sulfites|contains sulph?fites/i))) poser('sulfites', 'Contient des sulfites', 0.9, r.l.photo);
  if ((r = chercher(/agriculture biologique|\bbio\b|demeter|biodyvin/i))) poser('mention_bio', r.m[0].toLowerCase() === 'bio' ? 'Bio' : casse(r.m[0]), 0.7, r.l.photo);
  if ((r = chercher(/haute valeur environnementale|\bHVE\b/i))) poser('certification', 'HVE', 0.8, r.l.photo);
  if ((r = chercher(/m[ée]daille\s+d['’]?\s?(or|argent|bronze)/i))) poser('medaille', `Médaille d'${r.m[1].toLowerCase()}`, 0.7, r.l.photo);
  if ((r = chercher(/\b(brut nature|extra brut|brut|demi-sec|moelleux|liquoreux)\b/i))) poser('sucrosite', casse(r.m[1].toUpperCase()), 0.6, r.l.photo);
  if ((r = chercher(/cr[ée]mant|champagne|p[ée]tillant|mousseux|m[ée]thode traditionnelle/i))) poser('type_vin', 'effervescent', 0.65, r.l.photo);
  if ((r = chercher(/\b(?:lot\s*(?:n°|:)?\s*([A-Z0-9]{3,})|L\s?(\d{3,}))\b/i))) poser('numero_lot', r.m[1] ?? r.m[2], 0.6, r.l.photo);
  if ((r = chercher(/(?:https?:\/\/)?(www\.[a-z0-9\-.]+\.[a-z]{2,})/i))) poser('site_web', r.m[1].toLowerCase(), 0.85, r.l.photo);
  if ((r = chercher(/(?:\+33\s?|\b0)[1-9](?:[\s.]?\d{2}){4}\b/))) poser('telephone', r.m[0], 0.8, r.l.photo);
  if ((r = chercher(/[ée]lev[ée]\s+(?:\d+\s+mois\s+)?en\s+(?:f[uû]ts?|barriques?|cuves?)[^.\n]*/i))) poser('elevage', r.m[0], 0.6, r.l.photo);
  if ((r = chercher(/servir\s+(?:à|a|entre)[^.\n]*/i))) poser('temperature_service', r.m[0], 0.6, r.l.photo);

  // Corrections déjà apprises : « lu X, c'était Y »
  for (const c of res.values()) {
    const juste = savoir.corrections.get(`${c.champ}|${norm(c.valeur)}`);
    if (juste !== undefined) {
      if (juste) { c.valeur = juste; c.confiance = Math.max(c.confiance, 0.9); }
      else res.delete(c.champ);
    }
  }

  return [...res.values()].map((c) => ({ ...c, confiance: Number(c.confiance.toFixed(2)) }));
}

/** Tout en un : photos → { texte_brut, champs } */
export async function analyserSansIA(photos, savoir, progression) {
  const texte_brut = await lirePhotos(photos, progression);
  progression?.('Rangement des informations…');
  return { texte_brut, champs: extraireChamps(texte_brut, savoir) };
}
