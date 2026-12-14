# Oeniscan

## À venir
- Intégration du moteur sans IA dans Œnoleptica, une fois l'objectif atteint (95 % de champs clés justes sur au moins 50 bouteilles)
- Reconnaissance d'une bouteille déjà scannée par son image (embeddings), une fois quelques dizaines de bouteilles validées
- Piste : connexion Google avec inscription automatique et liste d'invités

## 1.0.0 — 2026-12-14 — Appli Android et lecture ML Kit
### Nouveautés
- Oeniscan devient une appli Android (APK, Capacitor) compilée par GitHub Actions, publiée en Release et rangée dans livrables/
- Lecture du texte des étiquettes par ML Kit de Google, sur le téléphone, hors ligne et gratuite, à la place de Tesseract
- Résultat immédiat après chaque scan : texte lu et champs rangés par les règles, sans attendre de service externe
- L'IA devient un affinage facultatif du rangement, fait en arrière-plan quand Gemini répond
- Gemini reçoit le texte déjà lu et 2 photos de contrôle au lieu de 6 photos, ce qui sollicite beaucoup moins les quotas gratuits
- File d'attente gérée par l'appli : relance à l'ouverture, au retour dans l'appli, toutes les 5 minutes et après chaque scan
- Boutons « Relire sans IA », « Affiner avec l'IA » et « Annuler l'affinage IA » sur chaque scan
- Une fiche validée n'est plus jamais écrasée par un affinage IA arrivé en retard
- Banc d'essai du moteur sans IA basé sur ML Kit (version mlkit-v1)
- Signature fixe : chaque nouvel APK s'installe par-dessus le précédent
- Numéro de version unique, lu dans package.json par l'appli et par l'APK
### Correctifs
- File d'attente du lot 3 abandonnée : plus de tâche planifiée, de secret ni de réglage JWT côté serveur
- Scans bloqués en erreur, incomplets ou en cours remis en lecture automatique à l'ouverture de l'appli
- Prise de photo qui ouvrait la galerie au lieu de l'appareil photo sur Android 11 et plus

## 0.3 — 2026-12-01 — Lot 3
### Nouveautés
- Choix du moteur d'analyse sur l'écran de scan : avec IA (Gemini) ou sans IA
- Moteur sans IA sur le téléphone : lecture OCR Tesseract, règles et dictionnaires
- Référentiel de départ : appellations, cépages et départements français
- Le moteur sans IA réapplique les corrections déjà faites dans la base
- Relance de l'analyse d'un scan avec l'un ou l'autre moteur
- Banc d'essai : le moteur sans IA relit une bouteille validée et compare champ par champ
- Test des bouteilles validées 5 par 5 depuis l'écran de fiabilité
- Statistiques de fiabilité séparées pour chaque moteur
- File d'attente des analyses IA avec relance automatique toutes les 10 minutes
- Délai croissant entre deux essais quand Gemini refuse (de 15 minutes à 6 heures)
- Fichier de déploiement GitHub Actions inclus dans le dépôt
### Correctifs
- Les scans ne restent plus en erreur quand Gemini est indisponible : ils repartent en file
- Libération automatique des scans bloqués en cours d'analyse
- Remise en file des scans en erreur ou incomplets existants
- Droits d'accès aux tables intégrés au script d'installation

## 0.2.1 — 2026-11-30 — Correctifs de déploiement
### Nouveautés
- Fichier de déploiement GitHub Actions (deploy.yml)
### Correctifs
- Droits d'accès aux tables manquants sur les projets Supabase récents (erreur « permission denied »)

## 0.2 — 2026-11-30 — Lot 2
### Nouveautés
- Moteur d'analyse passé sur Gemini en offre gratuite
- Bascule automatique entre plusieurs modèles Gemini, chacun avec son propre quota
### Correctifs
- Suppression de l'API Claude payante : coût de fonctionnement ramené à 0 €

## 0.1 — 2026-11-30 — Lot 1
### Nouveautés
- PWA installable, hébergée sur GitHub Pages, avec logo œil et verre de vin
- Base centralisée sur Supabase, partagée entre plusieurs testeurs
- Connexion par e-mail et mot de passe, comptes créés par l'administrateur
- Scan de 1 à 3 photos de l'étiquette avant et de la contre-étiquette
- Analyse des photos par IA, avec texte brut lu photo par photo
- Fiche aux colonnes de la table vins d'Œnoleptica
- Autres mentions détectées rangées à part (bio, sulfites, médailles…)
- Confiance et photo source affichées pour chaque champ
- Correction et validation des champs, enregistrées dans la table d'apprentissage
- Liste des scans avec filtre Tous / Les miens
- Écran de fiabilité du moteur et classement des contributeurs
