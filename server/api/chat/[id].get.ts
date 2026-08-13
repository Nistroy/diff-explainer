import { readChat } from '../../../lib/store.ts'

/** Chat history for one discussion. */
export default defineEventHandler((event) => {
  const id = getRouterParam(event, 'id') as string
  try {
    return { messages: readChat(id) }
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid session id' })
  }
})
