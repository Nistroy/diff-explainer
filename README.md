# Diff Explainer

Explique, en français et ligne par ligne, ce que Claude Code vient de changer.

Deux hooks capturent chaque tour de Claude Code, Gemini (via la CLI Antigravity `agy`) en rédige
l'explication, et une application Nuxt affiche le diff **annoté au niveau de la ligne** : la requête
SQL obscure est expliquée juste à côté d'elle, pas dans une section à déplier plus bas.

## Ce que ça résout

Comprendre *la fonctionnalité* ne suffit pas quand on ne comprend pas *ce que dit la ligne*. Le
rendu place donc, sous chaque ligne non évidente, une phrase en français courant ; et chaque terme
de jargon inévitable (`RLS`, `NFD`, `debounce`…) devient une puce cliquable qui affiche sa
définition sur place, sans quitter la ligne des yeux.

## Installation

```bash
pnpm install
pnpm install-hooks   # enregistre les hooks dans ~/.claude/settings.json (une sauvegarde est créée)
pnpm dev             # http://localhost:4317
```

Redémarre Claude Code après l'installation des hooks. Seuls les tours qui modifient des fichiers
dans un dépôt git produisent une carte.

Pour retirer les hooks :

```bash
pnpm uninstall-hooks
```

## Choisir les projets suivis

Par défaut, tous les dépôts git sont suivis. Pour restreindre :

```bash
pnpm projects                    # portée actuelle
pnpm projects add .              # ne suivre que ce dépôt (bascule en liste blanche)
pnpm projects add ~/code/autre   # en ajouter un second
pnpm projects remove .           # le retirer
pnpm projects all                # revenir à tous les dépôts
```

Les hooks restent installés une seule fois, globalement ; c'est cette liste qui décide où ils
agissent. Sur un dépôt hors périmètre, le hook sort avant même de prendre l'empreinte de l'arbre :
rien n'est écrit, rien n'est envoyé à Gemini.

La liste vit dans `~/.diff-explainer/config.json`. En son absence, tout est suivi — une
installation existante n'est jamais silencieusement désactivée.

> Variante : `node bin/install-hooks.ts --project` inscrit les hooks dans le
> `.claude/settings.local.json` du dépôt courant (fichier personnel, non commité). Utile si la
> portée doit vivre dans le dépôt plutôt que dans une liste centrale.

## Fonctionnement

```
UserPromptSubmit ─→ enregistre la demande + empreinte de l'arbre de travail
                                                    │
        (Claude travaille)                          │
                                                    ▼
Stop ─→ empreinte finale ─→ git diff des deux ─→ worker détaché
                                                    │
                                          agy (Gemini, sortie structurée)
                                                    │
                                          ~/.diff-explainer/sessions/<id>/
                                                    │
                                          Nuxt (SSE) ─→ la page se complète
```

- Le hook `Stop` rend la main en ~40 ms : l'appel à Gemini se fait dans un processus détaché, un
  tour de Claude n'attend jamais.
- L'empreinte de l'arbre de travail est prise via un `GIT_INDEX_FILE` temporaire : elle inclut les
  fichiers non suivis, respecte `.gitignore`, et ne touche **jamais** ton index, ta stash ou tes
  fichiers.
- Une conversation Gemini par session Claude Code : les tours suivants et le chat latéral la
  reprennent, donc le modèle a déjà lu les diffs précédents.
- Le chat tourne en `--mode plan` avec accès **lecture seule** au dépôt : il peut ouvrir les
  fichiers voisins pour répondre, jamais en modifier un.

## Ancrage des annotations

Le diff est envoyé au modèle avec un numéro devant chaque ligne :

```
17| +alter table events enable row level security;
```

Le modèle renvoie ses annotations par numéro (`{"line": 17, "note": "..."}`), et le rendu réutilise
la même numérotation. C'est ce qui garantit qu'une explication tombe sur la bonne ligne — le point
le plus facile à casser, donc celui qui est couvert par les tests.

## Où sont les données

`~/.diff-explainer/` — un dossier par session, du JSON simple, plus `logs/explainer.log` (seul
endroit où une panne de hook apparaît, puisque les hooks ne peuvent rien afficher).

Variables d'environnement utiles :

| Variable               | Rôle                                           |
| ---------------------- | ---------------------------------------------- |
| `DIFF_EXPLAINER_HOME`  | déplace le stockage (défaut `~/.diff-explainer`) |
| `DIFF_EXPLAINER_AGY`   | chemin du binaire `agy`                        |

## Tests

```bash
pnpm test
```

Les tests couvrent ce qui peut induire en erreur sans se voir : le parsing du diff et la stabilité
de la numérotation, l'ancrage des annotations, le repérage des termes du glossaire, le rendu
Markdown du chat, l'isolation du store et l'innocuité des empreintes git.

## Prérequis

Node ≥ 24 (les hooks sont du TypeScript exécuté nativement), git, et la CLI `agy` authentifiée.
