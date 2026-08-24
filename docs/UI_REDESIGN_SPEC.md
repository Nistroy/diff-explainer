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
| Place de la synthèse Gemini | **Uniquement dans « Déroulé & Activité ».** L'onglet diff reste centré sur le code : il garde l'intention par fichier et les notes accolées à leur ligne, mais plus le bloc de narration globale. |
| Forme des 3 acteurs | **Bulles de conversation**, pas des cartes empilées : l'utilisateur à droite, les deux machines à gauche. C'est la forme qu'a réellement eue l'échange, et elle se lit dans l'ordre sans flèches. |

## 5. Écarts assumés par rapport au croquis

- **Pas de synchronisation de défilement JS.** Les deux colonnes vivent dans une seule grille CSS
  (`split-grid`) : les cellules gauche et droite d'une même ligne sont posées ensemble, donc
  l'alignement est structurel et les colonnes ne *peuvent pas* se désynchroniser. Les lignes
  longues passent à la ligne au lieu de défiler horizontalement, comme dans la vue unifiée.
- **Les notes Gemini traversent les deux colonnes** au lieu de tenir dans la colonne de droite. Une
  note est de la prose ; dans une demi-colonne elle devient illisible. Le côté concerné
  (ligne supprimée / ajoutée / contexte) est indiqué dans le libellé de la carte.
- **La sévérité est portée par la barre latérale et le libellé, jamais par le fond.** Le fond d'une
  note est toujours `ink-850`, une valeur qu'aucune ligne de diff n'utilise. La première version
  teintait le fond selon la sévérité, ce qui rendait `info` — la sévérité la plus fréquente —
  littéralement invisible (`ink-850` sur `ink-850`).
- **Libellés des colonnes : « Avant ce tour » / « Après ce tour »**, pas « Working Tree ». Ce qui
  est rendu est le diff enregistré au moment du tour ; l'arbre de travail a pu bouger depuis.
- **Badge `[R]` ajouté** pour les renommages, que `parseDiff` produit déjà. `[M]` est bleu (accent),
  `[A]` vert, `[D]` rouge — la spec hésitait entre bleu et orange.
- **Le glossaire cliquable est conservé** partout (`GlossText`) : la spec ne le mentionnait pas,
  mais c'est une fonctionnalité existante.
- **Les états `pending` / `error` / `observed`** sont rendus dans la bulle Gemini de l'onglet
  déroulé : ce sont des affirmations sur l'explication, pas sur le changement. L'onglet diff en
  garde une reformulation d'une ligne (`diffNotice`), sans quoi un tour en cours y afficherait une
  sidebar vide qui laisserait croire à un bug, et un lien vers l'onglet déroulé.

## 6. Découpage des Composants Applicatifs

| Composant | Rôle |
|---|---|
| `app/components/ActorBubble.vue` | Enveloppe partagée des trois acteurs : avatar, nom, métadonnées, bulle teintée. L'utilisateur est aligné à droite. |
| `app/components/UserPromptCard.vue` | Acteur 1 : le prompt verbatim, avec projet, branche et horodatage relatif. |
| `app/components/ClaudeActivityCard.vue` | Acteur 2 : la timeline d'outils (`TurnTimeline`), les compteurs de lignes et le message final de Claude. |
| `app/components/GeminiExplainerCard.vue` | Acteur 3 : titre, synthèse, points de vigilance et diagramme Mermaid dépliable. Vit **seulement** dans l'onglet « Déroulé & Activité ». |
| `app/components/FileChangesSidebar.vue` | Volet « Fichiers modifiés » : badge de statut, compteurs `+/−`, nombre d'explications, filtre texte. Son message de liste vide est fourni par la page, qui seule connaît l'état du tour. |
| `app/components/FileDiffPanel.vue` | Toolbar du fichier actif (ouverture IDE, bascule côte à côte / ligne par ligne), intention du fichier, notes orphelines. |
| `app/components/SideBySideDiff.vue` | Diff côte à côte en grille CSS unique. |
| `app/components/AnnotatedDiff.vue` | Rendu unifié — l'échappatoire pour écran étroit. Réduit au strict rendu des hunks. |
| `app/components/AnnotatedLineWidget.vue` | Carte de note Gemini, intercalée sous la ligne annotée, dans les deux modes. |
| `app/components/TurnSelector.vue` | Barre horizontale des changements de la discussion, avec pastille d'état et compteurs. |
| `app/components/ShortcutHelp.vue` | Panneau modal des raccourcis, rendu depuis la même liste que le dispatcher. |
| `app/pages/s/[id].vue` | Assemblage : header, sélecteur, onglets, sidebar, diff, chat repliable, raccourcis clavier. |

`app/components/TurnCard.vue` a été supprimé : les trois cartes d'acteurs le remplacent.

## 7. Principes d'interface appliqués

- **Lisibilité des notes.** Carte posée *au-dessus* du code et non teinte de ligne : fond opaque,
  barre de sévérité pleine largeur 3 px, encoche pointant vers la ligne expliquée, texte en
  proportionnelle (`font-sans`) au milieu d'une grille monospace. La ligne annotée porte une barre
  pleine en `box-shadow` interne et son numéro passe à la couleur de sévérité.
- **Navigabilité.** La toolbar du fichier compte les notes et permet de les parcourir (`‹ ›`,
  `lib/changes.ts → noteAnchors`), avec `scrollIntoView` centré et un flash bref à l'arrivée —
  neutralisé sous `prefers-reduced-motion`.
- **Retour visuel du focus.** Un `:focus-visible` global : la page était intégralement inutilisable
  au clavier, aucun élément focusable ne se signalait.
- **Sémantique.** Onglets en `tablist` / `tab` / `tabpanel` avec `aria-selected`, `tabindex` roving
  et navigation ←/→ ; liste de fichiers en `<ul>/<li>` avec `aria-current` sur l'élément actif.
- **Contraste.** Les textes porteurs d'information sont remontés de `ink-500`/`ink-600` à
  `ink-400`. `ink-700` n'est plus employé que pour les numéros de ligne, qui sont décoratifs.
- **Absence ≠ vide.** Une cellule sans contrepartie dans le diff côte à côte est hachurée
  (`diff-void`) : une ligne vide et une ligne inexistante disaient la même chose.
- **Ancrage.** L'en-tête de hunk est répété par colonne (`@@ -10,4 @@` à gauche, `@@ +10,5 @@` à
  droite), pour ne pas perdre le repère avant/après en cours de défilement.
- **Position de défilement.** Elle est remise à zéro au changement de fichier ou de tour : le
  volet étant partagé, on ouvrait le fichier suivant à mi-hauteur.
- **Pilotage au clavier.** Toute la page se conduit sans souris. Les touches sont disposées
  spatialement — `j`/`k` parcourent la liste verticale de fichiers, `h`/`l` la barre horizontale de
  changements — et n'utilisent **aucun modificateur** : ni chiffres ni crochets, qui exigent Shift
  ou AltGr en AZERTY. Un test le vérifie. Le panneau `?` est rendu depuis la même liste que le
  dispatcher, donc il ne peut pas documenter un raccourci inexistant.

## 8. Couche `lib/` (testée)

La logique de présentation reste hors des composants, comme le reste du projet.

| Module | Rôle | Tests |
|---|---|---|
| `lib/sidebyside.ts` | Projette un `DiffFile` annoté en lignes gauche/droite alignées. `parseDiff` n'est **pas** modifié : la numérotation globale des lignes est l'invariant qui fait atterrir une annotation sur la bonne ligne. | `test/sidebyside.test.ts` |
| `lib/changes.ts` | Modèle de la sidebar : badge, compteurs, nombre d'annotations. Préfère `git diff --numstat` au diff parsé, qui a pu être tronqué par `capDiff`. | `test/changes.test.ts` |
| `lib/ide.ts` | Construit `<scheme>://file/<chemin absolu>[:ligne]`. Sans dépendance Node, donc utilisable côté client ; refuse tout chemin qui sortirait de la racine du dépôt. | `test/ide.test.ts` |
| `lib/changes.ts → noteAnchors` | Numéros de ligne portant une note, dans l'ordre de lecture. Alimente le parcours des explications. | `test/changes.test.ts` |
| `lib/shortcuts.ts` | Table des raccourcis et règle unique décidant si une frappe revient à la page ou au champ en cours de saisie. `Échap` est le seul raccourci qui survit à un champ texte. | `test/shortcuts.test.ts` |

`normalisePath` a été déplacé de `lib/render.ts` vers `lib/diff.ts` et exporté, pour que la
normalisation des chemins reste unique.

## 9. Points ouverts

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
