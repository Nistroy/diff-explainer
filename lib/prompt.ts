/**
 * Prompt construction for the explanation pass and for the side chat.
 *
 * Both share one conversation per Claude Code session: the explanation turns
 * seed the context, so the chat can answer follow-up questions about a diff the
 * model has already read.
 */

import { capDiff, numberDiff } from './diff.ts'
import { formatTimeline } from './timeline.ts'
import type { ToolAction } from './types.ts'

const HOUSE_STYLE = `Tu expliques du code ou des actions à un développeur qui pilote un assistant IA. Il comprend ce que la fonctionnalité doit faire, mais pas toujours ce que la syntaxe ou les outils racontent.

Règles de rédaction, sans exception :
- Écris en français, avec les accents.
- S'il y a des fichiers modifiés : le lecteur veut comprendre CE QUE DIT CHAQUE LIGNE non évidente, pas seulement l'intention générale. Une requête SQL, une expression régulière, une commande shell, une clé de configuration, un type générique : annote-les. Chaque annotation cite un numéro de ligne EXACT du diff numéroté ci-dessous (celui affiché avant le caractère "|").
- S'il n'y a aucun fichier modifié : "files" doit être un tableau vide []. Résume dans "headline" et "summary" ce qui a été demandé, les actions/commandes exécutées ou ce que l'assistant a expliqué/répondu.
- N'annote pas le bruit : imports triviaux, reformatage, renommage évident, lignes vides, accolades.
- Tu peux employer un terme technique quand c'est le mot juste, à condition de le définir dans "glossary". Ne laisse jamais un terme de jargon non défini.
- Ne mets dans "glossary" que du vrai jargon technique. Pas de définition pour « table », « fichier », « fonction » ou « variable » : le lecteur sait déjà.
- Pas de phrase creuse du type « améliore la maintenabilité ». Dis ce qui se passe réellement.
- Fournis "diagram" uniquement si un schéma avant/après ou un enchaînement rend vraiment les choses plus claires. Sinon, omets complètement le champ.
- Tu reçois aussi le déroulé des outils que l'assistant a lancés. Sers-t'en : une commande shell, un test qui échoue puis repasse, un fichier consulté expliquent le déroulé. Les actions sans trace dans le diff (commandes, migrations, tests) doivent apparaître dans "summary".
- Un échec d'outil suivi d'une correction est l'information la plus instructive d'un tour : raconte-la, ne la passe jamais sous silence.`

export interface ExplanationPromptInput {
  userPrompt?: string
  assistantMessage?: string
  diff: string
  project?: string
  branch?: string
  isFirstTurn?: boolean
  maxDiffLines?: number
  /** Tool calls of the turn, as recovered from the Claude Code transcript. */
  actions?: ToolAction[]
}

export interface BuiltPrompt {
  text: string
  truncated: boolean
  omittedLines: number
}

/** Builds the explanation prompt for one turn. */
export function buildExplanationPrompt({
  userPrompt,
  assistantMessage,
  diff,
  project,
  branch,
  isFirstTurn = true,
  maxDiffLines,
  actions = [],
}: ExplanationPromptInput): BuiltPrompt {
  const hasDiff = Boolean(diff && diff.trim())
  const capped = hasDiff
    ? capDiff(diff, maxDiffLines ? { maxLines: maxDiffLines } : undefined)
    : { text: '', truncated: false, omittedLines: 0 }
  const numbered = hasDiff ? numberDiff(capped.text) : ''

  const parts: string[] = []

  parts.push(
    isFirstTurn
      ? HOUSE_STYLE
      : 'Même consigne que précédemment, nouveau tour de la même session. Rappel : français accentué, annotations ancrées sur les numéros de ligne exacts s\'il y a un diff (sinon "files" est vide []), seul le vrai jargon va dans "glossary".',
  )

  parts.push(`## Contexte
Projet : ${project || 'inconnu'}${branch ? ` (branche ${branch})` : ''}

## Ce que j'ai demandé à l'assistant
${userPrompt?.trim() || '(demande non capturée)'}`)

  const timeline = formatTimeline(actions)
  if (timeline) {
    parts.push(`## Ce que l'assistant a fait, étape par étape
${timeline}`)
  }

  if (assistantMessage?.trim()) {
    parts.push(`## Ce que l'assistant a répondu en fin de tour
${truncate(assistantMessage.trim(), 4000)}`)
  }

  if (hasDiff) {
    parts.push(`## Diff produit par ce tour, chaque ligne préfixée de son numéro
\`\`\`
${numbered}
\`\`\``)

    if (capped.truncated) {
      parts.push(
        `Note : le diff a été tronqué, ${capped.omittedLines} lignes ne sont pas affichées. Explique ce qui est visible et signale la troncature dans "summary".`,
      )
    }

    parts.push(
      'Réponds uniquement avec le JSON conforme au schéma imposé. Traite les fichiers dans l’ordre du diff.',
    )
  } else {
    parts.push(`## Diff produit par ce tour
Aucun fichier n'a été modifié lors de ce tour (diff vide).`)

    parts.push(
      'Réponds uniquement avec le JSON conforme au schéma imposé. Comme aucun fichier n’a été modifié, le champ "files" doit être un tableau vide []. Résume l’échange et les actions dans "headline" et "summary".',
    )
  }

  return { text: parts.join('\n\n'), truncated: capped.truncated, omittedLines: capped.omittedLines }
}

export interface ChatPromptInput {
  question: string
  turnIndex?: number
  project?: string
}

/** Builds a follow-up question for the side chat, reusing the same conversation. */
export function buildChatPrompt({ question, turnIndex, project }: ChatPromptInput): string {
  return `Question de suivi sur les changements que tu viens d'expliquer${
    turnIndex ? ` (tour ${turnIndex})` : ''
  }${project ? `, projet ${project}` : ''}.

Tu as accès au dépôt en lecture : ouvre les fichiers concernés si cela permet de répondre précisément, mais ne modifie rien, ne crée rien, n'exécute aucune commande qui écrit.

Même style que pour les explications : français accentué, concret, chaque terme de jargon employé défini dans "glossary". Si la question porte sur une ligne précise, cite-la puis explique-la.

Question : ${question}`
}

function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max)}\n[...tronqué...]`
}
