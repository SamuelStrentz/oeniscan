# Oeniscan

Appli Android de scan d'étiquettes de vin, partagée entre plusieurs testeurs. Elle constitue une base d'étiquettes annotées (photos, texte lu, champs corrigés) pour mettre au point un moteur de lecture **autonome, sans IA externe**, avant de l'intégrer à Œnoleptica.

**Coût : 0 €.** GitHub (compilation de l'APK), Supabase (offre gratuite), ML Kit de Google (gratuit, sur le téléphone) et Gemini (offre gratuite, facultatif).

## Comment ça marche

1. **Photos** : 1 à 3 de l'étiquette avant, 1 à 3 de la contre-étiquette, envoyées dans la base partagée.
2. **Lecture immédiate, sur le téléphone** : ML Kit lit le texte de chaque photo (hors ligne). Des règles, des dictionnaires et les corrections déjà faites rangent ce texte dans les champs. Le résultat s'affiche tout de suite.
3. **Affinage IA, facultatif** (choix « Avec IA ») : Gemini reçoit le texte lu et 2 photos de contrôle, et range mieux les champs. S'il est indisponible, la demande reste en file et l'appli la relance toute seule (à l'ouverture, au retour dans l'appli, toutes les 5 minutes). Tu peux corriger et valider sans l'attendre : une fiche validée n'est jamais écrasée.
4. **Correction et validation** : chaque correction est enregistrée et sert d'apprentissage.
5. **Banc d'essai** : sur une bouteille validée, « Tester le moteur sans IA » relit les photos et compare champ par champ. Menu ⋯ → **Fiabilité des moteurs** : score global, test des bouteilles 5 par 5. Objectif d'autonomie : 95 % de champs clés justes sur au moins 50 bouteilles.

---

## Passage de la 0.3 (PWA) à la 1.0 (APK)

**Supabase**
1. **SQL Editor** : colle `supabase/maj-1.0.sql` → **Run**. Le script peut être relancé sans risque, que la mise à jour du lot 3 ait été faite ou non. Il arrête l'ancienne tâche planifiée et remet en lecture les scans bloqués. Tes données sont conservées.
2. **Edge Functions → analyser** : remplace le code par `supabase/functions/analyser/index.ts` → **Deploy**. Le réglage JWT peut rester tel quel.
3. **Edge Functions → Secrets** : `GEMINI_API_KEY` reste nécessaire. `CRON_SECRET` ne sert plus, tu peux le supprimer.

**GitHub**
1. Remplace le contenu du dépôt `oeniscan` par celui du zip. Les anciens fichiers de la PWA (`sw.js`, `manifest.webmanifest`, `app.js`, `.github/workflows/deploy.yml`…) doivent disparaître.
   - Le zip contient plus de 100 fichiers et un dossier caché `.github` : utilise **GitHub Desktop** (ou git) plutôt que l'envoi par le site, limité à 100 fichiers.
2. Avant d'envoyer, recopie l'URL et la clé de ton ancien `config.js` dans **`src/config.js`**.
3. Onglet **Actions** : le workflow « APK Android » démarre tout seul, pour 5 à 8 minutes environ.
4. L'APK apparaît dans **Releases** (`Oeniscan-1.0.0.apk`) et dans `livrables/`.
5. Facultatif : **Settings → Pages** → désactive GitHub Pages, la PWA ne sert plus.

**Sur le téléphone**
1. Ouvre la page **Releases** du dépôt depuis le téléphone et télécharge l'APK.
2. Ouvre-le et accepte l'installation depuis ce navigateur.
3. Les versions suivantes s'installent par-dessus, sans désinstaller (signature fixe).
4. Pour les testeurs : envoie-leur le lien de la page Releases. Leurs identifiants ne changent pas. Android uniquement.

## Installation complète (nouveau projet Supabase)

1. **New project** → région Europe (Paris).
2. **SQL Editor** : lance `supabase/schema.sql`, puis `supabase/maj-1.0.sql`.
3. **Authentication → Sign In / Providers** : désactive **Allow new users to sign up**.
4. **Authentication → Users → Add user** : un compte par testeur, **Auto Confirm User** coché.
5. **aistudio.google.com** → **Get API key**. ⚠️ N'active jamais la facturation sur ce projet Google : c'est ce qui garantit la gratuité.
6. **Edge Functions → Secrets** : `GEMINI_API_KEY`.
7. **Edge Functions → Deploy a new function → Via Editor** → nom `analyser` → code de `supabase/functions/analyser/index.ts` → **Deploy**.
8. **Project Settings → API Keys** : URL du projet et clé publishable → dans `src/config.js`.

## Publier une nouvelle version

1. Modifier le code.
2. Changer `version` dans `package.json`. C'est le seul endroit : l'appli, l'APK et le nom du fichier le lisent.
3. Ajouter la section correspondante en haut de `CHANGELOG.md`.
4. Pousser sur `main` : GitHub compile, remplace l'ancien APK dans `livrables/` et crée la Release.

## Bon à savoir

- `src/config.js` est public, c'est normal. La sécurité repose sur les règles de la base : sans compte, on ne voit rien, et chacun ne modifie que ses propres scans.
- La clé de signature (`android/app/oeniscan.keystore`) est dans le dépôt pour que tout fonctionne sans configuration. Elle ne protège rien de sensible : appli perso, hors Play Store.
- **Supabase gratuit** : 500 Mo de base et 1 Go de photos (environ 300 Ko par photo). Le projet se met en pause après 7 jours sans activité : un clic le relance.
- **Gemini gratuit** : quotas par minute et par jour. Le serveur essaie plusieurs modèles dans l'ordre (secret `MODELES_GEMINI` pour changer la liste). En cas de refus, l'appli réessaie au bout de 15 min, puis 30 min, 1 h, 2 h, 4 h, et ensuite toutes les 6 h.

## Structure

```
index.html, src/main.js       interface (écrans, file d'attente, validation, banc d'essai)
src/moteur-local.js           lecture ML Kit + rangement par règles et dictionnaires
src/referentiel.js            appellations, cépages, départements
src/config.js                 URL et clé Supabase
android/                      projet Android (Capacitor)
android/app/src/main/java/perso/oeniscan/OeniscanOcrPlugin.java   lecture ML Kit
supabase/                     base (schema.sql, maj-1.0.sql) et fonction « analyser » (IA)
.github/workflows/apk.yml     compilation automatique de l'APK
livrables/                    dernier APK compilé
```

## Tables

| Table | Contenu |
|---|---|
| `profils` | testeurs (pseudo) |
| `scans` | une bouteille : statut de lecture, moteur, affinage IA, texte lu |
| `photos` | 1 à 3 photos avant + 1 à 3 arrière |
| `detections` | **tous** les champs lus (fiche + autres mentions) et leurs corrections |
| `vins` | fiche validée, mêmes colonnes que la table vins d'Œnoleptica (+ vigneron à plat) |
| `evaluations` | banc d'essai du moteur sans IA : attendu / lu / juste, par version |
| `stats_champs`, `stats_banc` (vues) | fiabilité par champ et par moteur |

Export du jeu de données : **Table Editor** → table → **Export to CSV**.
