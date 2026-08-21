# Diff Explainer

Explique, en français et ligne par ligne, ce que Claude Code vient de changer.

Deux hooks capturent chaque tour de Claude Code, son transcript fournit **le déroulé réel des
outils lancés**, Gemini (via la CLI Antigravity `agy`) en rédige l'explication, et une application
Nuxt affiche le diff **annoté au niveau de la ligne** : la requête SQL obscure est expliquée juste à
côté d'elle, pas dans une section à déplier plus bas.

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

## Voir le rendu sans attendre un vrai tour

```bash
pnpm demo          # écrit une session fictive dans le store
pnpm dev           # http://localhost:4317/s/demo-session
pnpm demo --clean  # la retire
```

Elle couvre les quatre états qu'une carte peut prendre — expliquée, `observed` (aucun fichier
modifié), explication en échec, explication en cours — plus le chat latéral. Les annotations y sont
ancrées en cherchant leur ligne dans le diff, jamais par un numéro écrit à la main : un test échoue
si une ancre se décroche.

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
UserPromptSubmit ─→ demande + empreinte de l'arbre + chemin du transcript
                                                    │
        (Claude travaille)                          │
                                                    ▼
Stop ─→ empreinte finale ─────────→ worker détaché
                                          │
                        ┌─────────────────┴─────────────────┐
                  git diff des                     transcript JSONL de
                  deux empreintes                  Claude Code (déroulé)
                        └─────────────────┬─────────────────┘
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

## Le déroulé, pas seulement le résultat

Un diff dit où on est arrivé, jamais comment. Or l'outil le plus utilisé par Claude Code est `Bash`
— et une commande shell ne laisse **aucune trace dans un diff**. Un appel d'outil qui échoue avant
de réussir non plus, alors que c'est souvent l'étape la plus instructive d'un tour.

Claude Code enregistre déjà tout cela dans son propre transcript JSONL : chaque appel d'outil,
chaque résultat (avec son échec éventuel), et la consommation réelle en tokens. Le worker le relit
au lieu d'installer un hook `PostToolUse`, qui lancerait un processus par appel d'outil — des
dizaines par tour — pour reconstruire, moins complètement, ce qui est déjà sur le disque.

Deux conséquences visibles :

- chaque carte porte une **timeline dépliable** des actions du tour, les échecs ouverts d'office ;
- un tour qui n'a modifié **aucun fichier** (lancer les tests, une migration, une investigation)
  produit désormais une carte au statut `observed` : le déroulé est conservé, mais aucun appel à
  Gemini n'est dépensé puisqu'il n'y a pas de code à expliquer.

Le transcript étant écrit de façon asynchrone, un résultat peut ne pas encore être sur disque au
moment du `Stop` : la lecture réessaie tant que la dernière étape n'a pas atterri.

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
pnpm test        # suite complète
pnpm typecheck   # lib/, bin/, test/ en strict
```

Les tests couvrent ce qui peut induire en erreur sans se voir : le parsing du diff et la stabilité
de la numérotation, l'ancrage des annotations, le repérage des termes du glossaire, le rendu
Markdown du chat, l'isolation du store et l'innocuité des empreintes git.

S'y ajoutent la lecture du transcript (découpe d'un tour, appariement appel/résultat, détection des
échecs, tolérance à une ligne corrompue et au retard d'écriture), l'attribution atomique des numéros
de tour quand deux workers tournent en même temps, et un test de bout en bout qui exécute réellement
le hook et le worker sur un dépôt git temporaire, `agy` étant le seul élément simulé.

## Prérequis

Node ≥ 24 (les hooks sont du TypeScript exécuté nativement), git, et la CLI `agy` authentifiée.
