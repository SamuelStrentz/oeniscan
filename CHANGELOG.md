# Laubre

## À venir

- Piste : vérifier l'import GEDCOM sur le vrai fichier exporté de Genebase
- Piste : base hébergée sur Supabase, en gardant SQLite dans le téléphone pour le hors ligne
- Piste : photos et documents scannés
- Piste : descendants et collatéraux (frères, sœurs, enfants, cousins)
- Piste : export PDF de l'arbre
- Piste : fusion de deux versions de la base (téléphone et PC)

## 0.6.0 — 2026-11-27 — Lot 6

### Nouveautés

- Parent inconnu : pastille dans la fiche de saisie, bulle grisée, libellé « Parent inconnu » et branche fermée
- Parent inconnu exclu des statistiques, du contrôle, de la recherche et de l'export GEDCOM
- Contrôle des données dans le Profil : informations manquantes et incohérences de dates, avec accès direct à l'individu dans l'arbre

### Correctifs

- Suppression de l'écriture inclusive dans l'interface et le code
- Compteur des Générations au singulier (« 1 famille »)

## 0.5.0 — 2026-11-27 — Lot 5

### Nouveautés

- Pastille Belle-famille dans les Générations : lignée de la conjointe masquée par défaut, réglage mémorisé par arbre
- Belle-famille prise en compte ou non dans les Générations, le Profil, les Stats et le contrôle

### Correctifs

- Retrait du bouton « Ajouter » de l'écran Générations

## 0.4.0 — 2026-11-27 — Lot 4

### Nouveautés

- Appui long sur une bulle ou une vignette : options (fiche, modifier) et accès aux actes renseignés
- Import GEDCOM : choix des générations à importer, avec détail par individu

### Correctifs

- La fiche n'affiche plus l'URL de la source, seulement « Acte sourcé »

## 0.3.0 — 2026-11-27 — Lot 3

### Nouveautés

- Flèche vers le conjoint à côté de la bulle centrale
- Profession et source (texte ou lien) pour chaque événement
- Part des actes sourcés dans le Profil
- Quatrième écran Stats : lieux, âges, générations, décennies, prénoms et noms
- Recherche d'un individu par prénom ou nom
- Import et export GEDCOM, sans jamais remplacer un individu déjà présent

### Correctifs

- Un événement désactivé compte comme complet dans la complétude
- Le niveau n'est plus modifiable sur un individu existant

## 0.2.0 — 2026-11-27 — Lot 2

### Nouveautés

- Nom de famille forcé en majuscules
- Pastilles Naissance, Mariage et Décès pour renseigner ou non chaque événement
- Un simple appui sur la bulle verte ouvre la fiche

### Correctifs

- Ajout automatique des « / » dans les dates
- Message de création de la souche

## 0.1.0 — 2026-11-27 — Lot 1

### Nouveautés

- Base SQLite compatible avec le logiciel PC, stockée dans le téléphone
- Première ouverture en trois étapes : base, dossier, souche
- Arbre en bulles centré sur la souche, avec recentrage et fiche flottante
- Écrans Générations et Profil, reliés par une zone de swipe
- Fiche de saisie d'un individu avec remplissage des lieux et anciennes régions
- Valeurs proposées à partir de l'enfant et du conjoint
- Copie automatique de la base dans un dossier du téléphone
- Déploiement sur GitHub Pages
