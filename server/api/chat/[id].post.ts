import { appendChat, readSession } from '../../../lib/store.ts'
import { buildChatPrompt } from '../../../lib/prompt.ts'
import { chatSchema } from '../../../lib/schema.ts'
import { runAgy } from '../../../lib/agy.ts'
import type { GlossaryEntry } from '../../../lib/types.ts'

interface ChatBody {
  question?: string
  turnIndex?: number
}

interface ChatAnswer {
  answer: string
  glossary?: GlossaryEntry[]
}

/**
 * Asks a follow-up question inside the session's existing Gemini conversation,
 * so the model already holds the diffs it explained earlier.
 *
 * The agent runs in `--mode plan` with read access to the repository: it can
 * open neighbouring files to answer precisely, but cannot modify anything.
 */
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') as string
  const body = await readBody<ChatBody>(event)
  const question = body?.question?.trim()

  if (!question) throw createError({ statusCode: 400, statusMessage: 'Question is required' })

  let session
  try {
    session = readSession(id)
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid session id' })
  }
  if (!session) throw createError({ statusCode: 404, statusMessage: 'Unknown session' })

  if (!session.agyConversationId) {
    throw createError({
      statusCode: 409,
      statusMessage: "Aucune conversation Gemini pour l'instant : attends qu'un tour soit expliqué.",
    })
  }

  appendChat(id, { role: 'user', text: question, turnIndex: body?.turnIndex })

  try {
    const result = await runAgy<ChatAnswer>({
      prompt: buildChatPrompt({ question, turnIndex: body?.turnIndex, project: session.project }),
      cwd: session.cwd,
      conversationId: session.agyConversationId,
      schema: chatSchema,
      addDir: session.cwd,
      timeoutSeconds: 240,
    })

    const answer = result.structured?.answer || result.text || '(réponse vide)'
    const messages = appendChat(id, {
      role: 'assistant',
      text: answer,
      glossary: result.structured?.glossary || [],
    })

    return { messages }
  } catch (err) {
    const message = String((err as Error)?.message || err)
    const messages = appendChat(id, {
      role: 'assistant',
      text: "La question n'a pas abouti.",
      error: message,
    })
    return { messages }
  }
})
