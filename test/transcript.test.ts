import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readTurnActivity, readSettledTurnActivity, describeAction } from '../lib/transcript.ts'

let dir: string

const T0 = '2026-08-21T10:00:00.000Z'
const T1 = '2026-08-21T11:00:00.000Z'

/** Writes a JSONL transcript and returns its path. */
function transcript(name: string, entries: unknown[]): string {
  const path = join(dir, `${name}.jsonl`)
  writeFileSync(path, entries.map((e) => (typeof e === 'string' ? e : JSON.stringify(e))).join('\n'))
  return path
}

const assistant = (at: string, content: unknown[], extra: Record<string, unknown> = {}) => ({
  type: 'assistant',
  timestamp: at,
  sessionId: 's1',
  message: { model: 'claude-opus-5', role: 'assistant', content, ...extra },
})

const userResult = (at: string, content: unknown[]) => ({
  type: 'user',
  timestamp: at,
  sessionId: 's1',
  message: { role: 'user', content },
})

const toolUse = (id: string, name: string, input: unknown) => ({ type: 'tool_use', id, name, input })
const toolResult = (id: string, content: unknown, isError = false) => ({
  type: 'tool_result',
  tool_use_id: id,
  content,
  ...(isError ? { is_error: true } : {}),
})

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'de-transcript-'))
})

afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe('readTurnActivity', () => {
  it('pairs each tool call with its result, in order', async () => {
    const path = transcript('basic', [
      assistant(T1, [toolUse('t1', 'Bash', { command: 'pnpm test' })]),
      userResult(T1, [toolResult('t1', 'PASS 12 tests')]),
      assistant(T1, [toolUse('t2', 'Edit', { file_path: '/repo/lib/a.ts' })]),
      userResult(T1, [toolResult('t2', 'ok')]),
    ])

    const { actions } = await readTurnActivity(path, { since: T0 })

    expect(actions.map((a) => a.tool)).toEqual(['Bash', 'Edit'])
    expect(actions[0]!.result).toBe('PASS 12 tests')
    expect(actions[0]!.isError).toBe(false)
    expect(actions[1]!.input).toEqual({ file_path: '/repo/lib/a.ts' })
  })

  it('flags a failed tool call — the thing a git diff can never show', async () => {
    const path = transcript('failure', [
      assistant(T1, [toolUse('t1', 'Bash', { command: 'pnpm typecheck' })]),
      userResult(T1, [toolResult('t1', 'error TS2345: type mismatch', true)]),
    ])

    const { actions, failureCount } = await readTurnActivity(path, { since: T0 })

    expect(actions[0]!.isError).toBe(true)
    expect(failureCount).toBe(1)
  })

  it('ignores everything that belongs to an earlier turn', async () => {
    const path = transcript('boundary', [
      assistant(T0, [toolUse('old', 'Bash', { command: 'git log' })]),
      userResult(T0, [toolResult('old', 'commits')]),
      assistant(T1, [toolUse('new', 'Bash', { command: 'git status' })]),
      userResult(T1, [toolResult('new', 'clean')]),
    ])

    const { actions } = await readTurnActivity(path, { since: '2026-08-21T10:30:00.000Z' })

    expect(actions).toHaveLength(1)
    expect(actions[0]!.id).toBe('new')
  })

  it('measures how long each call took', async () => {
    const path = transcript('duration', [
      assistant('2026-08-21T11:00:00.000Z', [toolUse('t1', 'Bash', { command: 'sleep' })]),
      userResult('2026-08-21T11:00:04.500Z', [toolResult('t1', 'done')]),
    ])

    const { actions } = await readTurnActivity(path, { since: T0 })

    expect(actions[0]!.durationMs).toBe(4500)
  })

  it('caps an oversized result instead of carrying megabytes into the prompt', async () => {
    const path = transcript('huge', [
      assistant(T1, [toolUse('t1', 'Bash', { command: 'cat big.log' })]),
      userResult(T1, [toolResult('t1', 'x'.repeat(50_000))]),
    ])

    const { actions } = await readTurnActivity(path, { since: T0, maxResultChars: 200 })

    expect(actions[0]!.result.length).toBeLessThanOrEqual(260)
    expect(actions[0]!.result).toContain('tronqué')
    expect(actions[0]!.resultTruncated).toBe(true)
  })

  it('accepts a result given as content blocks rather than a bare string', async () => {
    const path = transcript('blocks', [
      assistant(T1, [toolUse('t1', 'Read', { file_path: '/repo/a.ts' })]),
      userResult(T1, [toolResult('t1', [{ type: 'text', text: 'file body' }])]),
    ])

    const { actions } = await readTurnActivity(path, { since: T0 })

    expect(actions[0]!.result).toBe('file body')
  })

  it('survives a corrupted line without losing the rest of the turn', async () => {
    const path = transcript('corrupt', [
      '{ this is not json',
      assistant(T1, [toolUse('t1', 'Bash', { command: 'ls' })]),
      userResult(T1, [toolResult('t1', 'a.ts')]),
    ])

    const { actions, skipped } = await readTurnActivity(path, { since: T0 })

    expect(actions).toHaveLength(1)
    expect(skipped).toBe(1)
  })

  it('keeps a call whose result never arrived — the transcript lags behind', async () => {
    const path = transcript('pending', [
      assistant(T1, [toolUse('t1', 'Bash', { command: 'pnpm build' })]),
    ])

    const { actions } = await readTurnActivity(path, { since: T0 })

    expect(actions).toHaveLength(1)
    expect(actions[0]!.result).toBe('')
    expect(actions[0]!.durationMs).toBeNull()
  })

  it('marks work delegated to a subagent', async () => {
    const path = transcript('sidechain', [
      { ...assistant(T1, [toolUse('t1', 'Bash', { command: 'rg foo' })]), isSidechain: true, agentType: 'Explore' },
      { ...userResult(T1, [toolResult('t1', 'hit')]), isSidechain: true },
    ])

    const { actions } = await readTurnActivity(path, { since: T0 })

    expect(actions[0]!.sidechain).toBe(true)
    expect(actions[0]!.agentType).toBe('Explore')
  })

  it('collects assistant prose and totals the real token usage', async () => {
    const path = transcript('usage', [
      assistant(T1, [{ type: 'text', text: 'Je regarde le schéma.' }], {
        usage: { input_tokens: 10, output_tokens: 20, cache_read_input_tokens: 500 },
      }),
      assistant(T1, [toolUse('t1', 'Bash', { command: 'ls' })], {
        usage: { input_tokens: 5, output_tokens: 7, cache_creation_input_tokens: 300 },
      }),
    ])

    const { notes, usage, model } = await readTurnActivity(path, { since: T0 })

    expect(notes).toEqual(['Je regarde le schéma.'])
    expect(usage.inputTokens).toBe(15)
    expect(usage.outputTokens).toBe(27)
    expect(usage.cacheReadTokens).toBe(500)
    expect(usage.cacheCreationTokens).toBe(300)
    expect(model).toBe('claude-opus-5')
  })

  it('returns an empty activity for a missing transcript rather than throwing', async () => {
    const activity = await readTurnActivity(join(dir, 'nope.jsonl'), { since: T0 })

    expect(activity.actions).toEqual([])
    expect(activity.failureCount).toBe(0)
  })

  it('ignores another session writing into the same file', async () => {
    const path = transcript('mixed', [
      assistant(T1, [toolUse('mine', 'Bash', { command: 'ls' })]),
      { ...assistant(T1, [toolUse('theirs', 'Bash', { command: 'pwd' })]), sessionId: 's2' },
    ])

    const { actions } = await readTurnActivity(path, { since: T0, sessionId: 's1' })

    expect(actions.map((a) => a.id)).toEqual(['mine'])
  })
})

describe('describeAction', () => {
  it('names a shell call by its command', () => {
    expect(describeAction({ tool: 'Bash', input: { command: 'pnpm test --run' } })).toBe(
      'pnpm test --run',
    )
  })

  it('names a file call by its path', () => {
    expect(describeAction({ tool: 'Edit', input: { file_path: '/repo/lib/a.ts' } })).toBe(
      '/repo/lib/a.ts',
    )
  })

  it('names a delegation by the agent it addressed', () => {
    expect(
      describeAction({ tool: 'Task', input: { subagent_type: 'Explore', description: 'find hooks' } }),
    ).toBe('Explore — find hooks')
  })

  it('falls back to the tool name when nothing identifies the call', () => {
    expect(describeAction({ tool: 'TodoWrite', input: {} })).toBe('TodoWrite')
  })

  it('collapses a multi-line command onto one readable line', () => {
    expect(describeAction({ tool: 'Bash', input: { command: 'a\n  b\n  c' } })).toBe('a b c')
  })
})

describe('readSettledTurnActivity', () => {
  it('waits for a result the transcript had not flushed yet', async () => {
    const path = transcript('lagging', [
      assistant(T1, [toolUse('t1', 'Bash', { command: 'pnpm build' })]),
    ])

    // The result lands while the worker is already retrying.
    setTimeout(() => {
      appendFileSync(path, `\n${JSON.stringify(userResult(T1, [toolResult('t1', 'built')]))}`)
    }, 60)

    const { actions } = await readSettledTurnActivity(path, { since: T0 }, { attempts: 8, delayMs: 40 })

    expect(actions[0]!.settled).toBe(true)
    expect(actions[0]!.result).toBe('built')
  })

  it('gives up rather than hanging when the result never comes', async () => {
    const path = transcript('never', [
      assistant(T1, [toolUse('t1', 'Bash', { command: 'hung' })]),
    ])

    const { actions } = await readSettledTurnActivity(path, { since: T0 }, { attempts: 2, delayMs: 5 })

    expect(actions).toHaveLength(1)
    expect(actions[0]!.settled).toBe(false)
  })
})
