// =====================================================================
//  OENISCAN — moteur d'analyse (Supabase Edge Function « analyser »)
//  Reçoit { scan_id }, envoie les photos à Gemini (offre gratuite) avec ce
//  que la base a déjà appris, et range chaque champ détecté dans detections.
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

const CONSIGNES = `Tu es le moteur de lecture d'étiquettes de vin de l'application Oeniscan.
On te donne plusieurs photos d'UNE SEULE bouteille : l'étiquette avant et la contre-étiquette, souvent sous plusieurs angles.

Ta mission :
1. Transcris fidèlement tout le texte lisible de chaque photo (texte_brut), sans corriger.
2. Croise les photos entre elles (un mot illisible sur l'une peut être lisible sur une autre) et remplis les champs de la fiche.
3. Ajoute TOUTES les autres informations présentes sur l'étiquette comme champs hors fiche.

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
elevage, temperature_service, garde, accords, mention_femme_enceinte, recyclage, site_web, telephone.
Invente une clé claire si besoin.

Règles :
- Une seule valeur par champ. N'invente jamais : si un champ n'est pas lisible ou absent, ne le renvoie pas.
- confiance : entre 0 et 1, sois honnête (0.95 = lu clairement ; 0.6 = deviné en partie ; 0.4 = déduit).
- photo : l'identifiant de la photo où tu as lu la valeur (avant-1, arriere-2…) ou "deduit".
- Utilise les dictionnaires fournis pour corriger une orthographe quand ta lecture en est très proche.
- Tiens compte des corrections passées : elles montrent les erreurs que tu as déjà faites.
- Réponds uniquement avec le JSON demandé.`;

// Format de réponse imposé à Gemini
const SCHEMA_REPONSE = {
  type: "OBJECT",
  properties: {
    texte_brut: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { photo: { type: "STRING" }, texte: { type: "STRING" } },
        required: ["photo", "texte"],
      },
    },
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
  required: ["texte_brut", "champs"],
};

function reponse(corps: unknown, statut = 200) {
  return new Response(JSON.stringify(corps), {
    status: statut,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

// Appelle Gemini en essayant les modèles dans l'ordre (quota épuisé ou modèle retiré → suivant)
async function appelerGemini(cle: string, parts: unknown[]) {
  const echecs: string[] = [];
  for (const modele of MODELES) {
    const rep = await fetch(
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
      },
    );
    const json = await rep.json().catch(() => ({}));
    if (rep.ok) {
      const texte = (json.candidates?.[0]?.content?.parts ?? [])
        .filter((p: { thought?: boolean; text?: string }) => !p.thought && p.text)
        .map((p: { text: string }) => p.text).join("");
      try {
        return { modele, resultat: JSON.parse(texte), usage: json.usageMetadata ?? {} };
      } catch {
        echecs.push(`${modele} : réponse illisible`);
        continue;
      }
    }
    const msg = json?.error?.message ?? `HTTP ${rep.status}`;
    echecs.push(`${modele} : ${msg}`);
    // 429 = quota gratuit épuisé, 404 = modèle inconnu/retiré, 5xx = surcharge → on tente le suivant
    if (![404, 429, 500, 503].includes(rep.status)) break;
  }
  if (echecs.some((e) => /quota|exhausted|rate/i.test(e))) {
    throw new Error("Quota gratuit Gemini atteint pour aujourd'hui, réessaie plus tard. (" + echecs.join(" | ") + ")");
  }
  throw new Error("Gemini indisponible : " + echecs.join(" | "));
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  let scanId: number | null = null;

  try {
    // Qui appelle ?
    const jwt = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const { data: { user } } = await admin.auth.getUser(jwt);
    if (!user) return reponse({ erreur: "Non connecté" }, 401);

    const corps = await req.json();
    scanId = Number(corps.scan_id);

    const { data: scan } = await admin.from("scans").select("id, auteur, statut").eq("id", scanId).single();
    if (!scan || scan.auteur !== user.id) return reponse({ erreur: "Scan introuvable" }, 404);
    if (scan.statut === "valide") return reponse({ erreur: "Ce scan est déjà validé" }, 400);

    const cleApi = Deno.env.get("GEMINI_API_KEY");
    if (!cleApi) throw new Error("Secret GEMINI_API_KEY absent dans Supabase");

    // Les photos, avant d'abord
    const { data: photos } = await admin.from("photos").select("face, rang, chemin").eq("scan_id", scanId);
    if (!photos?.length) throw new Error("Aucune photo pour ce scan");
    photos.sort((a, b) => (a.face === b.face ? a.rang - b.rang : a.face === "avant" ? -1 : 1));

    const parts: unknown[] = [];
    for (const p of photos) {
      const { data: fichier, error } = await admin.storage.from("etiquettes").download(p.chemin);
      if (error || !fichier) throw new Error(`Photo illisible : ${p.chemin}`);
      parts.push({ text: `Photo ${p.face}-${p.rang} :` });
      parts.push({
        inline_data: { mime_type: "image/jpeg", data: encodeBase64(new Uint8Array(await fichier.arrayBuffer())) },
      });
    }

    const appris = await contexteApprentissage(admin);
    parts.push({ text: (appris ? appris + "\n\n" : "") + "Analyse cette bouteille et réponds avec le JSON demandé." });

    // Appel à Gemini
    const { modele, resultat, usage } = await appelerGemini(cleApi, parts);
    const texte_brut = Array.isArray(resultat.texte_brut) ? resultat.texte_brut : [];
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

    // On remplace les détections précédentes (cas d'une relance)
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
      texte_brut,
      modele,
      tokens_entree: usage.promptTokenCount ?? null,
      tokens_sortie: usage.candidatesTokenCount ?? null,
      erreur: null,
      analyse_le: new Date().toISOString(),
    }).eq("id", scanId);

    return reponse({ ok: true, nb_champs: lignes.length, modele });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (scanId) await admin.from("scans").update({ statut: "erreur", erreur: message }).eq("id", scanId);
    return reponse({ erreur: message }, 500);
  }
});
