import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync, spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as store from '../lib/store.ts'

/**
 * End-to-end run of the two things that actually execute on a user's machine:
 * the `UserPromptSubmit` hook and the detached worker. Everything in between —
 * tree snapshots, the diff, the transcript read, the store — is exercised for
 * real. Only `agy` is stubbed, since the point is the pipeline, not Gemini.
 */

let home: string
let repo: string
let agyStub: string
let promptDump: string

const root = process.cwd()
const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' })

const EXPLANATION = {
  headline: 'Le compteur repart de zéro chaque jour.',
  summary: 'Remise à zéro quotidienne.',
  files: [{ path: 'app.ts', intent: 'Porte la remise à zéro.', annotations: [] }],
  glossary: [],
}

/** Runs a hook the way Claude Code does: JSON on stdin, nothing expected back. */
function runHook(script: string, payload: unknown, env: Record<string, string> = {}): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [join(root, script)], {
      env: { ...process.env, DIFF_EXPLAINER_HOME: home, ...env },
      stdio: ['pipe', 'ignore', 'pipe'],
    })
    let err = ''
    child.stderr.on('data', (c) => (err += c))
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(err))))
    child.stdin.end(JSON.stringify(payload))
  })
}

function runWorker(job: unknown): Promise<void> {
  const jobPath = join(home, 'job.json')
  writeFileSync(jobPath, JSON.stringify(job))
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [join(root, 'bin/explain.ts'), jobPath], {
      env: {
        ...process.env,
        DIFF_EXPLAINER_HOME: home,
        DIFF_EXPLAINER_AGY: agyStub,
      },
      stdio: ['ignore', 'ignore', 'pipe'],
    })
    let err = ''
    child.stderr.on('data', (c) => (err += c))
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(err))))
  })
}

/** Writes a transcript slice describing tool calls made during this turn. */
function writeTranscript(path: string, sessionId: string, calls: Array<{
  tool: string
  input: unknown
  result: string
  isError?: boolean
}>): void {
  const at = new Date().toISOString()
  const lines: string[] = []
  calls.forEach((call, i) => {
    const id = `toolu_${i}`
    lines.push(
      JSON.stringify({
        type: 'assistant',
        timestamp: at,
        sessionId,
        message: {
          model: 'claude-opus-5',
          content: [{ type: 'tool_use', id, name: call.tool, input: call.input }],
          usage: { input_tokens: 10, output_tokens: 5 },
        },
      }),
      JSON.stringify({
        type: 'user',
        timestamp: at,
        sessionId,
        message: {
          content: [
            { type: 'tool_result', tool_use_id: id, content: call.result, ...(call.isError ? { is_error: true } : {}) },
          ],
        },
      }),
    )
  })
  writeFileSync(path, lines.join('\n'))
}

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'de-pipe-home-'))
  repo = mkdtempSync(join(tmpdir(), 'de-pipe-repo-'))
  process.env.DIFF_EXPLAINER_HOME = home

  git('init', '-q', '-b', 'main')
  git('config', 'user.email', 't@t.t')
  git('config', 'user.name', 'tester')
  writeFileSync(join(repo, 'app.ts'), 'export const limit = 1\n')
  git('add', '-A')
  git('commit', '-qm', 'init')

  agyStub = join(home, 'agy-stub')
  promptDump = join(home, 'prompt.txt')
  writeFileSync(
    agyStub,
    `#!/usr/bin/env node
// agy is called as: --print <prompt> --output-format json ...
// The prompt is dumped so a test can assert what actually reached the model.
require('node:fs').writeFileSync(${JSON.stringify(promptDump)}, process.argv[3] || '')
console.log(JSON.stringify({
  conversation_id: 'conv-1',
  status: 'SUCCESS',
  structured_output: ${JSON.stringify(EXPLANATION)},
  usage: { prompt_tokens: 100 },
  duration_seconds: 2,
}))
`,
  )
  chmodSync(agyStub, 0o755)
})

afterEach(() => {
  rmSync(home, { recursive: true, force: true })
  rmSync(repo, { recursive: true, force: true })
  delete process.env.DIFF_EXPLAINER_HOME
})

describe('a full turn, hook to store', () => {
  it('records the diff, the explanation and what the assistant actually ran', async () => {
    const sessionId = 'session-full'
    const transcriptPath = join(home, 'transcript.jsonl')

    await runHook('bin/hook-prompt.ts', {
      session_id: sessionId,
      cwd: repo,
      prompt: '<ide_opened_file>/repo/app.ts</ide_opened_file>\nRelève la limite à 5',
      transcript_path: transcriptPath,
    })

    // Claude works: it runs the suite, fails, fixes the file, and passes.
    writeTranscript(transcriptPath, sessionId, [
      { tool: 'Bash', input: { command: 'pnpm test' }, result: 'FAIL limit', isError: true },
      { tool: 'Edit', input: { file_path: `${repo}/app.ts` }, result: 'ok' },
      { tool: 'Bash', input: { command: 'pnpm test' }, result: 'PASS 1 test' },
    ])
    writeFileSync(join(repo, 'app.ts'), 'export const limit = 5\n')

    await runWorker({
      sessionId,
      cwd: repo,
      assistantMessage: 'Limite relevée.',
      promptId: null,
      transcriptPath,
      stopReason: 'end_turn',
    })

    const turn = store.readTurn(sessionId, 1)!

    expect(turn.status).toBe('done')
    expect(turn.diff).toContain('+export const limit = 5')
    expect(turn.explanation?.headline).toBe(EXPLANATION.headline)

    // The IDE context must not have been recorded as if the user wrote it.
    expect(turn.userPrompt).toBe('Relève la limite à 5')

    // The three steps a diff could never have shown.
    expect(turn.actions).toHaveLength(3)
    expect(turn.actionFailures).toBe(1)
    expect(turn.actions?.map((a) => a.tool)).toEqual(['Bash', 'Edit', 'Bash'])
    expect(turn.actions?.[0]!.isError).toBe(true)
    expect(turn.tokens?.outputTokens).toBe(15)
    expect(turn.model).toBe('claude-opus-5')

    expect(store.readSession(sessionId)?.agyConversationId).toBe('conv-1')

    // The point of the whole capture layer: the model is told what ran, not
    // just what changed. A failing test suite is the most instructive step of
    // this turn and it appears nowhere in the diff.
    const prompt = readFileSync(promptDump, 'utf8')
    expect(prompt).toContain('pnpm test')
    expect(prompt).toContain('ÉCHEC')
    expect(prompt).toContain('FAIL limit')
    expect(prompt).toContain('PASS 1 test')
  })

  it('records and explains a turn that ran commands but changed no file', async () => {
    const sessionId = 'session-readonly'
    const transcriptPath = join(home, 'transcript.jsonl')

    await runHook('bin/hook-prompt.ts', {
      session_id: sessionId,
      cwd: repo,
      prompt: 'Les tests passent-ils ?',
      transcript_path: transcriptPath,
    })

    writeTranscript(transcriptPath, sessionId, [
      { tool: 'Bash', input: { command: 'pnpm test' }, result: 'PASS 42 tests' },
    ])

    await runWorker({
      sessionId,
      cwd: repo,
      assistantMessage: 'Oui.',
      promptId: null,
      transcriptPath,
      stopReason: 'end_turn',
    })

    const turn = store.readTurn(sessionId, 1)!

    expect(turn.status).toBe('done')
    expect(turn.actions).toHaveLength(1)
    expect(turn.explanation?.headline).toBe(EXPLANATION.headline)
    expect(turn.stat).toEqual([])
  })

  it('records and explains a conversational turn with no tool calls and no diff', async () => {
    const sessionId = 'session-chat-only'
    const transcriptPath = join(home, 'transcript.jsonl')

    await runHook('bin/hook-prompt.ts', {
      session_id: sessionId,
      cwd: repo,
      prompt: 'Comment fonctionne ce projet ?',
      transcript_path: transcriptPath,
    })
    writeFileSync(transcriptPath, '')

    await runWorker({
      sessionId,
      cwd: repo,
      assistantMessage: 'Ce projet est une application...',
      promptId: null,
      transcriptPath,
      stopReason: 'end_turn',
    })

    const turn = store.readTurn(sessionId, 1)!

    expect(turn.status).toBe('done')
    expect(turn.userPrompt).toBe('Comment fonctionne ce projet ?')
    expect(turn.assistantMessage).toBe('Ce projet est une application...')
    expect(turn.explanation?.headline).toBe(EXPLANATION.headline)
  })

  it('skips generating a report when the turn was interrupted by the user', async () => {
    const sessionId = 'session-interrupted'
    const transcriptPath = join(home, 'transcript.jsonl')

    await runHook('bin/hook-prompt.ts', {
      session_id: sessionId,
      cwd: repo,
      prompt: 'Lance un refactoring complet',
      transcript_path: transcriptPath,
    })

    writeTranscript(transcriptPath, sessionId, [
      { tool: 'Bash', input: { command: 'pnpm build' }, result: 'running...' },
    ])

    await runWorker({
      sessionId,
      cwd: repo,
      assistantMessage: '',
      promptId: null,
      transcriptPath,
      stopReason: 'interrupted',
    })

    expect(store.readTurns(sessionId)).toEqual([])
  })

  it('records nothing at all for a completely empty invocation', async () => {
    const sessionId = 'session-idle'
    const transcriptPath = join(home, 'transcript.jsonl')

    await runHook('bin/hook-prompt.ts', {
      session_id: sessionId,
      cwd: repo,
      prompt: '',
      transcript_path: transcriptPath,
    })
    writeFileSync(transcriptPath, '')

    await runWorker({
      sessionId,
      cwd: repo,
      assistantMessage: '',
      promptId: null,
      transcriptPath,
      stopReason: 'end_turn',
    })

    expect(store.readTurns(sessionId)).toEqual([])
  })

  it('leaves an out-of-scope repository completely untouched', async () => {
    const sessionId = 'session-scoped-out'
    store.upsertSession('placeholder')
    writeFileSync(
      join(home, 'config.json'),
      JSON.stringify({ mode: 'allowlist', projects: ['/somewhere/else'] }),
    )

    await runHook('bin/hook-prompt.ts', {
      session_id: sessionId,
      cwd: repo,
      prompt: 'Change tout',
      transcript_path: join(home, 'transcript.jsonl'),
    })

    expect(store.readSession(sessionId)).toBeNull()
  })
})
