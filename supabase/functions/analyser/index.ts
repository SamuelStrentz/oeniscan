// =====================================================================
//  OENISCAN — affinage par l'IA (Supabase Edge Function « analyser »)
//  Appelée par l'appli avec { scan_id }. ML Kit a déjà lu l'étiquette sur le
//  téléphone : on envoie à Gemini (offre gratuite) ce texte + 2 photos de contrôle,
//  et ce que la base a déjà appris. Gemini range les champs dans detections.
//  Pas de tâche planifiée : c'est l'appli qui relance les affinages en attente.
//  Secret requis : GEMINI_API_KEY
//  Optionnel : MODELES_GEMINI = liste de modèles séparés par des virgules,
//  essayés dans l'ordre (chaque modèle a son propre quota gratuit).
// =====================================================================
import { createClient } from "jsr:@supabase/supabase-js@2";
import { encodeBase64 } from "jsr:@std/encoding@1/base64";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MODELES = (Deno.env.get("MODELES_GEMINI") ?? "gemini-3.8-flash,gemini-3.6-flash,gemini-2.5-flash")
  .split(",").map((m) => m.trim()).filter(Boolean);

// Les colonnes de la table vins (format Œnoleptica)
const CHAMPS_FICHE = [
  "domaine", "cuvee", "cru", "appellation", "millesime", "couleur", "cepage",
  "volume_alcool", "format", "vigneron_prenom", "vigneron_nom", "adresse",
  "cp", "ville", "departement", "region", "pays",
];

const CONSIGNES = `Tu es le moteur de rangement des étiquettes de vin de l'application Oeniscan.
On te donne le texte d'UNE bouteille déjà lu par un OCR (étiquette avant et contre-étiquette, souvent
photographiées sous plusieurs angles), et une ou deux photos pour vérifier les passages douteux.

Ta mission : ranger ces informations dans les champs de la fiche, puis ajouter TOUTES les autres
informations présentes comme champs hors fiche. L'OCR fait des fautes : corrige-les quand la photo
ou le bon sens le permettent (lettres confondues, accents perdus, mots coupés).

Champs de la fiche (utilise exactement ces clés) :
- domaine : nom du domaine ou du château tel qu'écrit (ex. « Domaine de Méjane »)
- cuvee : nom de la cuvée
- cru : mention de cru (Grand Cru, Premier Cru, Cru Bourgeois, nom de climat ou lieu-dit classé…)
- appellation : appellation sans la mention « Appellation … Protégée/Contrôlée » (ex. « Crozes-Hermitage »)
- millesime : l'année sur 4 chiffres
- couleur : uniquement « Rouge », « Blanc » ou « Rosé »
- cepage : cépages séparés par des virgules
- volume_alcool : le degré, nombre seul avec un point (ex. 13.5)
- format : contenance normalisée (ex. « 75 cl », « 150 cl »)
- vigneron_prenom, vigneron_nom : la personne (vigneron, propriétaire, récoltant) si elle est nommée
- adresse, cp, ville : l'adresse du domaine ou de l'embouteilleur
- departement, region, pays : peuvent être déduits du code postal ou de l'appellation ; mets alors photo = "deduit" et baisse la confiance

Champs hors fiche (clés en minuscules, sans accents, mots séparés par _), par exemple :
mention_bio, certification, mise_en_bouteille, embouteilleur, sulfites, allergenes, numero_lot, medaille,
classement, type_vin (tranquille, effervescent, moelleux, liquoreux…), sucrosite (brut, sec, demi-sec…),
elevage, temperature_service, garde, accords, site_web, telephone. Invente une clé claire si besoin.

Règles :
- Une seule valeur par champ. N'invente jamais : si un champ n'est pas lisible ou absent, ne le renvoie pas.
- confiance : entre 0 et 1, sois honnête (0.95 = lu clairement ; 0.6 = deviné en partie ; 0.4 = déduit).
- photo : l'identifiant de la photo d'où vient la valeur (avant-1, arriere-2…) ou "deduit".
- Utilise les dictionnaires fournis pour corriger une orthographe quand la lecture en est très proche.
- Tiens compte des corrections passées : elles montrent les erreurs déjà faites.
- Réponds uniquement avec le JSON demandé.`;

// Format de réponse imposé à Gemini
const SCHEMA_REPONSE = {
  type: "OBJECT",
  properties: {
    champs: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          champ: { type: "STRING" },
          valeur: { type: "STRING" },
          confiance: { type: "NUMBER" },
          photo: { type: "STRING" },
        },
        required: ["champ", "valeur", "confiance", "photo"],
      },
    },
  },
  required: ["champs"],
};

function reponse(corps: unknown, statut = 200) {
  return new Response(JSON.stringify(corps), {
    status: statut,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

// Erreur passagère (Gemini saturé, quota gratuit épuisé…) : le scan repart en file
class ErreurTemporaire extends Error {}

// Appelle Gemini en essayant les modèles dans l'ordre (quota épuisé ou modèle saturé → suivant)
async function appelerGemini(cle: string, parts: unknown[]) {
  const echecs: string[] = [];
  let passager = false;
  for (const modele of MODELES) {
    let rep: Response;
    try {
      rep = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modele}:generateContent`,
        {
          method: "POST",
          headers: { "x-goog-api-key": cle, "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: CONSIGNES }] },
            contents: [{ role: "user", parts }],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: "application/json",
              responseSchema: SCHEMA_REPONSE,
            },
          }),
          signal: AbortSignal.timeout(90_000),
        },
      );
    } catch (e) {
      passager = true;
      echecs.push(`${modele} : réseau (${e instanceof Error ? e.message : e})`);
      continue;
    }
    const json = await rep.json().catch(() => ({}));
    if (rep.ok) {
      const texte = (json.candidates?.[0]?.content?.parts ?? [])
        .filter((p: { thought?: boolean; text?: string }) => !p.thought && p.text)
        .map((p: { text: string }) => p.text).join("");
      try {
        return { modele, resultat: JSON.parse(texte), usage: json.usageMetadata ?? {} };
      } catch {
        passager = true;
        echecs.push(`${modele} : réponse illisible`);
        continue;
      }
    }
    echecs.push(`${modele} : ${json?.error?.message ?? `HTTP ${rep.status}`}`);
    if ([429, 500, 502, 503, 504].includes(rep.status)) passager = true;
    else if (rep.status !== 404) break; // clé invalide, requête refusée… inutile d'insister
  }
  const detail = echecs.join(" | ");
  if (passager) throw new ErreurTemporaire("Gemini indisponible pour l'instant : " + detail);
  throw new Error("Gemini refuse la requête : " + detail);
}

// Ce que la base a appris : exemples validés, corrections, dictionnaires
async function contexteApprentissage(admin: ReturnType<typeof createClient>) {
  const morceaux: string[] = [];

  const { data: derniers } = await admin.from("scans").select("id")
    .eq("statut", "valide").order("valide_le", { ascending: false }).limit(8);
  const ids = (derniers ?? []).map((s: { id: number }) => s.id);
  if (ids.length) {
    const { data: dets } = await admin.from("detections")
      .select("scan_id, champ, valeur_finale").in("scan_id", ids).not("valeur_finale", "is", null);
    const parScan = new Map<number, Record<string, string>>();
    for (const d of dets ?? []) {
      if (!parScan.has(d.scan_id)) parScan.set(d.scan_id, {});
      parScan.get(d.scan_id)![d.champ] = d.valeur_finale;
    }
    if (parScan.size) {
      morceaux.push("EXEMPLES DE FICHES VALIDÉES PAR UN HUMAIN (format attendu) :\n" +
        [...parScan.values()].map((f) => JSON.stringify(f)).join("\n"));
    }
  }

  const { data: corr } = await admin.from("detections")
    .select("champ, valeur_detectee, valeur_finale").eq("statut", "corrige")
    .order("maj_le", { ascending: false }).limit(30);
  if (corr?.length) {
    morceaux.push("CORRECTIONS PASSÉES (ta lecture → la bonne valeur) :\n" +
      corr.map((c) => `- ${c.champ} : « ${c.valeur_detectee ?? ""} » → « ${c.valeur_finale ?? "(vide)"} »`).join("\n"));
  }

  const { data: vins } = await admin.from("vins").select("domaine, appellation").limit(2000);
  const domaines = [...new Set((vins ?? []).map((v) => v.domaine).filter(Boolean))].slice(0, 300);
  const appellations = [...new Set((vins ?? []).map((v) => v.appellation).filter(Boolean))].slice(0, 300);
  if (domaines.length) morceaux.push("DICTIONNAIRE DES DOMAINES CONNUS : " + domaines.join(" | "));
  if (appellations.length) morceaux.push("DICTIONNAIRE DES APPELLATIONS CONNUES : " + appellations.join(" | "));

  return morceaux.join("\n\n");
}

type Admin = ReturnType<typeof createClient>;

// Affinage d'un scan déjà réservé (ia_statut = en_cours)
async function affiner(admin: Admin, scanId: number) {
  const cleApi = Deno.env.get("GEMINI_API_KEY");
  if (!cleApi) throw new Error("Secret GEMINI_API_KEY absent dans Supabase");

  const { data: scan } = await admin.from("scans").select("texte_brut").eq("id", scanId).single();
  const texteBrut: { photo: string; texte: string }[] = Array.isArray(scan?.texte_brut) ? scan.texte_brut : [];

  // Photos de contrôle : la 1re avant et la 1re arrière suffisent quand le texte est déjà lu
  const { data: photos } = await admin.from("photos").select("face, rang, chemin").eq("scan_id", scanId);
  if (!photos?.length) throw new Error("Aucune photo pour ce scan");
  photos.sort((a, b) => (a.face === b.face ? a.rang - b.rang : a.face === "avant" ? -1 : 1));
  const aEnvoyer = texteBrut.length ? photos.filter((p) => p.rang === 1) : photos;

  const parts: unknown[] = [];
  if (texteBrut.length) {
    parts.push({ text: "TEXTE LU PAR L'OCR, PHOTO PAR PHOTO :\n\n" +
      texteBrut.map((t) => `--- ${t.photo} ---\n${t.texte}`).join("\n\n") });
  }
  for (const p of aEnvoyer) {
    const { data: fichier, error } = await admin.storage.from("etiquettes").download(p.chemin);
    if (error || !fichier) throw new ErreurTemporaire(`Photo inaccessible pour l'instant : ${p.chemin}`);
    parts.push({ text: `Photo ${p.face}-${p.rang} :` });
    parts.push({
      inline_data: { mime_type: "image/jpeg", data: encodeBase64(new Uint8Array(await fichier.arrayBuffer())) },
    });
  }
  const appris = await contexteApprentissage(admin);
  parts.push({ text: (appris ? appris + "\n\n" : "") + "Range les informations de cette bouteille et réponds avec le JSON demandé." });

  const { modele, resultat, usage } = await appelerGemini(cleApi, parts);
  const champs = Array.isArray(resultat.champs) ? resultat.champs : [];

  // Un seul résultat par champ (le plus sûr)
  const meilleurs = new Map<string, { champ: string; valeur: string; confiance: number; photo: string }>();
  for (const c of champs) {
    const cle = String(c.champ ?? "").trim().toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    const valeur = String(c.valeur ?? "").trim();
    if (!cle || !valeur) continue;
    const confiance = Math.max(0, Math.min(1, Number(c.confiance) || 0));
    const actuel = meilleurs.get(cle);
    if (!actuel || confiance > actuel.confiance) {
      meilleurs.set(cle, { champ: cle, valeur, confiance, photo: String(c.photo ?? "") });
    }
  }

  // Validé entre-temps par un humain : on ne touche plus à rien
  const { data: etat } = await admin.from("scans").select("statut").eq("id", scanId).single();
  if (etat?.statut === "valide") {
    await admin.from("scans").update({ ia_statut: "annule", verrou_le: null }).eq("id", scanId);
    return { annule: true, nb_champs: 0, modele };
  }

  await admin.from("detections").delete().eq("scan_id", scanId);
  const lignes = [...meilleurs.values()].map((c) => ({
    scan_id: scanId,
    champ: c.champ,
    valeur_detectee: c.valeur,
    confiance: Number(c.confiance.toFixed(2)),
    photo_source: c.photo,
    hors_schema: !CHAMPS_FICHE.includes(c.champ),
  }));
  if (lignes.length) {
    const { error } = await admin.from("detections").insert(lignes);
    if (error) throw new Error(`Enregistrement : ${error.message}`);
  }

  await admin.from("scans").update({
    statut: "analyse",
    moteur: "ia",
    ia_statut: "fait",
    modele,
    tokens_entree: usage.promptTokenCount ?? null,
    tokens_sortie: usage.candidatesTokenCount ?? null,
    erreur: null,
    verrou_le: null,
    prochaine_tentative: null,
    analyse_le: new Date().toISOString(),
  }).eq("id", scanId);

  return { nb_champs: lignes.length, modele };
}

// En cas d'échec : retour en file avec délai croissant, ou refus définitif
async function echec(admin: Admin, scanId: number, tentatives: number, e: unknown) {
  const message = e instanceof Error ? e.message : String(e);
  if (e instanceof ErreurTemporaire) {
    const minutes = Math.min(15 * 2 ** tentatives, 360); // 15 min, 30, 1 h, 2 h, 4 h, puis 6 h
    await admin.from("scans").update({
      ia_statut: "en_attente",
      tentatives: tentatives + 1,
      prochaine_tentative: new Date(Date.now() + minutes * 60_000).toISOString(),
      verrou_le: null,
      erreur: message,
    }).eq("id", scanId);
    return { ok: false, file: true, message, dans_minutes: minutes };
  }
  await admin.from("scans").update({ ia_statut: "echec", verrou_le: null, erreur: message }).eq("id", scanId);
  return { ok: false, file: false, message };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const corps = await req.json().catch(() => ({}));

  const jwt = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const { data: { user } } = await admin.auth.getUser(jwt);
  if (!user) return reponse({ erreur: "Non connecté" }, 401);

  const scanId = Number(corps.scan_id);
  const { data: s } = await admin.from("scans")
    .select("id, auteur, statut, ia_statut, tentatives, verrou_le").eq("id", scanId).single();
  if (!s || s.auteur !== user.id) return reponse({ erreur: "Scan introuvable" }, 404);
  if (s.statut === "valide") return reponse({ ok: false, file: false, message: "Ce scan est déjà validé" });

  // Réservation : un seul affinage à la fois par scan (un verrou de plus de 5 min est considéré perdu)
  const verrouPerdu = s.ia_statut === "en_cours" && (!s.verrou_le || Date.now() - Date.parse(s.verrou_le) > 5 * 60_000);
  if (s.ia_statut === "en_cours" && !verrouPerdu) return reponse({ ok: false, file: true, message: "Affinage déjà en cours", dans_minutes: 1 });
  let reservation = admin.from("scans")
    .update({ ia_statut: "en_cours", verrou_le: new Date().toISOString() }).eq("id", scanId);
  reservation = s.ia_statut === null ? reservation.is("ia_statut", null) : reservation.eq("ia_statut", s.ia_statut);
  const { data: reserve } = await reservation.select("id");
  if (!reserve?.length) return reponse({ ok: false, file: true, message: "Affinage déjà en cours", dans_minutes: 1 });

  try {
    const r = await affiner(admin, scanId);
    return reponse({ ok: true, ...r });
  } catch (e) {
    return reponse(await echec(admin, scanId, s.tentatives ?? 0, e));
  }
});
