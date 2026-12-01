# Oeniscan — lot 3

Application de scan d'étiquettes de vin, partagée entre plusieurs testeurs. Elle sert à constituer une base d'étiquettes annotées (photos, texte lu, champs corrigés) et à mettre au point un moteur de lecture **autonome, sans IA externe**, avant de l'intégrer à Œnoleptica.

**Coût : 0 €.** GitHub Pages, Supabase (offre gratuite), Gemini (offre gratuite, sans carte bancaire) et Tesseract (OCR libre, exécuté sur le téléphone).

## Les deux moteurs (switch sur l'écran « Nouveau scan »)

| | 🤖 Avec IA | 🔍 Sans IA |
|---|---|---|
| Où | Serveurs Google (Gemini), via Supabase | Sur le téléphone |
| Comment | Gemini lit et range les champs | OCR Tesseract + règles + dictionnaires + corrections apprises |
| Si indisponible | Le scan part en **file d'attente**, relance auto toutes les 10 min | Toujours disponible (connexion nécessaire au 1er chargement) |
| Rôle | Remplir vite la base de vérité | Le futur moteur autonome |

**Banc d'essai** : sur une bouteille validée, le bouton « Tester le moteur sans IA » relit les photos et compare, champ par champ, avec la vérité validée. Le moteur ne profite pas de ce que cette bouteille a elle-même apporté à la base, sinon il tricherait. Le menu ⋯ → **Fiabilité des moteurs** donne le score global et permet de tester les bouteilles 5 par 5.
**Objectif d'autonomie** : 95 % de champs clés justes, sur au moins 50 bouteilles.

---

## Mise à jour depuis le lot 2 (ta situation)

1. **Supabase → SQL Editor** : colle `supabase/maj-lot3.sql` → **Run**. Tous les scans en erreur ou bloqués repartent automatiquement en file.
2. **Edge Functions → analyser** : remplace le code par `supabase/functions/analyser/index.ts` → **Deploy**. Dans les réglages de la fonction, **désactive la vérification JWT** (« Verify JWT » / « Enforce JWT verification »). La fonction vérifie elle-même qui l'appelle, et la relance automatique n'a pas de jeton de connexion.
3. **Edge Functions → Secrets** : ajoute `CRON_SECRET` avec un mot de passe inventé, long et sans espaces.
4. **SQL Editor** : ouvre `supabase/cron.sql`, remplace `VOTRE-PROJET` et `VOTRE_SECRET_CRON` (le même mot de passe qu'à l'étape 3) → **Run**.
5. **GitHub** : envoie les fichiers du zip, **sauf `config.js`** (garde le tien, déjà rempli).

Vérifier que la file tourne : `select * from cron.job_run_details order by start_time desc limit 5;`

## Installation complète (nouveau projet)

**Supabase**
1. **New project** → région Europe (Paris).
2. **SQL Editor** : lance dans l'ordre `supabase/schema.sql`, `supabase/maj-lot3.sql`, puis `supabase/cron.sql` (après l'étape 6).
3. **Authentication → Sign In / Providers** : désactive **Allow new users to sign up**.
4. **Authentication → Users → Add user** : un compte par testeur, **Auto Confirm User** coché.
5. **aistudio.google.com** → **Get API key**. ⚠️ N'active jamais la facturation sur ce projet Google : c'est ce qui garantit la gratuité.
6. **Edge Functions → Secrets** : `GEMINI_API_KEY` et `CRON_SECRET`.
7. **Edge Functions → Deploy a new function → Via Editor** → nom `analyser` → code de `supabase/functions/analyser/index.ts` → **Deploy**, puis désactive la vérification JWT.
8. **Project Settings → API Keys** : URL du projet et clé publishable → dans `config.js`.

**GitHub**
1. Dépôt public `oeniscan`, envoie tous les fichiers, y compris `.github/workflows/deploy.yml`.
2. **Settings → Pages** → Source : **GitHub Actions**.
3. Sur Android, ouvre l'adresse dans Chrome → ⋮ → **Installer l'application**.

## Bon à savoir

- `config.js` est public, c'est normal. La sécurité repose sur les règles de la base : sans compte, on ne voit rien, et chacun ne modifie que ses propres scans.
- **Supabase gratuit** : 500 Mo de base et 1 Go de photos (environ 300 Ko par photo). Le projet se met en pause après 7 jours sans activité : un clic le relance.
- **Gemini gratuit** : quotas par minute et par jour. Le moteur essaie plusieurs modèles dans l'ordre (secret `MODELES_GEMINI` pour changer la liste). En cas de refus, il réessaie au bout de 15 min, puis 30 min, 1 h, 2 h, 4 h, et ensuite toutes les 6 h.
- **Sans IA** : le premier usage télécharge le lecteur OCR (quelques Mo), qui reste ensuite en cache. Il faut compter 3 à 10 s par photo selon le téléphone.

## Tables

| Table | Contenu |
|---|---|
| `profils` | testeurs (pseudo) |
| `scans` | une bouteille : statut, moteur, file d'attente, texte brut lu |
| `photos` | 1 à 3 photos avant + 1 à 3 arrière |
| `detections` | **tous** les champs lus (fiche + autres mentions) et leurs corrections |
| `vins` | fiche validée, mêmes colonnes que la table vins d'Œnoleptica (+ vigneron à plat) |
| `evaluations` | banc d'essai du moteur sans IA : attendu / lu / juste, par version |
| `stats_champs`, `stats_banc` (vues) | fiabilité par champ et par moteur |

Export du jeu de données : **Table Editor** → table → **Export to CSV**.
