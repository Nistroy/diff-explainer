import { readSession, readTurns } from '../../../lib/store.ts'
import { buildAnnotatedFiles } from '../../../lib/render.ts'
import type { SessionView, TurnView } from '../../../lib/types.ts'

/**
 * One discussion with all its turns.
 *
 * The diff is parsed and merged with the model's annotations here rather than
 * in the browser: the raw diff never needs to cross the wire, and the anchoring
 * logic stays in one tested place.
 */
export default defineEventHandler((event): SessionView => {
  const id = getRouterParam(event, 'id') as string

  let session
  try {
    session = readSession(id)
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid session id' })
  }

  if (!session) throw createError({ statusCode: 404, statusMessage: 'Unknown session' })

  const turns: TurnView[] = readTurns(id).map((turn) => ({
    index: turn.index,
    status: turn.status,
    createdAt: turn.createdAt,
    explainedAt: turn.explainedAt,
    userPrompt: turn.userPrompt,
    assistantMessage: turn.assistantMessage,
    branch: turn.branch,
    stat: turn.stat || [],
    error: turn.error,
    truncated: turn.truncated,
    omittedLines: turn.omittedLines,
    durationSeconds: turn.durationSeconds,
    explanation: turn.explanation
      ? {
          headline: turn.explanation.headline,
          summary: turn.explanation.summary,
          glossary: turn.explanation.glossary || [],
          diagram: turn.explanation.diagram || null,
          watchOut: turn.explanation.watchOut || [],
        }
      : null,
    files: buildAnnotatedFiles(turn.diff || '', turn.explanation?.files || []),
    actions: turn.actions || [],
    actionFailures: turn.actionFailures || 0,
    tokens: turn.tokens,
    model: turn.model,
  }))

  return { session, turns }
})
