import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync, existsSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as store from '../lib/store.ts'

let home: string

// The store resolves its home directory on every call, so pointing the env var
// at a fresh temp dir is enough to isolate each test.
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'de-store-'))
  process.env.DIFF_EXPLAINER_HOME = home
})

afterEach(() => {
  rmSync(home, { recursive: true, force: true })
  delete process.env.DIFF_EXPLAINER_HOME
})

describe('session lifecycle', () => {
  it('creates a session on first write and reads it back', () => {
    store.upsertSession('s1', { cwd: '/repo/app', project: 'app' })
    expect(store.readSession('s1')).toMatchObject({ id: 's1', project: 'app' })
  })

  it('merges partial updates instead of replacing the record', () => {
    store.upsertSession('s1', { project: 'app', title: 'first' })
    store.upsertSession('s1', { agyConversationId: 'conv-1' })
    const s = store.readSession('s1')!
    expect(s.title).toBe('first')
    expect(s.agyConversationId).toBe('conv-1')
  })

  it('returns null for an unknown session', () => {
    expect(store.readSession('nope')).toBeNull()
  })

  it('lists sessions most-recently-updated first', () => {
    store.upsertSession('old', { project: 'a' })
    store.upsertSession('new', { project: 'b' })
    store.upsertSession('old', { updatedAt: '2026-01-01T00:00:00.000Z' })
    store.upsertSession('new', { updatedAt: '2026-08-01T00:00:00.000Z' })
    expect(store.listSessions().map((s) => s.id)).toEqual(['new', 'old'])
  })

  it('deletes a session and its files', () => {
    store.upsertSession('s1', { project: 'app' })
    expect(store.readSession('s1')).not.toBeNull()
    store.deleteSession('s1')
    expect(store.readSession('s1')).toBeNull()
    expect(store.listSessions()).toEqual([])
  })
})

describe('turns', () => {
  it('numbers turns sequentially and returns them in order', () => {
    store.upsertSession('s1', { project: 'app' })
    const a = store.appendTurn('s1', { userPrompt: 'do X', status: 'pending' })
    const b = store.appendTurn('s1', { userPrompt: 'do Y', status: 'pending' })
    expect([a.index, b.index]).toEqual([1, 2])
    expect(store.readTurns('s1').map((t) => t.userPrompt)).toEqual(['do X', 'do Y'])
  })

  it('patches an existing turn in place, preserving its index', () => {
    store.upsertSession('s1', {})
    const t = store.appendTurn('s1', { userPrompt: 'do X', status: 'pending' })
    store.patchTurn('s1', t.index, {
      status: 'done',
      explanation: { headline: 'ok', summary: '', files: [], glossary: [] },
    })
    const [saved] = store.readTurns('s1')
    expect(saved).toMatchObject({ index: 1, userPrompt: 'do X', status: 'done' })
    expect(saved!.explanation!.headline).toBe('ok')
  })

  it('returns an empty list when a session has no turns', () => {
    store.upsertSession('s1', {})
    expect(store.readTurns('s1')).toEqual([])
  })
})

describe('pending turn handoff', () => {
  it('hands the prompt-time record to the stop hook exactly once', () => {
    store.writePending('s1', { userPrompt: 'hello', baselineTree: 'abc', cwd: '/repo' })
    expect(store.takePending('s1')).toMatchObject({ userPrompt: 'hello' })
    expect(store.takePending('s1')).toBeNull()
  })
})

describe('chat', () => {
  it('appends messages in order', () => {
    store.upsertSession('s1', {})
    store.appendChat('s1', { role: 'user', text: 'why?' })
    store.appendChat('s1', { role: 'assistant', text: 'because' })
    expect(store.readChat('s1').map((m) => m.role)).toEqual(['user', 'assistant'])
  })
})

describe('path safety', () => {
  it('rejects ids that would escape the data directory', () => {
    for (const bad of ['../evil', 'a/b', '..', '', 'x y']) {
      expect(() => store.readSession(bad)).toThrow(/invalid session id/i)
    }
    expect(existsSync(join(home, 'evil'))).toBe(false)
  })

  it('accepts normal uuid-shaped ids', () => {
    expect(() => store.readSession('5a3637bd-69e5-46af-99ec-cb482151de8c')).not.toThrow()
  })
})

describe('turn indexing under concurrency', () => {
  it('never reuses an index already taken, even after a turn file is removed', () => {
    store.appendTurn('s1', { status: 'done' })
    const second = store.appendTurn('s1', { status: 'done' })
    store.appendTurn('s1', { status: 'done' })

    // A gap in the sequence must not make the next append collide with turn 3.
    rmSync(join(home, 'sessions', 's1', 'turns', '0002.json'), { force: true })
    const next = store.appendTurn('s1', { status: 'pending' })

    expect(next.index).toBe(4)
    expect(store.readTurn('s1', 3)).not.toBeNull()
    expect(second.index).toBe(2)
  })

  it('gives every concurrent writer its own turn, losing none', async () => {
    const WRITERS = 8
    const script = `
      process.env.DIFF_EXPLAINER_HOME = ${JSON.stringify(home)}
      const store = await import(${JSON.stringify(join(process.cwd(), 'lib/store.ts'))})
      store.appendTurn('race', { status: 'done', userPrompt: process.argv[1] })
    `

    await Promise.all(
      Array.from({ length: WRITERS }, (_, i) =>
        new Promise<void>((resolve, reject) => {
          const child = spawn(process.execPath, ['--input-type=module', '-e', script, `w${i}`], {
            stdio: ['ignore', 'ignore', 'pipe'],
          })
          let err = ''
          child.stderr.on('data', (c) => (err += c))
          child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(err))))
        }),
      ),
    )

    const turns = store.readTurns('race')
    expect(turns).toHaveLength(WRITERS)
    expect(new Set(turns.map((t) => t.index)).size).toBe(WRITERS)
    expect(new Set(turns.map((t) => t.userPrompt)).size).toBe(WRITERS)
  })
})
