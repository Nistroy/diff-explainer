/**
 * Thin wrapper around the Antigravity CLI (`agy`).
 *
 * Two things matter here:
 *  - `--output-format json` returns a `conversation_id`, which we persist per
 *    Claude Code session so every later call (further turns, and the side chat)
 *    resumes the same Gemini conversation with the diffs already in context.
 *  - `--mode plan` keeps the agent read-only: it may open files in the repo to
 *    answer accurately, but cannot edit anything.
 */

import { spawn } from 'node:child_process'

export class AgyError extends Error {
  stderr?: string
  status?: number | null

  constructor(message: string, { stderr, status }: { stderr?: string; status?: number | null } = {}) {
    super(message)
    this.name = 'AgyError'
    this.stderr = stderr
    this.status = status
  }
}

export interface AgyOptions {
  prompt: string
  cwd?: string
  conversationId?: string
  schema?: unknown
  timeoutSeconds?: number
  binary?: string
  /** Grants the agent read access to a repository for follow-up questions. */
  addDir?: string
}

export interface AgyResult<T = unknown> {
  conversationId: string
  structured: T | null
  text: string
  usage: Record<string, number>
  durationSeconds?: number
}

interface AgyEnvelope {
  conversation_id: string
  status?: string
  error?: string
  response?: string
  structured_output?: unknown
  usage?: Record<string, number>
  duration_seconds?: number
}

/** Runs one prompt through agy and returns the parsed envelope. */
export function runAgy<T = unknown>({
  prompt,
  cwd,
  conversationId,
  schema,
  timeoutSeconds = 300,
  binary = process.env.DIFF_EXPLAINER_AGY || 'agy',
  addDir,
}: AgyOptions): Promise<AgyResult<T>> {
  const args = [
    '--print',
    prompt,
    '--output-format',
    'json',
    '--mode',
    'plan',
    '--print-timeout',
    `${timeoutSeconds}s`,
  ]

  if (conversationId) args.push('--conversation', conversationId)
  if (schema) args.push('--json-schema', JSON.stringify(schema))
  if (addDir) args.push('--add-dir', addDir)

  return new Promise<AgyResult<T>>((resolve, reject) => {
    const child = spawn(binary, args, { cwd, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] })

    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (c) => (stdout += c))
    child.stderr.on('data', (c) => (stderr += c))

    // Hard ceiling above agy's own timeout, so a wedged child cannot leak.
    const killer = setTimeout(() => child.kill('SIGKILL'), (timeoutSeconds + 30) * 1000)

    child.on('error', (err) => {
      clearTimeout(killer)
      reject(new AgyError(`Cannot run "${binary}": ${err.message}`, { stderr }))
    })

    child.on('close', (code) => {
      clearTimeout(killer)

      // agy prints the JSON envelope on the last non-empty stdout line.
      const line = stdout.trim().split('\n').filter(Boolean).pop()
      let envelope: AgyEnvelope
      try {
        envelope = JSON.parse(line ?? '')
      } catch {
        return reject(
          new AgyError(`agy returned no parsable JSON (exit ${code})`, { stderr, status: code }),
        )
      }

      if (envelope.status && envelope.status !== 'SUCCESS') {
        return reject(
          new AgyError(`agy status ${envelope.status}: ${envelope.error || 'unknown'}`, {
            stderr,
            status: code,
          }),
        )
      }

      resolve({
        conversationId: envelope.conversation_id,
        structured: (envelope.structured_output as T) ?? parseLoose<T>(envelope.response),
        text: envelope.response || '',
        usage: envelope.usage || {},
        durationSeconds: envelope.duration_seconds,
      })
    })
  })
}

/** Falls back to parsing the raw response when structured output is absent. */
function parseLoose<T>(response?: string): T | null {
  if (!response) return null
  try {
    return JSON.parse(response) as T
  } catch {
    const match = /\{[\s\S]*\}/.exec(response)
    if (!match) return null
    try {
      return JSON.parse(match[0]) as T
    } catch {
      return null
    }
  }
}
