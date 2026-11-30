# Oeniscan — lot 2

Application de scan d'étiquettes de vin, partagée entre plusieurs testeurs, pour constituer une base d'étiquettes annotées (photos, texte lu, champs corrigés) et mettre au point un moteur de lecture avant de l'intégrer à Œnoleptica.

**Coût : 0 €.** GitHub Pages, Supabase (offre gratuite) et Gemini (offre gratuite, sans carte bancaire).

- **Appli (PWA)** : hébergée sur GitHub Pages (les fichiers à la racine).
- **Base centralisée + photos + moteur** : Supabase (offre gratuite), dossier `supabase/`.
- **Lecture des étiquettes** : Gemini (API Google, offre gratuite), appelé uniquement depuis Supabase : la clé n'est jamais dans l'appli.

---

## 1. Supabase (≈ 15 min, une seule fois)

1. Crée un compte sur **supabase.com** → **New project** → nom `oeniscan`, région **Europe (Paris)**, note le mot de passe de la base.
2. **SQL Editor** → **New query** → colle tout le contenu de `supabase/schema.sql` → **Run**. Ça crée les tables, la sécurité, le bucket photos et les statistiques.
3. **Authentication → Sign In / Providers** : désactive **Allow new users to sign up** (seuls les comptes que tu crées pourront entrer).
4. **Authentication → Users → Add user → Create new user** : un e-mail et un mot de passe par testeur, coche **Auto Confirm User**. Le pseudo est créé automatiquement (modifiable dans le menu ⋯ de l'appli).
5. **Clé Gemini** : sur **aistudio.google.com** (connecté avec ton compte Google) → **Get API key** → **Create API key**. ⚠️ N'active **jamais** la facturation (*billing*) sur ce projet Google : c'est ce qui garantit que tout reste gratuit. Sans facturation, Google refuse simplement les requêtes au-delà du quota, sans rien te facturer.
6. **Edge Functions → Secrets** → ajoute `GEMINI_API_KEY` = ta clé.
7. **Edge Functions → Deploy a new function → Via Editor** → nom **`analyser`** (exactement) → remplace le code par le contenu de `supabase/functions/analyser/index.ts` → **Deploy**.
8. **Project Settings → API Keys** : copie l'**URL du projet** et la clé **publishable** (ou **anon**), puis colle-les dans `config.js`.

## 2. GitHub (≈ 5 min)

1. Crée un dépôt public **`oeniscan`**.
2. **Add file → Upload files** → glisse tout le contenu du zip (avec `config.js` rempli) → **Commit**.
3. **Settings → Pages** → Source : **Deploy from a branch** → `main` / `(root)` → **Save**.
4. Après 1 à 2 minutes : `https://<ton-pseudo-github>.github.io/oeniscan/`
5. Sur Android, ouvre l'adresse dans Chrome → ⋮ → **Installer l'application**.

Pour les testeurs : envoie-leur l'adresse et leurs identifiants.

## 3. Bon à savoir

- `config.js` est public : c'est normal. L'URL et la clé publishable sont faites pour ça. La sécurité est assurée par les règles de la base : sans compte, on ne voit rien, et chacun ne peut modifier que ses propres scans.
- **Offre gratuite Supabase** : 500 Mo de base et 1 Go de photos. Les photos sont compressées (environ 300 Ko), ça laisse de la place pour 500 bouteilles ou plus à 6 photos. Le projet se met en pause après 7 jours sans activité : un clic dans le tableau de bord le relance.
- **Quotas Gemini gratuits** : nombre de requêtes limité par minute et par jour (remise à zéro à minuit, heure du Pacifique, donc vers 9 h en France). Le moteur essaie plusieurs modèles dans l'ordre (`gemini-3.8-flash`, puis `gemini-3.6-flash`, puis `gemini-2.5-flash`), chacun ayant son propre quota. Si tout est épuisé, le scan reste en « Erreur » avec ses photos : bouton **Relancer l'analyse** le lendemain. Pour changer la liste, ajoute un secret `MODELES_GEMINI` (noms séparés par des virgules, voir la liste des modèles gratuits sur aistudio.google.com).
- **Confidentialité** : en offre gratuite, Google peut utiliser les photos envoyées pour améliorer ses produits. Pour des étiquettes de vin, c'est sans enjeu.
- **Mises à jour** : renvoie les fichiers sur GitHub. L'appli charge toujours la dernière version quand il y a du réseau.

## 4. Comment le moteur apprend

À chaque analyse, la fonction `analyser` envoie à Gemini, en plus des photos :
- les 8 dernières fiches validées (le format attendu) ;
- les 30 dernières corrections (« tu as lu X, c'était Y ») ;
- les dictionnaires des domaines et appellations déjà validés.

Chaque champ lu est rangé dans la table `detections` (valeur lue, confiance, photo source), qu'il fasse partie de la fiche Œnoleptica ou non. À la validation, la valeur finale et le statut (`valide`, `corrige`, `ajoute`) y sont enregistrés, et la fiche propre part dans la table `vins`.

**Critère « prêt pour Œnoleptica »** (menu ⋯ → Fiabilité du moteur) : moins de 5 % de corrections sur les champs clés, sur au moins 50 scans validés.

## 5. Tables

| Table | Contenu |
|---|---|
| `profils` | testeurs (pseudo) |
| `scans` | une bouteille : statut, texte brut lu, modèle, tokens |
| `photos` | 1 à 3 photos avant + 1 à 3 arrière |
| `detections` | **tous** les champs lus (fiche + autres mentions) et leurs corrections |
| `vins` | fiche validée, mêmes colonnes que la table vins d'Œnoleptica (+ vigneron à plat) |
| `stats_champs` (vue) | taux de correction par champ sur les 50 derniers scans validés |

## 6. Vers un moteur indépendant

Le but de cette phase est de se constituer un jeu de données réutilisable. Pour chaque bouteille validée, la base contient :
- les photos (bucket `etiquettes`) ;
- le texte brut lu, photo par photo (`scans.texte_brut`) ;
- chaque champ avec la valeur lue, la valeur juste, la confiance et la photo source (`detections`).

C'est exactement ce qu'il faudra plus tard pour entraîner ou évaluer un moteur maison (OCR + règles, ou petit modèle local). Export : **Table Editor** → table → **Export to CSV**.
