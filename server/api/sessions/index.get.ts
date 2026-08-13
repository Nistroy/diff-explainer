import { listSessions } from '../../../lib/store.ts'

/** Drawer payload: every discussion, most recently active first. */
export default defineEventHandler(() => ({ sessions: listSessions() }))
