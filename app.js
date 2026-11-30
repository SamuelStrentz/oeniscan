// =====================================================================
//  OENISCAN — application (lot 1)
// =====================================================================
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY, VERSION } from './config.js';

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
const STATUTS = { brouillon: 'En cours', analyse: 'À vérifier', valide: 'Validé', erreur: 'Erreur' };

const app = document.getElementById('app');
const couche = document.getElementById('couche');
let moi = null;            // { id, pseudo }
let filtre = 'tous';
const urls = new Map();    // cache des URL signées des photos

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
    <button class="btn secondaire" id="m-stats">📊 Fiabilité du moteur</button>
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
async function tauxCorrection() {
  const { data } = await sb.from('stats_champs').select('*');
  const lignes = (data ?? []).filter((l) => CHAMPS_CLES.includes(l.champ));
  const total = lignes.reduce((s, l) => s + l.total, 0);
  const corr = lignes.reduce((s, l) => s + l.corrections, 0);
  return { lignes: data ?? [], taux: total ? (100 * corr) / total : null };
}
function verdict(taux, nbValides) {
  if (taux === null || nbValides < 10) return '<span class="verdict moyen">En rodage</span>';
  if (taux < 5 && nbValides >= 50) return '<span class="verdict ok">Prêt pour Œnoleptica</span>';
  if (taux < 20) return '<span class="verdict moyen">En progrès</span>';
  return '<span class="verdict ko">Pas prêt</span>';
}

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
    tauxCorrection(),
  ]).then(([tous, valides, miens, stats]) => {
    const el = document.getElementById('bandeau');
    if (!el) return;
    el.innerHTML = `
      <div><b>${tous.count ?? 0}</b><span>scans</span></div>
      <div><b>${valides.count ?? 0}</b><span>validés</span></div>
      <div><b>${miens.count ?? 0}</b><span>par toi</span></div>
      <div><b>${stats.taux === null ? '–' : stats.taux.toFixed(0) + ' %'}</b><span>corrigés</span><br>${verdict(stats.taux, valides.count ?? 0)}</div>`;
    el.onclick = () => (location.hash = '#/stats');
  });

  // Liste
  let req = sb.from('scans')
    .select('id, statut, cree_le, auteur, profils(pseudo), photos(chemin, face, rang), detections(champ, valeur_detectee, valeur_finale, statut)')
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
        <div class="meta">${esc(s.profils?.pseudo ?? '?')} · ${date(s.cree_le)}</div>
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
      const { data: scan, error } = await sb.from('scans').insert({ sans_contre_etiquette: sansContre }).select('id').single();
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

      await lancerAnalyse(scanId);
      location.replace('#/scan/' + scanId);
    } catch (e) {
      fermerCouche();
      toast('Erreur : ' + (e.message ?? e), true);
      if (scanId) location.replace('#/scan/' + scanId);
    }
  };
}

async function lancerAnalyse(scanId) {
  attente('Analyse de l\'étiquette…', 'Compte 20 à 60 secondes');
  const { data, error } = await sb.functions.invoke('analyser', { body: { scan_id: scanId } });
  fermerCouche();
  if (error) {
    let msg = error.message;
    try { msg = (await error.context.json()).erreur ?? msg; } catch { /* rien */ }
    toast('Analyse impossible : ' + msg, true);
    return false;
  }
  toast(`${data.nb_champs} champs détectés`);
  return true;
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
    brouillon: 'Les photos n\'ont pas encore été analysées.',
    erreur: 'L\'analyse a échoué : ' + (s.erreur ?? 'erreur inconnue'),
    analyse: proprio ? 'Vérifie chaque champ, corrige ce qui est faux, puis valide. Tes corrections entraînent le moteur.' : 'En attente de vérification par ' + (s.profils?.pseudo ?? 'son auteur') + '.',
    valide: 'Validé le ' + date(s.valide_le) + (proprio ? ' · tu peux encore corriger et réenregistrer.' : ''),
  }[s.statut];

  const texteBrut = Array.isArray(s.texte_brut) ? s.texte_brut : [];

  app.querySelector('.page').innerHTML = `
    <div class="bandeau-statut ${s.statut}">${esc(bandeau)}</div>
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

    ${texteBrut.length ? `<section class="bloc"><details class="brut"><summary>Texte brut lu par le moteur</summary>
      ${texteBrut.map((t) => `<h3>${esc(t.photo)}</h3><pre>${esc(t.texte)}</pre>`).join('')}
    </details></section>` : ''}

    ${proprio ? `<div class="actions">
      ${s.statut === 'analyse' || s.statut === 'valide' ? `<button class="btn plein" id="valider">${s.statut === 'valide' ? 'Réenregistrer' : 'Valider le scan'}</button>` : ''}
      ${s.statut !== 'valide' ? '<button class="btn secondaire plein" id="relancer">Relancer l\'analyse</button>' : ''}
      <button class="btn danger plein" id="supprimer">Supprimer ce scan</button>
    </div>` : ''}

    <p class="meta-scan">Par ${esc(s.profils?.pseudo ?? '?')} le ${date(s.cree_le)}${s.modele ? ' · ' + esc(s.modele) : ''}${s.tokens_entree ? ` · ${s.tokens_entree + (s.tokens_sortie ?? 0)} tokens` : ''}</p>`;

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
    const nbCorr = page.querySelectorAll('.champ.modifie').length;
    toast(nbCorr ? `Validé · ${nbCorr} correction${nbCorr > 1 ? 's' : ''} transmise${nbCorr > 1 ? 's' : ''} au moteur` : 'Validé sans correction 👌');
    vueDetail(id);
  });

  page.querySelector('#relancer')?.addEventListener('click', async () => {
    if (s.detections.some((d) => d.statut !== 'a_verifier') && !confirm('Relancer effacera les champs actuels. Continuer ?')) return;
    await lancerAnalyse(id);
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
  app.innerHTML = entete('Fiabilité du moteur', true) + '<div class="page"><p class="aide">Chargement…</p></div>';
  lierEntete();

  const [{ lignes, taux }, { count: nbValides }, { data: contrib }] = await Promise.all([
    tauxCorrection(),
    sb.from('scans').select('id', { count: 'exact', head: true }).eq('statut', 'valide'),
    sb.from('scans').select('auteur, profils(pseudo)').eq('statut', 'valide'),
  ]);

  const parPseudo = {};
  (contrib ?? []).forEach((c) => { const p = c.profils?.pseudo ?? '?'; parPseudo[p] = (parPseudo[p] ?? 0) + 1; });
  const ordre = Object.fromEntries(CHAMPS.map((c, i) => [c.cle, i]));
  lignes.sort((a, b) => (ordre[a.champ] ?? 99) - (ordre[b.champ] ?? 99));

  app.querySelector('.page').innerHTML = `
    <section class="bloc">
      <h2>Verdict</h2>
      <p class="aide" style="margin:0 0 6px">Sur les 50 derniers scans validés, champs clés (domaine, cuvée, appellation, millésime, couleur) :</p>
      <p style="margin:0;font-size:22px;font-weight:700;color:var(--bordeaux)">${taux === null ? '–' : taux.toFixed(1) + ' % corrigés'} ${verdict(taux, nbValides ?? 0)}</p>
      <p class="aide" style="margin:8px 0 0;font-size:13px">Objectif pour l'intégrer à Œnoleptica : moins de 5 % de corrections, sur au moins 50 scans validés (${nbValides ?? 0} pour l'instant).</p>
    </section>
    <section class="bloc">
      <h2>Par champ</h2>
      ${lignes.length ? `<table class="stats">
        <tr><th>Champ</th><th class="num">Corrigés</th></tr>
        ${lignes.map((l) => `<tr><td>${CHAMPS_CLES.includes(l.champ) ? '<span class="cle-star">★</span> ' : ''}${esc(libelle(l.champ))}
          <div class="barre"><i style="width:${Math.min(100, l.taux)}%"></i></div></td>
          <td class="num">${l.corrections}/${l.total} · ${l.taux} %</td></tr>`).join('')}
      </table>` : '<p class="aide">Pas encore de scan validé.</p>'}
    </section>
    <section class="bloc">
      <h2>Contributeurs</h2>
      ${Object.keys(parPseudo).length ? `<table class="stats">
        ${Object.entries(parPseudo).sort((a, b) => b[1] - a[1]).map(([p, n]) => `<tr><td>${esc(p)}</td><td class="num">${n} validé${n > 1 ? 's' : ''}</td></tr>`).join('')}
      </table>` : '<p class="aide">Personne pour l\'instant.</p>'}
    </section>`;
}

router();
