/**
 * Structured-output contract handed to `agy --json-schema`.
 *
 * The shape is what the UI renders directly: a plain-language headline, a
 * per-file intent, and — the point of the whole tool — annotations anchored to
 * the exact numbered diff lines, so an obscure line is explained next to itself
 * rather than in a separate section the reader has to hunt for.
 */

export const explanationSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['headline', 'summary', 'files', 'glossary'],
  properties: {
    headline: {
      type: 'string',
      description:
        "Une seule phrase, en français courant et accentué, qui résume ce que ce tour a fait ou expliqué. Pas de nom de fonction, pas de jargon.",
    },
    summary: {
      type: 'string',
      description:
        "Deux à quatre phrases : ce qui a été fait, recherché, exécuté ou expliqué lors de ce tour, et ce que ça change concrètement.",
    },
    files: {
      type: 'array',
      description:
        'Un élément par fichier modifié, dans l’ordre du diff. Tableau vide si aucun fichier n’a été modifié.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['path', 'intent', 'annotations'],
        properties: {
          path: {
            type: 'string',
            description: "Chemin exact du fichier, tel qu'il apparaît dans le diff.",
          },
          intent: {
            type: 'string',
            description: 'Deux ou trois phrases : pourquoi ce fichier change et à quoi il sert.',
          },
          annotations: {
            type: 'array',
            description:
              'Explications ancrées sur les lignes numérotées du diff. Une annotation par ligne ou bloc non évident.',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['line', 'note'],
              properties: {
                line: {
                  type: 'integer',
                  description:
                    "Numéro exact affiché devant la ligne dans le diff numéroté fourni. Doit désigner une ligne ajoutée, supprimée, ou un en-tête @@.",
                },
                through: {
                  type: 'integer',
                  description:
                    "Optionnel : numéro de la dernière ligne si l'annotation couvre un bloc contigu.",
                },
                note: {
                  type: 'string',
                  description:
                    "Ce que dit cette ligne, en français courant, comme à quelqu'un qui lit ce langage pour la première fois. Une à trois phrases.",
                },
                severity: {
                  type: 'string',
                  enum: ['info', 'key', 'warning'],
                  description:
                    'info = détail, key = ligne importante à comprendre, warning = piège ou risque.',
                },
              },
            },
          },
        },
      },
    },
    glossary: {
      type: 'array',
      description:
        "Uniquement les termes techniques qu'un développeur non spécialiste du domaine concerné peut ignorer (RLS, trigger, outbox, debounce, idempotent...). Jamais de mot du langage courant ni de notion évidente comme table, colonne, fichier ou fonction. Tableau vide si aucun terme de ce type n'a été employé.",
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['term', 'plain'],
        properties: {
          term: { type: 'string', description: 'Le terme exact, tel qu’il est écrit dans les textes.' },
          plain: {
            type: 'string',
            description: "Définition en une ou deux phrases, sans employer d'autre jargon.",
          },
        },
      },
    },
    diagram: {
      type: 'object',
      additionalProperties: false,
      required: ['title', 'mermaid'],
      description:
        'Optionnel. À ne fournir que si un schéma avant/après ou un enchaînement rend le changement nettement plus clair.',
      properties: {
        title: { type: 'string' },
        mermaid: {
          type: 'string',
          description:
            'Code Mermaid valide (flowchart, sequenceDiagram ou erDiagram). Libellés en français entre guillemets doubles s’ils sont accentués ; identifiants de nœuds en ASCII sans accent.',
        },
      },
    },
    watchOut: {
      type: 'array',
      description: 'Optionnel : points de vigilance concrets introduits par ce changement.',
      items: { type: 'string' },
    },
  },
} as const

export const chatSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['answer'],
  properties: {
    answer: {
      type: 'string',
      description:
        'Réponse en français courant et accentué. Markdown simple autorisé. Tout terme technique employé doit être défini dans glossary.',
    },
    glossary: {
      type: 'array',
      description: 'Mêmes règles que pour les explications : uniquement le vrai jargon.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['term', 'plain'],
        properties: {
          term: { type: 'string' },
          plain: { type: 'string' },
        },
      },
    },
  },
} as const
