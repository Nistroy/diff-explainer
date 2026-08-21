/**
 * File-backed store for sessions, turns and chat history.
 *
 * Everything lives under a single home directory (default `~/.diff-explainer`)
 * so the tool stays project-agnostic: the same store serves every repository
 * Claude Code runs in. Writes are atomic (temp file + rename) because the hook
 * process and the Nuxt server read the same files concurrently.
 */

import {
  existsSync,
  linkSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { ChatMessage, PendingTurn, Session, Turn } from './types.ts'

/** Session ids come from Claude Code, but also from URLs, so they are validated. */
const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/

export function dataRoot(): string {
  return process.env.DIFF_EXPLAINER_HOME || join(homedir(), '.diff-explainer')
}

function assertId(id: string): string {
  if (typeof id !== 'string' || !SAFE_ID.test(id)) {
    throw new Error(`Invalid session id: ${JSON.stringify(id)}`)
  }
  return id
}

export function sessionDir(id: string): string {
  return join(dataRoot(), 'sessions', assertId(id))
}

function ensureDir(path: string): string {
  mkdirSync(path, { recursive: true })
  return path
}

function readJson<T>(path: string, fallback: T | null = null): T | null {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T
  } catch {
    return fallback
  }
}

function writeJson(path: string, value: unknown): void {
  const tmp = `${path}.${process.pid}.tmp`
  writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
  renameSync(tmp, path)
}

/* -------------------------------------------------------------------------- */
/* Sessions                                                                    */
/* -------------------------------------------------------------------------- */

export function readSession(id: string): Session | null {
  return readJson<Session>(join(sessionDir(id), 'session.json'))
}

/** Creates or shallow-merges a session record. */
export function upsertSession(id: string, patch: Partial<Session> = {}): Session {
  const dir = ensureDir(sessionDir(id))
  const now = new Date().toISOString()
  const current =
    readJson<Session>(join(dir, 'session.json')) ??
    ({ id, createdAt: now, updatedAt: now, turnCount: 0 } as Session)

  const next: Session = { ...current, ...patch, id, updatedAt: patch.updatedAt || now }
  writeJson(join(dir, 'session.json'), next)
  return next
}

export function listSessions(): Session[] {
  const root = join(dataRoot(), 'sessions')
  if (!existsSync(root)) return []
  return readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory() && SAFE_ID.test(e.name))
    .map((e) => readJson<Session>(join(root, e.name, 'session.json')))
    .filter((s): s is Session => Boolean(s))
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
}

export function deleteSession(id: string): void {
  rmSync(sessionDir(id), { recursive: true, force: true })
}

/* -------------------------------------------------------------------------- */
/* Turns                                                                       */
/* -------------------------------------------------------------------------- */

function turnsDir(id: string): string {
  return ensureDir(join(sessionDir(id), 'turns'))
}

const turnFile = (dir: string, index: number) => join(dir, `${String(index).padStart(4, '0')}.json`)

const isTurnFile = (name: string) => name.endsWith('.json') && !name.includes('.tmp')

export function readTurns(id: string): Turn[] {
  const dir = join(sessionDir(id), 'turns')
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter(isTurnFile)
    .sort()
    .map((f) => readJson<Turn>(join(dir, f)))
    .filter((t): t is Turn => Boolean(t))
}

export function readTurn(id: string, index: number): Turn | null {
  return readJson<Turn>(turnFile(join(sessionDir(id), 'turns'), index))
}

/** Highest index already claimed, so a deleted turn never frees a live number. */
function highestIndex(dir: string): number {
  let highest = 0
  for (const name of readdirSync(dir)) {
    if (!isTurnFile(name)) continue
    const n = Number.parseInt(name, 10)
    if (Number.isFinite(n) && n > highest) highest = n
  }
  return highest
}

/**
 * Appends a turn, claiming its index atomically.
 *
 * Two Stop hooks can fire close enough together that both workers are alive at
 * once. Deriving the index from a file count would then hand both the same
 * number and let one silently overwrite the other's turn. `link()` is the
 * primitive that settles it: it either creates the name or fails with EEXIST,
 * with no window in between, and it publishes the file fully written — a reader
 * never observes a half-written turn.
 */
export function appendTurn(id: string, turn: Partial<Turn>): Turn {
  const dir = turnsDir(id)
  const tmp = join(dir, `.${process.pid}-${Date.now()}.tmp`)

  try {
    for (let index = highestIndex(dir) + 1; ; index++) {
      const record = { index, createdAt: new Date().toISOString(), ...turn } as Turn
      writeFileSync(tmp, `${JSON.stringify(record, null, 2)}\n`, 'utf8')

      try {
        linkSync(tmp, turnFile(dir, index))
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err
        continue // lost the race for this index; take the next one
      }

      upsertSession(id, { turnCount: readdirSync(dir).filter(isTurnFile).length })
      return record
    }
  } finally {
    rmSync(tmp, { force: true })
  }
}

export function patchTurn(id: string, index: number, patch: Partial<Turn>): Turn | null {
  const dir = turnsDir(id)
  const current = readJson<Turn>(turnFile(dir, index))
  if (!current) return null
  const next: Turn = { ...current, ...patch, index }
  writeJson(turnFile(dir, index), next)
  upsertSession(id, {})
  return next
}

/* -------------------------------------------------------------------------- */
/* Pending turn handoff (UserPromptSubmit -> Stop)                             */
/* -------------------------------------------------------------------------- */

const pendingPath = (id: string) => join(sessionDir(id), 'pending.json')

export function writePending(id: string, data: Omit<PendingTurn, 'at'>): void {
  ensureDir(sessionDir(id))
  writeJson(pendingPath(id), { ...data, at: new Date().toISOString() })
}

/** Reads and consumes the pending record; a turn is only ever explained once. */
export function takePending(id: string): PendingTurn | null {
  const path = pendingPath(id)
  const value = readJson<PendingTurn>(path)
  if (value) rmSync(path, { force: true })
  return value
}

/* -------------------------------------------------------------------------- */
/* Chat                                                                        */
/* -------------------------------------------------------------------------- */

const chatPath = (id: string) => join(sessionDir(id), 'chat.json')

export function readChat(id: string): ChatMessage[] {
  return readJson<ChatMessage[]>(chatPath(id), []) ?? []
}

/** `at` is normally stamped here; callers replaying fixed history may supply it. */
export function appendChat(
  id: string,
  message: Omit<ChatMessage, 'at'> & { at?: string },
): ChatMessage[] {
  ensureDir(sessionDir(id))
  const messages = readChat(id)
  messages.push({ at: new Date().toISOString(), ...message })
  writeJson(chatPath(id), messages)
  return messages
}
