// =====================================================================
//  OENISCAN — application Android (Capacitor)
// =====================================================================
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { analyserSansIA, chargerConnaissances, norm, estNatif, VERSION_LOCALE } from './moteur-local.js';
import './styles.css';

const VERSION = __VERSION__; // lu dans package.json au moment du build
const sb = createClient(SUPABASE_URL, SUPABASE_KEY);
const BUCKET = 'etiquettes';

// Colonnes de la table vins (format Œnoleptica)
const CHAMPS = [
  { cle: 'domaine', label: 'Domaine' },
  { cle: 'cuvee', label: 'Cuvée' },
  { cle: 'cru', label: 'Cru' },
  { cle: 'appellation', label: 'Appellation' },
  { cle: 'millesime', label: 'Millésime' },
  { cle: 'couleur', label: 'Couleur' },
  { cle: 'cepage', label: 'Cépage' },
  { cle: 'volume_alcool', label: 'Degré (% vol.)' },
  { cle: 'format', label: 'Format' },
  { cle: 'vigneron_prenom', label: 'Prénom du vigneron' },
  { cle: 'vigneron_nom', label: 'Nom du vigneron' },
  { cle: 'adresse', label: 'Adresse' },
  { cle: 'cp', label: 'Code postal' },
  { cle: 'ville', label: 'Ville' },
  { cle: 'departement', label: 'Département' },
  { cle: 'region', label: 'Région' },
  { cle: 'pays', label: 'Pays' },
];
const CLES_FICHE = CHAMPS.map((c) => c.cle);
const CHAMPS_CLES = ['domaine', 'cuvee', 'appellation', 'millesime', 'couleur']; // pour juger si le moteur est prêt
const STATUTS = {
  brouillon: 'Incomplet', en_attente: 'À lire', en_cours: 'Lecture…', analyse: 'À vérifier', valide: 'Validé', erreur: 'À relire',
};
const MOTEURS = { ia: '🤖 Avec IA', local: '🔍 Sans IA' };
const LIBELLE_MOTEUR = { ia: '🤖 Rangé par l\'IA', local: '🔍 Lu sans IA (ML Kit)' };

const app = document.getElementById('app');
const couche = document.getElementById('couche');
let moi = null;            // { id, pseudo }
let filtre = 'tous';
const urls = new Map();    // cache des URL signées des photos
// Choix « Avec IA / Sans IA » : ML Kit lit toujours l'étiquette ; « Avec IA » demande en plus
// un affinage du rangement par Gemini, fait en arrière-plan quand Gemini répond.
let moteurChoisi = 'ia';
try { moteurChoisi = localStorage.getItem('oeniscan.moteur') === 'local' ? 'local' : 'ia'; } catch { /* rien */ }
const memoriserMoteur = (m) => { moteurChoisi = m; try { localStorage.setItem('oeniscan.moteur', m); } catch { /* rien */ } };
const heure = (d) => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

// ---------------------------------------------------------------------
// Outils
// ---------------------------------------------------------------------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const libelle = (cle) => CHAMPS.find((c) => c.cle === cle)?.label ?? cle.replace(/_/g, ' ').replace(/^./, (m) => m.toUpperCase());
const date = (d) => d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const classeCouleur = (c) => ({ rouge: 'rouge', blanc: 'blanc', 'rosé': 'rose', rose: 'rose' }[String(c ?? '').toLowerCase()] ?? '');
const valeurAffichee = (d) => (d.statut === 'a_verifier' ? d.valeur_detectee : d.valeur_finale) ?? '';

let minuteurToast;
function toast(msg, erreur = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'toast visible' + (erreur ? ' erreur' : '');
  clearTimeout(minuteurToast);
  minuteurToast = setTimeout(() => (t.className = 'toast'), 3200);
}

function attente(msg, detail = '') {
  couche.className = 'couche centre';
  couche.hidden = false;
  couche.innerHTML = `<div class="attente"><div class="roue"></div><p>${esc(msg)}</p>${detail ? `<small>${esc(detail)}</small>` : ''}</div>`;
  couche.onclick = null;
}
function fermerCouche() { couche.hidden = true; couche.innerHTML = ''; couche.onclick = null; }

async function urlsSignees(chemins) {
  const manquants = [...new Set(chemins.filter((c) => c && !urls.has(c)))];
  if (manquants.length) {
    const { data } = await sb.storage.from(BUCKET).createSignedUrls(manquants, 3600);
    (data ?? []).forEach((d) => d.signedUrl && urls.set(d.path, d.signedUrl));
  }
  return chemins.map((c) => urls.get(c) ?? '');
}

function voirPhoto(url) {
  if (!url) return;
  couche.className = 'couche centre';
  couche.hidden = false;
  couche.innerHTML = `<div class="visionneuse"><img src="${esc(url)}" alt=""></div>`;
  couche.onclick = fermerCouche;
}

async function compresser(fichier, max = 1600, qualite = 0.82) {
  const img = await createImageBitmap(fichier);
  const r = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * r);
  c.height = Math.round(img.height * r);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob(ok, 'image/jpeg', qualite));
}

function entete(titre, retour = false) {
  return `<header class="entete">
    ${retour ? '<button class="btn-icone" data-retour aria-label="Retour">‹</button>' : '<img class="logo" src="icons/logo.svg" alt="">'}
    <h1>${esc(titre)}</h1>
    <button class="btn-icone" data-menu aria-label="Menu">⋯</button>
  </header>`;
}
function lierEntete() {
  app.querySelector('[data-retour]')?.addEventListener('click', () => (history.length > 1 ? history.back() : (location.hash = '#/')));
  app.querySelector('[data-menu]')?.addEventListener('click', ouvrirMenu);
}

// ---------------------------------------------------------------------
// Navigation
// ---------------------------------------------------------------------
async function router() {
  fermerCouche();
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return vueConnexion();
  if (!moi) {
    const { data } = await sb.from('profils').select('id, pseudo').eq('id', session.user.id).single();
    moi = data ?? { id: session.user.id, pseudo: session.user.email };
    setTimeout(() => file.lancer(), 1500); // rattrape ce qui attend depuis la dernière ouverture
  }
  const h = location.hash || '#/';
  window.scrollTo(0, 0);
  if (h.startsWith('#/scan/')) return vueDetail(Number(h.split('/')[2]));
  if (h === '#/nouveau') return vueNouveau();
  if (h === '#/stats') return vueStats();
  return vueListe();
}
window.addEventListener('hashchange', router);
sb.auth.onAuthStateChange((evt) => { if (evt === 'SIGNED_OUT') { moi = null; router(); } });

// ---------------------------------------------------------------------
// Connexion
// ---------------------------------------------------------------------
function vueConnexion() {
  app.innerHTML = `<section class="connexion">
    <img src="icons/logo.svg" alt="">
    <h1>Oeniscan</h1>
    <p>Apprendre à lire les étiquettes de vin, ensemble.</p>
    <form id="form-connexion">
      <input class="saisie" type="email" name="email" placeholder="Adresse e-mail" autocomplete="email" required>
      <input class="saisie" type="password" name="mdp" placeholder="Mot de passe" autocomplete="current-password" required>
      <button class="btn plein" type="submit">Se connecter</button>
    </form>
  </section>`;
  app.querySelector('#form-connexion').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const bouton = e.target.querySelector('button');
    bouton.disabled = true;
    const { error } = await sb.auth.signInWithPassword({ email: f.get('email').trim(), password: f.get('mdp') });
    bouton.disabled = false;
    if (error) return toast('Connexion refusée : vérifie l\'e-mail et le mot de passe', true);
    router();
  });
}

// ---------------------------------------------------------------------
// Menu
// ---------------------------------------------------------------------
function ouvrirMenu() {
  couche.className = 'couche';
  couche.hidden = false;
  couche.innerHTML = `<div class="feuille">
    <h2>Menu</h2>
    <label class="aide" for="pseudo">Ton pseudo (visible par les autres testeurs)</label>
    <input class="saisie" id="pseudo" value="${esc(moi.pseudo)}">
    <button class="btn secondaire" id="m-pseudo">Enregistrer le pseudo</button>
    <button class="btn secondaire" id="m-stats">📊 Fiabilité des moteurs</button>
    <button class="btn danger" id="m-sortie">Se déconnecter</button>
    <div class="version">Oeniscan · ${esc(VERSION)}</div>
  </div>`;
  couche.onclick = (e) => { if (e.target === couche) fermerCouche(); };
  couche.querySelector('#m-pseudo').onclick = async () => {
    const pseudo = couche.querySelector('#pseudo').value.trim();
    if (!pseudo) return;
    const { error } = await sb.from('profils').update({ pseudo }).eq('id', moi.id);
    if (error) return toast('Impossible d\'enregistrer le pseudo', true);
    moi.pseudo = pseudo;
    toast('Pseudo enregistré');
  };
  couche.querySelector('#m-stats').onclick = () => { fermerCouche(); location.hash = '#/stats'; };
  couche.querySelector('#m-sortie').onclick = () => sb.auth.signOut();
}

// ---------------------------------------------------------------------
// Liste des scans
// ---------------------------------------------------------------------
// Fiabilité IA : % de champs clés non corrigés sur les 50 derniers scans validés par l'IA
async function fiabiliteIA() {
  const { data } = await sb.from('stats_champs').select('*').eq('moteur', 'ia');
  const cles = (data ?? []).filter((l) => CHAMPS_CLES.includes(l.champ));
  const total = cles.reduce((t, l) => t + Number(l.total), 0);
  const corr = cles.reduce((t, l) => t + Number(l.corrections), 0);
  return { lignes: data ?? [], fiabilite: total ? 100 - (100 * corr) / total : null };
}
// Fiabilité sans IA : % de champs clés justes au banc d'essai (version actuelle du moteur)
async function fiabiliteLocale() {
  const { data } = await sb.from('stats_banc').select('*').eq('version', VERSION_LOCALE);
  const cles = (data ?? []).filter((l) => CHAMPS_CLES.includes(l.champ));
  const total = cles.reduce((t, l) => t + Number(l.total), 0);
  const justes = cles.reduce((t, l) => t + Number(l.justes), 0);
  const nbScans = Math.max(0, ...(data ?? []).map((l) => Number(l.nb_scans)));
  return { lignes: data ?? [], fiabilite: total ? (100 * justes) / total : null, nbScans };
}
function verdict(fiab, nb, objectif) {
  if (fiab === null || nb < 10) return '<span class="verdict moyen">En rodage</span>';
  if (fiab >= 95 && nb >= 50) return `<span class="verdict ok">${objectif}</span>`;
  if (fiab >= 80) return '<span class="verdict moyen">En progrès</span>';
  return '<span class="verdict ko">Pas prêt</span>';
}
const pct = (v) => (v === null ? '–' : Math.round(v) + ' %');

async function vueListe() {
  app.innerHTML = entete('Oeniscan') + `<div class="page">
    <div class="bandeau" id="bandeau"><div><b>…</b><span>scans</span></div></div>
    <div class="filtres">
      <button data-f="tous" class="${filtre === 'tous' ? 'actif' : ''}">Tous</button>
      <button data-f="miens" class="${filtre === 'miens' ? 'actif' : ''}">Les miens</button>
    </div>
    <ul class="liste" id="liste"><li class="vide">Chargement…</li></ul>
  </div>
  <button class="fab" id="fab" aria-label="Nouveau scan">+</button>`;
  lierEntete();
  app.querySelector('#fab').onclick = () => (location.hash = '#/nouveau');
  app.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { filtre = b.dataset.f; vueListe(); }));

  // Bandeau
  Promise.all([
    sb.from('scans').select('id', { count: 'exact', head: true }),
    sb.from('scans').select('id', { count: 'exact', head: true }).eq('statut', 'valide'),
    sb.from('scans').select('id', { count: 'exact', head: true }).eq('auteur', moi.id),
    fiabiliteIA(),
    fiabiliteLocale(),
  ]).then(([tous, valides, miens, ia, local]) => {
    const el = document.getElementById('bandeau');
    if (!el) return;
    el.innerHTML = `
      <div><b>${tous.count ?? 0}</b><span>scans</span></div>
      <div><b>${valides.count ?? 0}</b><span>validés</span></div>
      <div><b>${miens.count ?? 0}</b><span>par toi</span></div>
      <div><b>${pct(ia.fiabilite)}</b><span>fiabilité IA</span></div>
      <div><b>${pct(local.fiabilite)}</b><span>sans IA</span><br>${verdict(local.fiabilite, local.nbScans, 'Autonome')}</div>`;
    el.onclick = () => (location.hash = '#/stats');
  });

  // Liste
  let req = sb.from('scans')
    .select('id, statut, moteur, ia_statut, cree_le, auteur, profils(pseudo), photos(chemin, face, rang), detections(champ, valeur_detectee, valeur_finale, statut)')
    .eq('photos.face', 'avant').eq('photos.rang', 1)
    .in('detections.champ', ['domaine', 'cuvee', 'appellation', 'millesime', 'couleur'])
    .order('cree_le', { ascending: false }).limit(200);
  if (filtre === 'miens') req = req.eq('auteur', moi.id);
  const { data: scans, error } = await req;
  const liste = document.getElementById('liste');
  if (!liste) return;
  if (error) { liste.innerHTML = `<li class="vide">Erreur de chargement : ${esc(error.message)}</li>`; return; }
  if (!scans.length) { liste.innerHTML = '<li class="vide">Aucun scan pour l\'instant.<br>Appuie sur + pour scanner ta première bouteille.</li>'; return; }

  const vignettes = await urlsSignees(scans.map((s) => s.photos[0]?.chemin));
  liste.innerHTML = scans.map((s, i) => {
    const v = {};
    s.detections.forEach((d) => (v[d.champ] = valeurAffichee(d)));
    const sous = [v.cuvee, v.appellation].filter(Boolean).join(' · ');
    return `<li class="scan" data-id="${s.id}">
      <div class="vignette" style="background-image:url('${esc(vignettes[i])}')"></div>
      <div class="infos">
        <div class="titre"><i class="pastille ${classeCouleur(v.couleur)}"></i><span>${esc(v.domaine || (s.statut === 'valide' ? 'Domaine non renseigné' : 'Scan n° ' + s.id))}</span>${v.millesime ? `<span>${esc(v.millesime)}</span>` : ''}</div>
        <div class="sous">${esc(sous || '—')}</div>
        <div class="meta">${s.moteur === 'local' ? '🔍' : '🤖'} ${esc(s.profils?.pseudo ?? '?')} · ${date(s.cree_le)}${s.ia_statut === 'en_attente' && s.statut === 'analyse' ? ' · <span class="pastille-ia">IA en file</span>' : ''}</div>
      </div>
      <span class="statut ${s.statut}">${STATUTS[s.statut]}</span>
    </li>`;
  }).join('');
  liste.querySelectorAll('.scan').forEach((li) => (li.onclick = () => (location.hash = '#/scan/' + li.dataset.id)));
}

// ---------------------------------------------------------------------
// Nouveau scan
// ---------------------------------------------------------------------
function vueNouveau() {
  const photos = { avant: [null, null, null], arriere: [null, null, null] };
  let sansContre = false;

  app.innerHTML = entete('Nouveau scan', true) + `<div class="page">
    <div class="switch" role="group" aria-label="Moteur d'analyse">
      <button type="button" data-moteur="ia" class="${moteurChoisi === 'ia' ? 'actif' : ''}">${MOTEURS.ia}</button>
      <button type="button" data-moteur="local" class="${moteurChoisi === 'local' ? 'actif' : ''}">${MOTEURS.local}</button>
    </div>
    <p class="aide" id="aide-moteur"></p>
    <p class="aide">Prends jusqu'à 3 photos par face, sous des angles différents (de face, un peu à gauche, un peu à droite). Minimum : 1 photo avant et 1 photo arrière.</p>
    ${['avant', 'arriere'].map((face) => `
      <section class="face" data-face="${face}">
        <h2>${face === 'avant' ? 'Étiquette avant' : 'Contre-étiquette'}</h2>
        <div class="cases">
          ${[0, 1, 2].map((i) => `
            <label class="case" data-i="${i}">
              <span class="libelle"><b>+</b>Photo ${i + 1}</span>
              <input type="file" accept="image/*" capture="environment">
            </label>`).join('')}
        </div>
        ${face === 'arriere' ? '<label class="coche"><input type="checkbox" id="sans-contre"> Pas de contre-étiquette sur cette bouteille</label>' : ''}
      </section>`).join('')}
    <div class="actions"><button class="btn plein" id="analyser" disabled>Analyser l'étiquette</button></div>
  </div>`;
  lierEntete();

  const bouton = app.querySelector('#analyser');
  const aideMoteur = () => {
    app.querySelector('#aide-moteur').textContent = moteurChoisi === 'ia'
      ? 'ML Kit lit l\'étiquette sur ton téléphone et tu as le résultat tout de suite. Gemini affine ensuite le rangement en arrière-plan, dès qu\'il répond.'
      : 'ML Kit lit l\'étiquette sur ton téléphone, hors ligne. Le texte est rangé par des règles et par ce que la base a appris. Aucun service d\'IA externe.';
  };
  aideMoteur();
  app.querySelectorAll('[data-moteur]').forEach((b) => (b.onclick = () => {
    memoriserMoteur(b.dataset.moteur);
    app.querySelectorAll('[data-moteur]').forEach((x) => x.classList.toggle('actif', x === b));
    aideMoteur();
  }));
  const majBouton = () => {
    const okAvant = photos.avant.some(Boolean);
    const okArriere = sansContre || photos.arriere.some(Boolean);
    bouton.disabled = !(okAvant && okArriere);
  };

  app.querySelectorAll('.face').forEach((sec) => {
    const face = sec.dataset.face;
    sec.querySelectorAll('.case').forEach((caseEl) => {
      const i = Number(caseEl.dataset.i);
      const input = caseEl.querySelector('input');
      input.addEventListener('change', async () => {
        const f = input.files?.[0];
        if (!f) return;
        try {
          photos[face][i] = await compresser(f);
        } catch {
          return toast('Photo illisible, réessaie', true);
        }
        caseEl.style.backgroundImage = `url('${URL.createObjectURL(photos[face][i])}')`;
        caseEl.classList.add('remplie');
        if (!caseEl.querySelector('.retirer')) {
          const x = document.createElement('button');
          x.className = 'retirer';
          x.type = 'button';
          x.textContent = '×';
          x.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            photos[face][i] = null;
            input.value = '';
            caseEl.style.backgroundImage = '';
            caseEl.classList.remove('remplie');
            x.remove();
            majBouton();
          };
          caseEl.appendChild(x);
        }
        majBouton();
      });
    });
  });
  app.querySelector('#sans-contre').addEventListener('change', (e) => { sansContre = e.target.checked; majBouton(); });

  bouton.onclick = async () => {
    const aEnvoyer = [];
    for (const face of ['avant', 'arriere']) {
      if (face === 'arriere' && sansContre) continue;
      photos[face].filter(Boolean).forEach((blob, k) => aEnvoyer.push({ face, rang: k + 1, blob }));
    }
    let scanId = null;
    try {
      attente('Création du scan…');
      const avecIA = moteurChoisi === 'ia';
      const { data: scan, error } = await sb.from('scans')
        .insert({ sans_contre_etiquette: sansContre, moteur: 'local', ia_statut: avecIA ? 'en_attente' : null })
        .select('id').single();
      if (error) throw error;
      scanId = scan.id;

      const lignes = [];
      for (const [n, p] of aEnvoyer.entries()) {
        attente(`Envoi des photos (${n + 1}/${aEnvoyer.length})…`);
        const chemin = `${moi.id}/${scanId}/${p.face}-${p.rang}.jpg`;
        const { error: e2 } = await sb.storage.from(BUCKET).upload(chemin, p.blob, { contentType: 'image/jpeg', upsert: false });
        if (e2) throw e2;
        lignes.push({ scan_id: scanId, face: p.face, rang: p.rang, chemin });
      }
      const { error: e3 } = await sb.from('photos').insert(lignes);
      if (e3) throw e3;
      await sb.from('scans').update({ statut: 'en_attente' }).eq('id', scanId);

      // 1. Lecture immédiate sur le téléphone (ML Kit + règles)
      await lireScan(scanId, aEnvoyer.map((p) => ({ code: `${p.face}-${p.rang}`, blob: p.blob })));
      location.replace('#/scan/' + scanId);
      // 2. Affinage IA en arrière-plan, sans bloquer l'écran
      if (avecIA) file.lancer();
    } catch (e) {
      fermerCouche();
      toast('Erreur : ' + (e.message ?? e), true);
      if (scanId) location.replace('#/scan/' + scanId);
    }
  };
}

// ---------------------------------------------------------------------
// Lecture sans IA (ML Kit + règles), sur le téléphone : écrit le résultat dans la base
// ---------------------------------------------------------------------
async function blobsDuScan(photos) {
  const liens = await urlsSignees(photos.map((p) => p.chemin));
  return Promise.all(photos.map(async (p, i) => ({ code: `${p.face}-${p.rang}`, blob: await (await fetch(liens[i])).blob() })));
}

async function lireScan(scanId, photos, { silencieux = false } = {}) {
  const afficher = (m, d) => { if (!silencieux) attente(m, d); };
  try {
    afficher('Préparation de la lecture…');
    const savoir = await chargerConnaissances(sb);
    const { texte_brut, champs } = await analyserSansIA(photos, savoir, (m) => afficher(m, 'Lecture sur le téléphone'));
    afficher('Enregistrement…');
    const { error: e1 } = await sb.from('detections').delete().eq('scan_id', scanId);
    if (e1) throw e1;
    if (champs.length) {
      const { error: e2 } = await sb.from('detections').insert(champs.map((c) => ({
        scan_id: scanId, champ: c.champ, valeur_detectee: c.valeur, confiance: c.confiance,
        photo_source: c.photo, hors_schema: !CLES_FICHE.includes(c.champ),
      })));
      if (e2) throw e2;
    }
    const { error: e3 } = await sb.from('scans').update({
      statut: 'analyse', moteur: 'local', texte_brut, modele: VERSION_LOCALE, erreur: null,
      tokens_entree: null, tokens_sortie: null, analyse_le: new Date().toISOString(),
    }).eq('id', scanId);
    if (e3) throw e3;
    if (!silencieux) { fermerCouche(); toast(`${champs.length} champs lus`); }
    return true;
  } catch (e) {
    // Le scan reste « à relire » : il sera relu automatiquement à la prochaine ouverture
    await sb.from('scans').update({ statut: 'erreur', erreur: 'Lecture : ' + (e.message ?? e) }).eq('id', scanId);
    if (!silencieux) { fermerCouche(); toast('Lecture impossible : ' + (e.message ?? e), true); }
    return false;
  }
}

// ---------------------------------------------------------------------
// Affinage par l'IA (Gemini, via la fonction Supabase « analyser »)
// Renvoie { ok } , { file, dans_minutes } (Gemini indisponible) ou { message } (refus)
// ---------------------------------------------------------------------
async function affinerIA(scanId) {
  const { data, error } = await sb.functions.invoke('analyser', { body: { scan_id: scanId } });
  if (error) {
    let message = error.message;
    try { message = (await error.context.json()).erreur ?? message; } catch { /* rien */ }
    return { ok: false, message };
  }
  return data;
}

// ---------------------------------------------------------------------
// File d'attente, gérée par l'appli : à l'ouverture, au retour dans l'appli,
// toutes les 5 minutes et après chaque scan. Rien ne tourne côté serveur.
// ---------------------------------------------------------------------
const file = {
  enCours: false,
  async lancer() {
    if (this.enCours || !moi) return;
    this.enCours = true;
    let changement = false;
    try {
      // 1. Scans dont les photos n'ont pas encore été lues (envoi interrompu, erreur de lecture…)
      if (estNatif) {
        const { data: aLire } = await sb.from('scans').select('id, photos(face, rang, chemin)')
          .eq('auteur', moi.id).in('statut', ['brouillon', 'en_attente', 'en_cours', 'erreur']).order('cree_le').limit(10);
        for (const s of aLire ?? []) {
          if (!s.photos.length) continue;
          s.photos.sort((a, b) => (a.face === b.face ? a.rang - b.rang : a.face === 'avant' ? -1 : 1));
          try {
            if (await lireScan(s.id, await blobsDuScan(s.photos), { silencieux: true })) changement = true;
          } catch { /* photo inaccessible : on réessaiera */ }
        }
      }
      // 2. Affinages IA en attente, un par un ; on s'arrête au premier refus de Gemini
      const maintenant = new Date().toISOString();
      const { data: aAffiner } = await sb.from('scans').select('id')
        .eq('auteur', moi.id).eq('statut', 'analyse').eq('ia_statut', 'en_attente')
        .or(`prochaine_tentative.is.null,prochaine_tentative.lte.${maintenant}`)
        .order('cree_le').limit(5);
      for (const s of aAffiner ?? []) {
        const r = await affinerIA(s.id);
        if (r?.ok) { changement = true; toast(`Scan n° ${s.id} affiné par l'IA (${r.nb_champs} champs)`); continue; }
        if (r?.file) break;
      }
    } finally {
      this.enCours = false;
    }
    // Rafraîchit la liste si elle est affichée (jamais une fiche en cours de correction)
    if (changement && (location.hash === '' || location.hash === '#/')) vueListe();
  },
};
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') file.lancer(); });
setInterval(() => file.lancer(), 5 * 60 * 1000);

// Banc d'essai : le moteur sans IA relit une bouteille validée, on compare à la vérité
function egal(champ, attendu, lu) {
  if (champ === 'volume_alcool') return Number(String(attendu).replace(',', '.').replace(/[^0-9.]/g, '')) === Number(String(lu).replace(',', '.').replace(/[^0-9.]/g, ''));
  if (champ === 'format') return String(attendu).replace(/\D/g, '') === String(lu).replace(/\D/g, '');
  return norm(attendu) === norm(lu);
}
async function evaluerScan(scanId, progression = (m) => attente(m)) {
  const { data: s, error } = await sb.from('scans').select('id, statut, photos(face, rang, chemin), detections(champ, valeur_finale, statut)').eq('id', scanId).single();
  if (error || !s || s.statut !== 'valide') throw new Error('Scan non validé');
  s.photos.sort((a, b) => (a.face === b.face ? a.rang - b.rang : a.face === 'avant' ? -1 : 1));
  progression('Téléchargement des photos…');
  const photos = await blobsDuScan(s.photos);
  const savoir = await chargerConnaissances(sb, scanId);
  const { champs } = await analyserSansIA(photos, savoir, progression);
  const lu = Object.fromEntries(champs.map((c) => [c.champ, c.valeur]));
  const attendu = Object.fromEntries(s.detections.filter((d) => d.statut !== 'a_verifier' && d.valeur_finale).map((d) => [d.champ, d.valeur_finale]));
  const lignes = CLES_FICHE
    .filter((c) => attendu[c] || lu[c])
    .map((c) => ({ scan_id: scanId, version: VERSION_LOCALE, champ: c, attendu: attendu[c] ?? null, lu: lu[c] ?? null,
      juste: Boolean(attendu[c] && lu[c] && egal(c, attendu[c], lu[c])), evaluateur: moi.id }));
  if (lignes.length) {
    const { error: e } = await sb.from('evaluations').upsert(lignes, { onConflict: 'scan_id,version,champ' });
    if (e) throw e;
  }
  return lignes;
}

function afficherComparaison(lignes) {
  const justes = lignes.filter((l) => l.juste).length;
  couche.className = 'couche';
  couche.hidden = false;
  couche.innerHTML = `<div class="feuille">
    <h2>Moteur sans IA : ${justes}/${lignes.length} champs justes</h2>
    <table class="stats comparaison">
      <tr><th>Champ</th><th>Validé</th><th>Lu sans IA</th></tr>
      ${lignes.map((l) => `<tr class="${l.juste ? 'ok' : 'ko'}"><td>${l.juste ? '✅' : '❌'} ${esc(libelle(l.champ))}</td>
        <td>${esc(l.attendu ?? '—')}</td><td>${esc(l.lu ?? '—')}</td></tr>`).join('')}
    </table>
    <p class="version">Résultat enregistré dans le banc d'essai (${esc(VERSION_LOCALE)})</p>
    <button class="btn secondaire" id="fermer-comp">Fermer</button>
  </div>`;
  couche.onclick = (e) => { if (e.target === couche) fermerCouche(); };
  couche.querySelector('#fermer-comp').onclick = fermerCouche;
}

// ---------------------------------------------------------------------
// Détail d'un scan
// ---------------------------------------------------------------------
async function vueDetail(id) {
  app.innerHTML = entete('Scan n° ' + id, true) + '<div class="page"><p class="aide">Chargement…</p></div>';
  lierEntete();

  const { data: s, error } = await sb.from('scans')
    .select('*, profils(pseudo), photos(face, rang, chemin), detections(*)')
    .eq('id', id).single();
  if (error || !s) { app.querySelector('.page').innerHTML = '<p class="aide">Scan introuvable.</p>'; return; }

  const proprio = s.auteur === moi.id;
  s.photos.sort((a, b) => (a.face === b.face ? a.rang - b.rang : a.face === 'avant' ? -1 : 1));
  const urlsPhotos = await urlsSignees(s.photos.map((p) => p.chemin));
  const urlParCode = {};
  s.photos.forEach((p, i) => (urlParCode[`${p.face}-${p.rang}`] = urlsPhotos[i]));

  const parChamp = {};
  s.detections.forEach((d) => (parChamp[d.champ] = d));
  const horsFiche = s.detections.filter((d) => !CLES_FICHE.includes(d.champ)).sort((a, b) => a.champ.localeCompare(b.champ));

  const ligneChamp = (cle, d, hors) => {
    const val = d ? valeurAffichee(d) : '';
    const conf = d?.confiance != null ? Number(d.confiance) : null;
    const classeConf = conf == null ? '' : conf >= 0.85 ? 'haute' : conf >= 0.6 ? 'moyenne' : 'basse';
    const etat = d?.statut === 'corrige' ? '✏️ corrigé' : d?.statut === 'ajoute' ? '➕ ajouté' : d?.statut === 'valide' ? '✅' : '';
    return `<div class="champ" data-champ="${esc(cle)}" data-id="${d?.id ?? ''}" data-hors="${hors}" data-init="${esc(val)}">
      <label>${esc(libelle(cle))} <code>${esc(cle)}</code></label>
      <div class="indic">
        ${conf != null && d.valeur_detectee ? `<span class="conf ${classeConf}">${Math.round(conf * 100)} %</span>` : ''}
        ${d?.photo_source ? `<button class="source" data-photo="${esc(d.photo_source)}">${esc(d.photo_source)}</button>` : ''}
        <span class="etat">${etat}</span>
      </div>
      <input class="saisie ${val ? '' : 'vide'}" value="${esc(val)}" placeholder="non détecté" ${proprio ? '' : 'readonly'}>
      ${d && d.statut === 'corrige' && d.valeur_detectee ? `<div class="aide" style="grid-column:1/-1;margin:2px 0 0;font-size:12px">Lu par le moteur : « ${esc(d.valeur_detectee)} »</div>` : ''}
    </div>`;
  };

  const bandeau = {
    brouillon: 'Envoi des photos incomplet.',
    en_attente: 'Photos pas encore lues : la lecture se fera automatiquement à la prochaine ouverture de l\'appli.',
    en_cours: 'Lecture en cours…',
    erreur: 'La lecture a échoué (' + (s.erreur ?? 'erreur inconnue') + '). Nouvel essai automatique à la prochaine ouverture.',
    analyse: proprio ? 'Vérifie chaque champ, corrige ce qui est faux, puis valide. Tes corrections entraînent le moteur.' : 'En attente de vérification par ' + (s.profils?.pseudo ?? 'son auteur') + '.',
    valide: 'Validé le ' + date(s.valide_le) + (proprio ? ' · tu peux encore corriger et réenregistrer.' : ''),
  }[s.statut];

  const texteBrut = Array.isArray(s.texte_brut) ? s.texte_brut : [];
  const bandeauIA = {
    en_attente: `🤖 Affinage IA en file d'attente${s.prochaine_tentative && new Date(s.prochaine_tentative) > new Date() ? ` (Gemini indisponible, prochain essai vers ${heure(s.prochaine_tentative)})` : ''}.${s.tentatives ? ` Essais : ${s.tentatives}.` : ''} Tu peux déjà corriger et valider.`,
    en_cours: '🤖 Affinage IA en cours…',
    echec: '🤖 Affinage IA refusé : ' + (s.erreur ?? 'erreur inconnue'),
    fait: '',
    annule: '',
  }[s.ia_statut] ?? '';

  app.querySelector('.page').innerHTML = `
    <div class="bandeau-statut ${s.statut}">${esc(bandeau)}</div>
    ${bandeauIA && s.statut !== 'valide' ? `<div class="bandeau-statut ia">${esc(bandeauIA)}</div>` : ''}
    <div class="bande-photos">
      ${s.photos.map((p, i) => `<figure><img src="${esc(urlsPhotos[i])}" data-url="${esc(urlsPhotos[i])}" alt=""><figcaption>${p.face}-${p.rang}</figcaption></figure>`).join('')}
    </div>

    <section class="bloc">
      <h2>Fiche vin</h2>
      <p class="sous-titre">Colonnes de la table <b>vins</b> (format Œnoleptica)</p>
      ${CHAMPS.map((c) => ligneChamp(c.cle, parChamp[c.cle], false)).join('')}
    </section>

    <section class="bloc" id="bloc-hors">
      <h2>Autres mentions détectées</h2>
      <p class="sous-titre">Rangées uniquement dans la table <b>detections</b></p>
      <div id="hors">${horsFiche.length ? horsFiche.map((d) => ligneChamp(d.champ, d, true)).join('') : '<p class="aide" id="aucune">Aucune autre mention.</p>'}</div>
      ${proprio ? `<div class="ajout-mention">
        <input class="saisie" id="nv-cle" placeholder="Nom (ex. medaille)">
        <input class="saisie" id="nv-val" placeholder="Valeur">
        <button class="btn secondaire" id="nv-ok">+</button>
      </div>` : ''}
    </section>

    ${texteBrut.length ? `<section class="bloc"><details class="brut"><summary>Texte lu par ML Kit</summary>
      ${texteBrut.map((t) => `<h3>${esc(t.photo)}</h3><pre>${esc(t.texte)}</pre>`).join('')}
    </details></section>` : ''}

    <div class="actions">
      ${proprio && (s.statut === 'analyse' || s.statut === 'valide') ? `<button class="btn plein" id="valider">${s.statut === 'valide' ? 'Réenregistrer' : 'Valider le scan'}</button>` : ''}
      ${['en_cours'].includes(s.statut) || s.ia_statut === 'en_cours' ? '<button class="btn secondaire plein" id="actualiser">Actualiser</button>' : ''}
      ${proprio && s.statut !== 'valide' ? `<div class="deux">
        <button class="btn secondaire" id="relire">🔍 ${s.statut === 'analyse' ? 'Relire' : 'Lire'} sans IA</button>
        ${s.statut === 'analyse' && s.ia_statut !== 'en_cours' ? `<button class="btn secondaire" id="affiner">🤖 ${s.ia_statut === 'en_attente' ? 'Réessayer' : 'Affiner avec'} l'IA</button>` : ''}
      </div>` : ''}
      ${proprio && s.statut !== 'valide' && s.ia_statut === 'en_attente' ? '<button class="btn secondaire plein" id="annuler-ia">Annuler l\'affinage IA</button>' : ''}
      ${s.statut === 'valide' ? '<button class="btn secondaire plein" id="tester-local">🔍 Tester le moteur sans IA sur cette bouteille</button>' : ''}
      ${proprio ? '<button class="btn danger plein" id="supprimer">Supprimer ce scan</button>' : ''}
    </div>

    <p class="meta-scan">${LIBELLE_MOTEUR[s.moteur] ?? ''} · Par ${esc(s.profils?.pseudo ?? '?')} le ${date(s.cree_le)}${s.modele ? ' · ' + esc(s.modele) : ''}${s.tokens_entree ? ` · ${s.tokens_entree + (s.tokens_sortie ?? 0)} tokens` : ''}</p>`;

  const page = app.querySelector('.page');
  page.querySelectorAll('.bande-photos img').forEach((img) => (img.onclick = () => voirPhoto(img.dataset.url)));
  page.addEventListener('click', (e) => {
    const b = e.target.closest('.source');
    if (b) voirPhoto(urlParCode[b.dataset.photo]);
  });
  page.addEventListener('input', (e) => {
    const ch = e.target.closest('.champ');
    if (!ch) return;
    ch.classList.toggle('modifie', e.target.value.trim() !== ch.dataset.init);
    e.target.classList.toggle('vide', !e.target.value);
  });

  page.querySelector('#actualiser')?.addEventListener('click', () => vueDetail(id));
  page.querySelector('#tester-local')?.addEventListener('click', async () => {
    try {
      const lignes = await evaluerScan(id);
      fermerCouche();
      afficherComparaison(lignes);
    } catch (e) {
      fermerCouche();
      toast('Test impossible : ' + (e.message ?? e), true);
    }
  });

  if (!proprio) return;

  page.querySelector('#nv-ok').onclick = () => {
    const cle = page.querySelector('#nv-cle').value.trim().toLowerCase()
      .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const val = page.querySelector('#nv-val').value.trim();
    if (!cle || !val) return toast('Renseigne le nom et la valeur', true);
    if (page.querySelector(`.champ[data-champ="${cle}"]`)) return toast('Ce champ existe déjà, modifie-le directement', true);
    page.querySelector('#aucune')?.remove();
    page.querySelector('#hors').insertAdjacentHTML('beforeend', ligneChamp(cle, null, true));
    const nv = page.querySelector(`.champ[data-champ="${cle}"]`);
    nv.querySelector('.saisie').value = val;
    nv.classList.add('modifie');
    page.querySelector('#nv-cle').value = '';
    page.querySelector('#nv-val').value = '';
  };

  page.querySelector('#valider')?.addEventListener('click', async () => {
    const champs = [...page.querySelectorAll('.champ')].map((ch) => ({
      id: ch.dataset.id ? Number(ch.dataset.id) : null,
      champ: ch.dataset.champ,
      valeur: ch.querySelector('.saisie').value,
      hors_schema: ch.dataset.hors === 'true',
    }));
    attente('Enregistrement…');
    const { error: e } = await sb.rpc('valider_scan', { p_scan: id, p_champs: champs });
    fermerCouche();
    if (e) return toast('Erreur : ' + e.message, true);
    // Une fiche validée par un humain ne doit plus être écrasée par un affinage IA tardif
    if (s.ia_statut === 'en_attente') await sb.from('scans').update({ ia_statut: 'annule' }).eq('id', id);
    const nbCorr = page.querySelectorAll('.champ.modifie').length;
    toast(nbCorr ? `Validé · ${nbCorr} correction${nbCorr > 1 ? 's' : ''} transmise${nbCorr > 1 ? 's' : ''} au moteur` : 'Validé sans correction 👌');
    vueDetail(id);
  });

  const confirmerRelance = () => !s.detections.length || confirm('Les champs actuels seront remplacés. Continuer ?');
  page.querySelector('#relire')?.addEventListener('click', async () => {
    if (!confirmerRelance()) return;
    attente('Téléchargement des photos…');
    try {
      await lireScan(id, await blobsDuScan(s.photos));
    } catch (e) {
      fermerCouche();
      toast('Erreur : ' + (e.message ?? e), true);
    }
    vueDetail(id);
  });
  page.querySelector('#affiner')?.addEventListener('click', async () => {
    if (!confirmerRelance()) return;
    await sb.from('scans').update({ ia_statut: 'en_attente', prochaine_tentative: null }).eq('id', id);
    attente('Affinage par l\'IA…', 'Compte 10 à 40 secondes');
    const r = await affinerIA(id);
    fermerCouche();
    if (r?.ok) toast(`${r.nb_champs} champs rangés par l'IA`);
    else if (r?.file) toast(`Gemini indisponible : affinage en file, nouvel essai automatique dans ${r.dans_minutes} min`);
    else toast('Affinage impossible : ' + (r?.message ?? 'erreur inconnue'), true);
    vueDetail(id);
  });
  page.querySelector('#annuler-ia')?.addEventListener('click', async () => {
    await sb.from('scans').update({ ia_statut: 'annule' }).eq('id', id);
    toast('Affinage IA annulé');
    vueDetail(id);
  });

  page.querySelector('#supprimer').addEventListener('click', async () => {
    if (!confirm('Supprimer définitivement ce scan et ses photos ?')) return;
    attente('Suppression…');
    await sb.storage.from(BUCKET).remove(s.photos.map((p) => p.chemin));
    const { error: e } = await sb.from('scans').delete().eq('id', id);
    fermerCouche();
    if (e) return toast('Erreur : ' + e.message, true);
    toast('Scan supprimé');
    location.replace('#/');
  });
}

// ---------------------------------------------------------------------
// Fiabilité du moteur
// ---------------------------------------------------------------------
async function vueStats() {
  app.innerHTML = entete('Fiabilité des moteurs', true) + '<div class="page"><p class="aide">Chargement…</p></div>';
  lierEntete();

  const [ia, local, { count: nbValides }, { data: contrib }] = await Promise.all([
    fiabiliteIA(),
    fiabiliteLocale(),
    sb.from('scans').select('id', { count: 'exact', head: true }).eq('statut', 'valide'),
    sb.from('scans').select('auteur, profils(pseudo)').eq('statut', 'valide'),
  ]);

  const parPseudo = {};
  (contrib ?? []).forEach((c) => { const p = c.profils?.pseudo ?? '?'; parPseudo[p] = (parPseudo[p] ?? 0) + 1; });
  const ordre = Object.fromEntries(CHAMPS.map((c, i) => [c.cle, i]));
  const trier = (l) => l.sort((a, b) => (ordre[a.champ] ?? 99) - (ordre[b.champ] ?? 99));
  const nbIA = Math.max(0, ...ia.lignes.map((l) => Number(l.total)));
  const ligne = (champ, ok, total) => {
    const p = total ? Math.round((100 * ok) / total) : 0;
    return `<tr><td>${CHAMPS_CLES.includes(champ) ? '<span class="cle-star">★</span> ' : ''}${esc(libelle(champ))}
      <div class="barre"><i style="width:${p}%"></i></div></td><td class="num">${ok}/${total} · ${p} %</td></tr>`;
  };

  app.querySelector('.page').innerHTML = `
    <section class="bloc">
      <h2>🔍 Moteur sans IA (ML Kit) <small style="color:var(--doux);font-weight:400">${esc(VERSION_LOCALE)}</small></h2>
      <p class="aide" style="margin:0 0 6px">Banc d'essai : le moteur relit des bouteilles déjà validées et on compare avec la vérité. Champs clés justes :</p>
      <p style="margin:0;font-size:22px;font-weight:700;color:var(--bordeaux)">${pct(local.fiabilite)} ${verdict(local.fiabilite, local.nbScans, 'Autonome')}</p>
      <p class="aide" style="margin:8px 0 10px;font-size:13px">${local.nbScans} bouteille${local.nbScans > 1 ? 's' : ''} testée${local.nbScans > 1 ? 's' : ''} sur ${nbValides ?? 0} validée${(nbValides ?? 0) > 1 ? 's' : ''}. Objectif d'autonomie : 95 % de champs clés justes sur au moins 50 bouteilles.</p>
      <button class="btn secondaire plein" id="banc">Tester les 5 prochaines bouteilles</button>
      ${local.lignes.length ? `<table class="stats" style="margin-top:10px">
        <tr><th>Champ</th><th class="num">Justes</th></tr>
        ${trier(local.lignes).map((l) => ligne(l.champ, Number(l.justes), Number(l.total))).join('')}
      </table>` : ''}
    </section>
    <section class="bloc">
      <h2>🤖 Affinage par l'IA</h2>
      <p class="aide" style="margin:0 0 6px">Sur les 50 derniers scans rangés par l'IA puis validés, champs clés non corrigés :</p>
      <p style="margin:0;font-size:22px;font-weight:700;color:var(--bordeaux)">${pct(ia.fiabilite)} ${verdict(ia.fiabilite, nbIA, 'Fiable')}</p>
      ${ia.lignes.length ? `<table class="stats" style="margin-top:10px">
        <tr><th>Champ</th><th class="num">Justes</th></tr>
        ${trier(ia.lignes).map((l) => ligne(l.champ, Number(l.total) - Number(l.corrections), Number(l.total))).join('')}
      </table>` : '<p class="aide">Pas encore de scan validé.</p>'}
    </section>
    <section class="bloc">
      <h2>Contributeurs</h2>
      ${Object.keys(parPseudo).length ? `<table class="stats">
        ${Object.entries(parPseudo).sort((a, b) => b[1] - a[1]).map(([p, n]) => `<tr><td>${esc(p)}</td><td class="num">${n} validé${n > 1 ? 's' : ''}</td></tr>`).join('')}
      </table>` : '<p class="aide">Personne pour l\'instant.</p>'}
    </section>`;

  app.querySelector('#banc').onclick = async () => {
    const [{ data: valides }, { data: faits }] = await Promise.all([
      sb.from('scans').select('id').eq('statut', 'valide').order('valide_le', { ascending: false }).limit(1000),
      sb.from('evaluations').select('scan_id').eq('version', VERSION_LOCALE).limit(20000),
    ]);
    const dejaFaits = new Set((faits ?? []).map((f) => f.scan_id));
    const aFaire = (valides ?? []).map((v) => v.id).filter((i) => !dejaFaits.has(i)).slice(0, 5);
    if (!aFaire.length) return toast('Toutes les bouteilles validées ont déjà été testées avec cette version');
    let ok = 0;
    for (const [n, scanId] of aFaire.entries()) {
      try {
        await evaluerScan(scanId, (m) => attente(`Bouteille ${n + 1}/${aFaire.length}`, m));
        ok++;
      } catch { /* on passe à la suivante */ }
    }
    fermerCouche();
    toast(`${ok} bouteille${ok > 1 ? 's' : ''} testée${ok > 1 ? 's' : ''}`);
    vueStats();
  };
}

router();
