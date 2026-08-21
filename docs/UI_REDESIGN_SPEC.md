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

## 4. Découpage des Composants Applicatifs

| Composant | Rôle |
|---|---|
| `app/components/UserPromptCard.vue` | Affiche la bulle de prompt utilisateur avec métadonnées. |
| `app/components/ClaudeActivityCard.vue` | Affiche la timeline des actions de Claude, les sous-agents et les logs/sorties d'outils. |
| `app/components/GeminiExplainerCard.vue` | Affiche la synthèse globale, les warnings et le schéma Mermaid interactif. |
| `app/components/FileChangesSidebar.vue` | Sidebar listant les fichiers modifiés avec statut Git (`[M]`, `[A]`, `[D]`) et compteurs. |
| `app/components/SideBySideDiff.vue` | Diff côte à côte avec synchronisation des lignes et widgets d'annotations Gemini. |
| `app/components/AnnotatedLineWidget.vue` | Boîte de note Gemini intercalée sous une ligne annotée dans le diff. |
| `app/pages/s/[id].vue` | Page principale réorganisée avec navigation par onglets et layout IDE. |

---

## 5. Prochaines Étapes de Développement

1. **Parser & Modèle de données Diff** : Adapter le parsing du diff unifié vers une structure duale `linesLeft` / `linesRight` avec alignement des numéros de lignes (`oldNo`, `newNo`).
2. **Composant SideBySideDiff** : Implémenter le rendu à deux colonnes avec synchronisation de scroll et insertion des annotations.
3. **Sidebar Changes** : Connecter la sélection de fichier actif au store local.
4. **Refonte des Cartes d'Activité** : Styliser distinctement les cartes Utilisateur, Claude et Gemini.
5. **Intégration d'ouverture IDE** : Mettre en place l'action d'ouverture de fichier vers Antigravity.
