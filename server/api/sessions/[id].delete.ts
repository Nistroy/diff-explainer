import { deleteSession } from '../../../lib/store.ts'

/** Deletes a session directory and all its associated turns and chat history. */
export default defineEventHandler((event) => {
  const id = getRouterParam(event, 'id') as string

  try {
    deleteSession(id)
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid session id' })
  }

  return { success: true }
})
