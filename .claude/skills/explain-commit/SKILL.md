---
name: explain-commit
description: >-
  Explique en détail et presque ligne par ligne les modifications apportées par un ou plusieurs commits Git.
  À utiliser lorsque l'utilisateur demande d'expliquer, analyser ou décortiquer un commit (ex: 'explique le commit abc123',
  'analyse les 3 derniers commits ligne par ligne', 'revue du diff').
---

# Workflow d'Explication de Commits (Ligne par Ligne)

Ce skill guide l'analyse approfondie et pédagogique de commits Git (un seul commit par défaut, ou une plage/série de commits).

---

## ⚡ Principes Directeurs

1. **🚫 Analyse Statique Pure (Pas d'Exécution ni de Tests)** : Ne JAMAIS exécuter de suites de tests (ex: `flutter test`, `deno test`, `pgTAP`, `npm test`, `pytest`, etc.), ni de scripts ou commandes de build. L'analyse est purement statique et documentaire.
2. **Pédagogie & Précision** : Expliquer les intentions, le code ligne par ligne et les impacts sans supputations.
3. **Restitution Sélective par Artifact** :
   - **Commits substantiels / techniques (`feat`, `fix`, `refactor`, `perf`, changements de code métier/DB)** : Rédiger l'explication sous la forme d'un artifact Markdown dédié nommé d'après le message du commit (ex: `commit_explanation_<slug_du_message>.md`).
   - **Commits mineurs ou d'accompagnement (`docs`, `chore`, `style`, retouches mineures)** : **NE PAS créer d'artifact**. Expliquer ou synthétiser ces commits directement dans le message de réponse pour ne pas encombrer les artifacts.

---

## Étape 1 : Extraction du Contexte Git

1. **Identification de la cible :**
   - Si un hash de commit est fourni : `rtk git show <hash>`
   - Si une plage est fournie (ex: `HEAD~3..HEAD` ou `branchA..branchB`) : `rtk git log --oneline <plage>` puis `rtk git log -p <plage>`
   - Si aucun hash n'est spécifié : vérifier le dernier commit avec `rtk git show HEAD` ou demander confirmation.
   - Si le diff paraît volumineux : inspecter d'abord la liste des fichiers modifiés avec `rtk git show --stat <hash>`.

2. **Inspection du contexte de code :**
   - Si une ligne modifiée dépend d'une fonction ou variable distante, utiliser `view_file` ou `grep_search` pour examiner le code environnant dans le fichier source afin d'offrir une explication exacte et sans supputations.
   - **Rappel Strict** : Ne lancer aucun test ou build en arrière-plan.

---

## Étape 2 : Filtrage & Création des Artifacts d'Analyse

Pour chaque commit analysé :

1. **Évaluer l'utilité d'un Artifact** :
   - **Commits de Documentation / Trivial (`docs:`, `chore:`, typos, formatting)** : Expliquer brièvement dans le corps de la réponse textuelle (ex: *"Commit `e823a2c` (`docs`) : Ajout de l'ADR 0003 expliquant pourquoi la réponse rapide sur push distant n'est pas retenue."*). **Aucun artifact n'est généré pour ce type de commit.**
   - **Commits de Code / Feature / Fix / Refactor (`feat:`, `fix:`, `refactor:`, `perf:`)** : Créer un **Artifact Markdown dédié** au format `commit_explanation_<slug_du_message>.md`.

2. **Format de l'Artifact (uniquement pour les commits substantiels)** :
   - Nommage : `commit_explanation_<slug_du_message>.md` (kebab-case/slug du message sans caractères spéciaux).

### Structure du Document Artifact :

# 📖 Analyse Détaillée du Commit `<hash>`

## 1. 📌 Résumé Global
- **Objectif du/des commit(s)** : Pourquoi ce changement a-t-il été effectué ? (Bug fix, refactoring, nouvelle fonctionnalité, optimisation).
- **Périmètre & Fichiers touchés** : Liste concise des modules et fichiers impactés.

---

## 2. 🔍 Analyse Détaillée des Fonctions & Fichiers (Ligne par Ligne)

Pour chaque fichier modifié :

### 📄 `chemin/vers/fichier.ext`

Pour chaque fonction ou bloc de modifications (hunk) :

```diff
- code supprimé ou modifié
+ nouveau code ajouté
```

- **Explication ligne par ligne / bloc par bloc :**
  - **Ligne `X` à `Y` (`+` / `-`)** : Explication précise de la syntaxe et de l'instruction.
  - **Rôle de la fonction / ligne** : Ce que fait la fonction et pourquoi elle est nécessaire.
  - **Raison du changement** : Pourquoi cette ligne a été modifiée/ajoutée plutôt que l'ancienne.
  - **Subtilités techniques** : Gestion des types, cas limites (edge cases), effets de bord, ou dépendances impactées.

---

## 3. 🧪 Analyse des Fichiers de Tests Modifiés (si applicable)

*(Ne s'applique que si le commit inclut des fichiers de test. Ne JAMAIS lancer les tests.)*
Pour chaque fichier de test ajouté ou modifié :

- **Quoi (Périmètre couvert)** : Quelles fonctionnalités, fonctions PL/pgSQL ou méthodes sont testées ?
- **Comment (Méthodologie & Scénarios)** :
  - Quels jeux de données (*fixtures*) sont instanciés ?
  - Quelles assertions (ex: `is`, `ok`, `throws_ok` en pgTAP ou `expect()` en Dart) sont écrites dans le code ?
  - Quels cas limites ou scénarios d'erreur sont simulés ?
- **Pourquoi (Raison d'être des tests)** :
  - Quel risque ou régression ce test empêche-t-il ?
  - Pourquoi ces cas spécifiques ont-ils été retenus plutôt que d'autres ?

---

## 4. 🛡️ Impact, Risques & Recommandations
- **Compatibilité & API** : Y a-t-il un risque de cassure (breaking change) pour d'autres parties du projet ?
- **Performance & Sécurité** : Vérification des fuites de mémoire, requêtes N+1, entrées utilisateur non assainies, RLS.

---

## Conseils de Rédaction

- **Artifact Obligatoire** : Générer le document via les outils de création d'artifact pour préserver la richesse des explications.
- **Précision absolue** : Ne devine jamais la raison d'un paramètre ou d'une méthode ; vérifie dans le code source si nécessaire.
- **Lisibilité** : Utilise des blocs de code diff colorés et des listes à puces claires.
- **Pédagogie** : Explique non seulement *ce que fait* la ligne, mais *pourquoi* elle a été écrite ainsi.
- **🚫 Pas d'exécution** : Ne lancer aucun test ou build en arrière-plan. L'IA doit simplement suivre les consignes sans chercher à valider ou exécuter les tests.

