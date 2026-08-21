---
name: fast-commit
description: >-
  Effectue rapidement un ou plusieurs commits Git sur les modifications en cours.
  Découpe intelligemment les changements en commits atomiques et clairs sans faire de session à rallonge.
  À utiliser lorsque l'utilisateur demande de 'commiter', 'commit les fichiers', 'sauvegarder les changements' ou 'découper les commits'.
---

# Workflow de Commit Rapide (Fast Commit)

Ce skill permet d'analyser, découper et créer un ou plusieurs commits de manière rapide, efficace et directe.

---

## ⚡ Principes Directeurs

1. **Vitesse & Autonomie** : Minimiser les échanges conversationnels. Ne poser de questions qu'en cas d'ambiguïté réelle.
2. **🚫 Pas de Tests / Builds** : Ne JAMAIS exécuter de tests automatisés (ex: `flutter test`, `deno test`, `npm test`, `pg_prove`, `pytest`, etc.), ni de build ou de linter avant/après le commit. L'IA doit simplement suivre les consignes et exécuter les commits sans lancer de tests préalables ni phase de validation.
3. **Commits Atomiques** : Si des fichiers concernent des sujets différents (ex: refactoring + nouvelle feature + docs), découper en plusieurs commits distincts.
4. **Norme Conventional Commits** : Messages clairs et normés (`feat:`, `fix:`, `refactor:`, `docs:`, `chore:`, `style:`, `test:`, `perf:`).

---

## 🌿 Étape 1 : Vérification de la Branche & Isolation (Branching)

1. Obtenir le nom de la branche courante :
   ```bash
   rtk git branch --show-current
   ```
2. **Si la branche courante est `master` ou `main`** :
   - Déduire automatiquement le type de changement principal (`feat`, `fix`, `docs`, `refactor`, `chore`).
   - Nommer et créer une branche dédiée au format `<type>/<sujet-court-kebab-case>` (ex: `fix/auth-logo-transition`, `feat/cost-simulation`, `docs/update-skills`).
   - Exécuter immédiatement :
     ```bash
     rtk git checkout -b <type>/<sujet-court-kebab-case>
     ```
   - *Remarque* : Ne jamais engager directement sur `master` ou `main`.

---

## 🔍 Étape 2 : Inspection des Modifications

Exécuter rapidement :
```bash
rtk git status --short
rtk git diff --stat
```

- Vérifier s'il y a des fichiers non suivis (*untracked*) ou des modifications indexées (*staged*) / non indexées (*unstaged*).
- **Garde-fou Sécurité / Ambiguïté** : Si des fichiers sensibles (ex: `.env`, clés API, fichiers temporaires) ou ambigus sont détectés, demander immédiatement confirmation à l'utilisateur avant d'inclure ces fichiers.
- **Rappel Strict** : Ne lancer AUCUNE commande de test ou de vérification de build.

---

## 📦 Étape 3 : Groupement Intelligent des Changements

Organiser les fichiers en groupes logiques et cohérents. Exemples :
- **Groupe 1 (Feature/Logic)** : Composants, modules métier, services API.
- **Groupe 2 (Config/Build)** : `package.json`, `.gitignore`, configs de build.
- **Groupe 3 (Docs/Skills)** : `SKILL.md`, `README.md`, documentation.

*Remarque : Si tous les changements concernent une seule et même tâche, effectuer 1 seul commit.*

---

## 🚀 Étape 4 : Exécution des Commits

Pour chaque groupe logique :

1. Indexer uniquement les fichiers du groupe :
   ```bash
   rtk git add <fichier1> <fichier2> ...
   ```
2. Créer le commit avec un message concis au format Conventional Commit :
   ```bash
   rtk git commit -m "<type>(<scope>): <description courte>"
   ```

---

## 📊 Étape 5 : Synthèse Rapide

Une fois les commits créés, afficher un récapitulatif synthétique :
- Nom de la branche (créée ou existante).
- Liste des commits créés (hash court + message).
- État final (`git status --short`).

