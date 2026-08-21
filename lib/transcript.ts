/**
 * Reads what Claude Code actually did during one turn, from its own transcript.
 *
 * The git diff shows the destination; it never shows the journey. Across this
 * user's sessions, `Bash` outnumbers `Edit` five to one — and a shell command
 * leaves no trace in a diff at all. Neither does a tool call that failed and was
 * retried, which is often the most instructive moment of a turn.
 *
 * Claude Code already records all of it: every `tool_use`, every `tool_result`
 * (with `is_error`), the assistant's prose, and the real token usage. Reading
 * that file costs nothing at turn time, which is why this module exists instead
 * of a `PostToolUse` hook: a hook would spawn one process per tool call — tens
 * of them per turn, ~50 ms each — to rebuild, less completely, data already on
 * disk.
 *
 * The one documented catch is that the transcript is flushed asynchronously and
 * may lag the live conversation. Everything here is therefore tolerant of a
 * truncated tail: a call whose result has not landed yet is kept, resultless,
 * rather than dropped.
 */

import { createReadStream, existsSync } from 'node:fs'
import { createInterface } from 'node:readline'

export interface ToolAction {
  /** `tool_use_id`, the key that pairs a call with its result. */
  id: string
  tool: string
  input: Record<string, unknown>
  /** Result text, normalised and size-capped. Empty when it never arrived. */
  result: string
  /** Whether the result landed at all; an empty result is not the same as none. */
  settled: boolean
  resultTruncated: boolean
  isError: boolean
  at: string
  /** Wall-clock time the call took, when its result carries a timestamp. */
  durationMs: number | null
  /** True when a subagent issued the call rather than the main loop. */
  sidechain: boolean
  agentType?: string
}

export interface TranscriptUsage {
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheCreationTokens: number
  thinkingTokens: number
}

export interface TurnActivity {
  actions: ToolAction[]
  /** Assistant prose emitted between tool calls, in order. */
  notes: string[]
  /** Reasoning blocks, when the transcript exposes their text. */
  thinking: string[]
  usage: TranscriptUsage
  model?: string
  failureCount: number
  /** Transcript lines that could not be parsed; a partial read is still useful. */
  skipped: number
}

export interface ReadOptions {
  /** ISO timestamp of the turn boundary; earlier entries belong to past turns. */
  since?: string
  /** Guards against a transcript file shared by more than one session. */
  sessionId?: string
  maxResultChars?: number
}

const DEFAULT_MAX_RESULT_CHARS = 4000

function emptyActivity(): TurnActivity {
  return {
    actions: [],
    notes: [],
    thinking: [],
    usage: {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheCreationTokens: 0,
      thinkingTokens: 0,
    },
    failureCount: 0,
    skipped: 0,
  }
}

/**
 * Keeps the head and the tail of an oversized result: a command's first lines
 * say what ran, its last lines say how it went, and the middle rarely matters.
 */
function capResult(text: string, max: number): { text: string; truncated: boolean } {
  if (text.length <= max) return { text, truncated: false }
  const head = Math.ceil(max * 0.6)
  const tail = max - head
  const omitted = text.length - max
  return {
    text: `${text.slice(0, head)}\n[… ${omitted} caractères tronqués …]\n${text.slice(-tail)}`,
    truncated: true,
  }
}

/** Normalises a `tool_result` payload, which may be a string or content blocks. */
function resultText(content: unknown): string {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .map((block) => {
        if (typeof block === 'string') return block
        const b = block as { type?: string; text?: string }
        if (typeof b?.text === 'string') return b.text
        return b?.type ? `[${b.type}]` : ''
      })
      .filter(Boolean)
      .join('\n')
  }
  if (content == null) return ''
  return JSON.stringify(content)
}

const num = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0)

interface Entry {
  type?: string
  timestamp?: string
  sessionId?: string
  isSidechain?: boolean
  agentType?: string
  agent_type?: string
  message?: {
    model?: string
    content?: unknown
    usage?: Record<string, unknown>
  }
}

/** Reads one turn's activity. Never throws: a missing file yields an empty turn. */
export async function readTurnActivity(
  transcriptPath: string | undefined,
  { since, sessionId, maxResultChars = DEFAULT_MAX_RESULT_CHARS }: ReadOptions = {},
): Promise<TurnActivity> {
  const activity = emptyActivity()
  if (!transcriptPath || !existsSync(transcriptPath)) return activity

  const byId = new Map<string, ToolAction>()
  let stream: ReturnType<typeof createReadStream>

  try {
    stream = createReadStream(transcriptPath, { encoding: 'utf8' })
  } catch {
    return activity
  }

  const lines = createInterface({ input: stream, crlfDelay: Infinity })

  try {
    for await (const line of lines) {
      if (!line.trim()) continue

      let entry: Entry
      try {
        entry = JSON.parse(line) as Entry
      } catch {
        activity.skipped++
        continue
      }

      // A transcript entry without a session id predates the field; keep it.
      if (sessionId && entry.sessionId && entry.sessionId !== sessionId) continue
      if (since && entry.timestamp && entry.timestamp < since) continue

      const content = entry.message?.content
      if (!Array.isArray(content)) continue

      if (entry.message?.usage) {
        const u = entry.message.usage
        activity.usage.inputTokens += num(u.input_tokens)
        activity.usage.outputTokens += num(u.output_tokens)
        activity.usage.cacheReadTokens += num(u.cache_read_input_tokens)
        activity.usage.cacheCreationTokens += num(u.cache_creation_input_tokens)
        activity.usage.thinkingTokens += num(
          (u.output_tokens_details as { thinking_tokens?: unknown } | undefined)?.thinking_tokens,
        )
      }

      if (!activity.model && entry.message?.model) activity.model = entry.message.model

      for (const raw of content) {
        const block = raw as {
          type?: string
          id?: string
          name?: string
          input?: unknown
          text?: string
          thinking?: string
          tool_use_id?: string
          content?: unknown
          is_error?: boolean
        }

        if (block.type === 'text' && block.text?.trim()) {
          activity.notes.push(block.text.trim())
          continue
        }

        if (block.type === 'thinking' && block.thinking?.trim()) {
          activity.thinking.push(block.thinking.trim())
          continue
        }

        if (block.type === 'tool_use' && block.id) {
          const action: ToolAction = {
            id: block.id,
            tool: block.name || 'inconnu',
            input: (block.input as Record<string, unknown>) || {},
            result: '',
            settled: false,
            resultTruncated: false,
            isError: false,
            at: entry.timestamp || '',
            durationMs: null,
            sidechain: Boolean(entry.isSidechain),
          }
          const agent = entry.agentType || entry.agent_type
          if (agent) action.agentType = agent

          activity.actions.push(action)
          byId.set(action.id, action)
          continue
        }

        if (block.type === 'tool_result' && block.tool_use_id) {
          const action = byId.get(block.tool_use_id)
          // A result whose call fell before the turn boundary: not ours.
          if (!action) continue

          const capped = capResult(resultText(block.content).trim(), maxResultChars)
          action.result = capped.text
          action.resultTruncated = capped.truncated
          action.settled = true

          if (block.is_error) {
            action.isError = true
            activity.failureCount++
          }

          if (action.at && entry.timestamp) {
            const delta = new Date(entry.timestamp).getTime() - new Date(action.at).getTime()
            if (Number.isFinite(delta) && delta >= 0) action.durationMs = delta
          }
        }
      }
    }
  } catch {
    // A truncated or vanished transcript still yields whatever was read.
  } finally {
    lines.close()
    stream.destroy()
  }

  return activity
}

/** A turn has fully landed once its last recorded call carries a result. */
function isSettled({ actions }: TurnActivity): boolean {
  const last = actions.at(-1)
  return !last || last.settled
}

/**
 * Same read, but tolerant of the transcript's asynchronous flush.
 *
 * At `Stop` the last tool result may not have reached the file yet. Rather than
 * report a turn whose final action looks unfinished, re-read while the tail is
 * still missing. The worker is detached, so the wait costs the user nothing.
 */
export async function readSettledTurnActivity(
  transcriptPath: string | undefined,
  options: ReadOptions = {},
  { attempts = 4, delayMs = 400 }: { attempts?: number; delayMs?: number } = {},
): Promise<TurnActivity> {
  let activity = await readTurnActivity(transcriptPath, options)

  for (let attempt = 1; attempt < attempts && !isSettled(activity); attempt++) {
    await new Promise((resolve) => setTimeout(resolve, delayMs))
    activity = await readTurnActivity(transcriptPath, options)
  }

  return activity
}

/**
 * One-line label for a tool call: what a reader scanning the timeline needs to
 * recognise the step without unfolding it.
 */
export function describeAction({
  tool,
  input,
}: Pick<ToolAction, 'tool' | 'input'>): string {
  const str = (key: string): string | undefined => {
    const value = input?.[key]
    return typeof value === 'string' && value.trim() ? value.trim() : undefined
  }

  const flatten = (text: string) => text.replace(/\s+/g, ' ').trim()

  const command = str('command')
  if (command) return flatten(command)

  const path = str('file_path') || str('path') || str('notebook_path')
  if (path) return path

  const agent = str('subagent_type')
  if (agent) {
    const description = str('description')
    return description ? `${agent} — ${flatten(description)}` : agent
  }

  const pattern = str('pattern') || str('query') || str('url')
  if (pattern) return flatten(pattern)

  return tool
}
