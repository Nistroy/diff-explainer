# Spécification de Refonte UI : Diff-Explainer (Style VS Code & 3 Acteurs)

Ce document formalise la refonte de l'interface utilisateur de **Diff-Explainer**, issue des retours d'usage et des discussions d'ergonomie.

---

## 1. Objectifs & Constats

### Problèmes de l'interface précédente
- **Surcharge cognitive** : empilement vertical infini des explications, des diagrammes et des diffs de tous les fichiers à la suite.
- **Confusion sur les rôles** : manque de clarté entre ce que l'utilisateur a demandé, ce que Claude Code a exécuté et ce que Gemini a analysé.
- **Diffs bruts difficiles à lire** : succession de lignes `+` et `-` monochromes, sans navigation aisée d'un fichier à l'autre.
- **Vocabulaire trop technique** : le terme interne « Tour 1, Tour 2 » créait une barrière au lieu d'offrir une lecture naturelle sous forme de fil d'activité.

### Solutions clés adoptées
1. **Organisation en 3 Acteurs visuels distincts** (Utilisateur ➔ Claude Code ➔ Gemini).
2. **Affichage du Diff en mode Side-by-Side (Split Diff) façon VS Code / Antigravity**.
3. **Volet latéral "Changes" (Source Control)** pour sélectionner et inspecter un fichier à la fois.
4. **Intégration directe avec l'IDE** (bouton pour ouvrir n'importe quel fichier modifié/créé dans Antigravity).

---

## 2. Déroulé d'un Échange : Les 3 Acteurs

Chaque échange est structuré chronologiquement en trois blocs visuels nettement différenciés par leur design et leur typographie :

```
┌────────────────────────────────────────────────────────────────────────┐
│ 👤 UTILISATEUR (Bulle Prompt)                                          │
│ Fond sobre ardoise / bleu doux                                         │
│ • Texte complet du prompt envoyé                                       │
│ • Métadonnées : Horodatage relatif, branche, projet                     │
└────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ 🤖 CLAUDE CODE (Activité & Exécution)                                  │
│ Fond sombre technique / terminal                                      │
│ • Accordéon des outils exécutés (Read, Bash, Write, Edit, Sub-agents) │
│ • Fichiers inspectés, commandes shell et tests réussis / échoués       │
│ • Synthèse / message final envoyé par Claude                           │
└────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│ ✨ GEMINI EXPLAINER (Analyse & Pédagogie)                               │
│ Accentuation Violette / Améthyste (Google AI)                          │
│ • 🎯 Synthèse du changement & intention architecturale                  │
│ • ⚠️ Points de vigilance (Watch-out)                                   │
│ • 📊 Diagramme Mermaid Avant/Après (dépliable / accordéon)              │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Architecture du Diff : Vue Side-by-Side (VS Code Style)

L'onglet principal **« Explication & Diff »** adopte la disposition d'un IDE :

```
┌─────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│ Header : [Titre Session] • branche: master • 3 fichiers modifiés • il y a 5 min                        │
├─────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│ [ 📖 Explication & Diff (Actif) ]                  [ 💬 Déroulé & Activité ]                            │
├──────────────────────────┬──────────────────────────────────────────────────────────────────────────────┤
│ 📂 CHANGES (Volet Gauche)│ 📄 supabase/migrations/0007_events_rls.sql             [ 🚀 Ouvrir dans IDE ]│
│                          ├──────────────────────────────────────┬───────────────────────────────────────┤
│ [M] server/api.ts   +2 -1│ ── Original (Avant) ──────────────── │ ── Working Tree (Après) ───────────── │
│ [A] 0007_events_rls.sql  │ 20   -- Ancien schéma                │ 20   -- Nouveau schéma avec RLS       │
│ [M] timeline.test.ts +1  │ 21 - select * from events;           │ 21 + enable row level security;       │
│                          │                                      │      ┌──────────────────────────────┐ │
│                          │                                      │      │ 💡 Note Gemini               │ │
│                          │                                      │      │ À partir de cette ligne, la  │ │
│                          │                                      │      │ table refuse tout par défaut.│ │
│                          │                                      │      └──────────────────────────────┘ │
│                          │                                      │ 22 + create policy events_select...   │
└──────────────────────────┴──────────────────────────────────────┴───────────────────────────────────────┘
```

### A. Volet Latéral Gauche ("Changes")
- Liste filtrable des fichiers modifiés lors de l'échange.
- Badges d'état standard :
  - `[A]` (Vert) : Nouveau fichier créé (`Write`).
  - `[M]` (Bleu/Orange) : Fichier modifié (`Edit`).
  - `[D]` (Rouge) : Fichier supprimé.
- Compteurs de lignes ajoutées/supprimées (`+12, -4`).
- Indicateur visuel du nombre d'annotations d'explications rattachées au fichier.
- Clic sur un fichier ➔ Met à jour instantanément la vue centrale.

### B. Panneau Central : Split Diff (Side-by-Side)
- **Colonne de gauche** : Code avant modification (suppressions surlignées en rouge).
- **Colonne de droite** : Code après modification (ajouts surlignés en vert).
- **Synchronisation du défilement** entre les deux colonnes.
- **Cas des fichiers `Write` (créations)** : La colonne de gauche reste vide/grisée et la colonne de droite affiche l'intégralité du fichier créé en vert avec les annotations structurelles de Gemini.
- **Widgets d'annotations Gemini** : Les explications sont injectées sous forme de cartes élégantes directement sous la ligne concernée, avec bordure latérale colorée selon la sévérité (`key`, `warning`, `info`).

### C. Toolbar & Actions IDE
- Bouton **« Ouvrir dans Antigravity »** (ou IDE par défaut) pour chaque fichier.
- Mécanisme : protocole d'URL `antigravity://file/<chemin_absolu>` / `vscode://file/<chemin_absolu>` et fallback sur un endpoint local `/api/ide/open`.
- Toggle de bascule **Split (Côte à côte) / Unified (Ligne par ligne)** pour les écrans réduits.

---

## 4. Décisions tranchées à l'implémentation

La spec initiale laissait trois points ouverts. Ils ont été arbitrés :

| Point | Décision |
|---|---|
| Échelle du layout | **Coquille IDE + sélecteur de changement.** Les fichiers appartiennent à un tour, pas à la session : la page affiche un tour à la fois, choisi dans une barre horizontale. Header, onglets, sidebar et diff portent tous sur ce tour. |
| Ouverture IDE | **Protocole d'URL seul**, sans endpoint `/api/ide/open`. Aucune exécution de commande locale, donc aucune surface d'attaque serveur. L'éditeur cible est choisi dans la toolbar et mémorisé. |
| Chat Gemini | **Colonne repliable, ouverte par défaut**, pour laisser la place au diff côte à côte sur écran réduit. |

## 5. Écarts assumés par rapport au croquis

- **Pas de synchronisation de défilement JS.** Les deux colonnes vivent dans une seule grille CSS
  (`split-grid`) : les cellules gauche et droite d'une même ligne sont posées ensemble, donc
  l'alignement est structurel et les colonnes ne *peuvent pas* se désynchroniser. Les lignes
  longues passent à la ligne au lieu de défiler horizontalement, comme dans la vue unifiée.
- **Les notes Gemini traversent les deux colonnes** au lieu de tenir dans la colonne de droite. Une
  note est de la prose ; dans une demi-colonne elle devient illisible. Le côté concerné
  (ligne supprimée / ajoutée / contexte) est indiqué dans le libellé de la carte.
- **Libellés des colonnes : « Avant ce tour » / « Après ce tour »**, pas « Working Tree ». Ce qui
  est rendu est le diff enregistré au moment du tour ; l'arbre de travail a pu bouger depuis.
- **Badge `[R]` ajouté** pour les renommages, que `parseDiff` produit déjà. `[M]` est bleu (accent),
  `[A]` vert, `[D]` rouge — la spec hésitait entre bleu et orange.
- **Le glossaire cliquable est conservé** partout (`GlossText`) : la spec ne le mentionnait pas,
  mais c'est une fonctionnalité existante.
- **Les états `pending` / `error` / `observed`** sont rendus dans le bloc Gemini : ce sont des
  affirmations sur l'explication, pas sur le changement.

## 6. Découpage des Composants Applicatifs

| Composant | Rôle |
|---|---|
| `app/components/UserPromptCard.vue` | Acteur 1 : le prompt verbatim, avec projet, branche et horodatage relatif. |
| `app/components/ClaudeActivityCard.vue` | Acteur 2 : la timeline d'outils (`TurnTimeline`), les compteurs de lignes et le message final de Claude. |
| `app/components/GeminiExplainerCard.vue` | Acteur 3 : titre, synthèse, points de vigilance et diagramme Mermaid dépliable. Porte aussi les états en attente / en erreur / sans changement. |
| `app/components/FileChangesSidebar.vue` | Volet « Fichiers modifiés » : badge de statut, compteurs `+/−`, nombre d'explications, filtre texte. |
| `app/components/FileDiffPanel.vue` | Toolbar du fichier actif (ouverture IDE, bascule côte à côte / ligne par ligne), intention du fichier, notes orphelines. |
| `app/components/SideBySideDiff.vue` | Diff côte à côte en grille CSS unique. |
| `app/components/AnnotatedDiff.vue` | Rendu unifié — l'échappatoire pour écran étroit. Réduit au strict rendu des hunks. |
| `app/components/AnnotatedLineWidget.vue` | Carte de note Gemini, intercalée sous la ligne annotée, dans les deux modes. |
| `app/components/TurnSelector.vue` | Barre horizontale des changements de la discussion, avec pastille d'état et compteurs. |
| `app/pages/s/[id].vue` | Assemblage : header, sélecteur, onglets, sidebar, diff, chat repliable. |

`app/components/TurnCard.vue` a été supprimé : les trois cartes d'acteurs le remplacent.

## 7. Couche `lib/` (testée)

La logique de présentation reste hors des composants, comme le reste du projet.

| Module | Rôle | Tests |
|---|---|---|
| `lib/sidebyside.ts` | Projette un `DiffFile` annoté en lignes gauche/droite alignées. `parseDiff` n'est **pas** modifié : la numérotation globale des lignes est l'invariant qui fait atterrir une annotation sur la bonne ligne. | `test/sidebyside.test.ts` |
| `lib/changes.ts` | Modèle de la sidebar : badge, compteurs, nombre d'annotations. Préfère `git diff --numstat` au diff parsé, qui a pu être tronqué par `capDiff`. | `test/changes.test.ts` |
| `lib/ide.ts` | Construit `<scheme>://file/<chemin absolu>[:ligne]`. Sans dépendance Node, donc utilisable côté client ; refuse tout chemin qui sortirait de la racine du dépôt. | `test/ide.test.ts` |

`normalisePath` a été déplacé de `lib/render.ts` vers `lib/diff.ts` et exporté, pour que la
normalisation des chemins reste unique.

## 8. Points ouverts

- **`antigravity://` n'a pas pu être vérifié** dans une documentation officielle. Le schéma est
  implémenté conformément à la spec et reste le défaut, mais le sélecteur de la toolbar propose
  aussi VS Code, VS Code Insiders, Cursor et Windsurf (format documenté par VS Code :
  `vscode://file/{chemin}[:ligne[:colonne]]`). Si le handler n'est pas enregistré par l'OS, le clic
  est simplement inerte.
- **`docs/README.md` est absent** alors que le CLAUDE.md en fait le contrat de rangement de `docs/`.
  Ce document vit à la racine de `docs/`, ce que le contrat n'autorise pas. À traiter : écrire
  `docs/README.md`, puis déplacer ce fichier (probablement en ADR sous `docs/decisions/`).
- **`app/components/GlossText.vue` ne passe pas `vue-tsc`** (erreurs préexistantes sur le typage du
  `flatMap` de segments). Hors périmètre de cette refonte, mais à corriger.
- **Aucune infrastructure de test de composants** (pas de `@vue/test-utils`, environnement vitest en
  `node`). Seule la couche `lib/` est couverte. À arbitrer si la surface UI continue de grandir.
