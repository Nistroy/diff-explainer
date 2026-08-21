#!/usr/bin/env node
/**
 * Seeds a fabricated session, so the page can be judged without waiting for a
 * real Claude Code turn.
 *
 *   pnpm demo            write the demo session (replaces a previous one)
 *   pnpm demo --clean    remove it
 *
 * It writes through the normal store, into the normal home directory, and is
 * therefore removable in one command — nothing else in the app knows it is a
 * demo. Real sessions are never touched: only the fixed `demo-session` id is.
 */

import {
  appendChat,
  appendTurn,
  dataRoot,
  deleteSession,
  readSession,
  upsertSession,
} from '../lib/store.ts'
import { buildDemoSession, DEMO_SESSION_ID } from '../lib/demo.ts'

const clean = process.argv.slice(2).some((arg) => arg === '--clean' || arg === 'remove')

if (clean) {
  const existed = Boolean(readSession(DEMO_SESSION_ID))
  deleteSession(DEMO_SESSION_ID)
  console.log(existed ? 'Session de démonstration supprimée.' : 'Aucune session de démonstration.')
  process.exit(0)
}

const { session, turns, chat } = buildDemoSession()

// Rewritten from scratch, so running the command twice does not stack turns.
deleteSession(DEMO_SESSION_ID)
upsertSession(DEMO_SESSION_ID, session)

for (const turn of turns) appendTurn(DEMO_SESSION_ID, turn)
for (const message of chat) appendChat(DEMO_SESSION_ID, message)

// appendTurn/appendChat refresh updatedAt; restore it so the demo keeps its
// own timeline instead of jumping to the top of the session list as "now".
upsertSession(DEMO_SESSION_ID, { updatedAt: session.updatedAt, turnCount: turns.length })

console.log(`Session de démonstration écrite dans ${dataRoot()}/sessions/${DEMO_SESSION_ID}`)
console.log(`\n  pnpm dev  →  http://localhost:4317/s/${DEMO_SESSION_ID}`)
console.log(`\nPour la retirer :  pnpm demo --clean`)
