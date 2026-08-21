/**
 * Renders a turn's tool calls as a readable sequence.
 *
 * This is the half of a turn a diff cannot express. A diff shows the file that
 * ended up on disk; it never shows the test suite that failed twice first, the
 * migration that ran, or the command whose output decided the shape of the fix.
 * Those steps are what makes a change understandable rather than merely visible.
 *
 * The output feeds the explanation prompt, so it lives on a budget. When the
 * budget binds, failures win: a step that went wrong explains more than ten that
 * went right.
 */

import type { ToolAction } from './types.ts'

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

/** Tools whose result is the file itself — echoing it back teaches nothing. */
const RESULT_NOT_WORTH_QUOTING = new Set(['Read', 'Glob', 'Grep', 'ToolSearch', 'TodoWrite', 'NotebookRead'])

export interface TimelineOptions {
  /** Ceiling for the whole section, so one runaway turn cannot eat the prompt. */
  maxChars?: number
  /** Ceiling for a single step's quoted result. */
  excerptChars?: number
}

/** Human duration: "870 ms", "4,5 s", "3 min 5 s". Empty when unknown. */
export function formatDuration(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms)) return ''
  if (ms < 1000) return `${Math.round(ms)} ms`
  if (ms < 60_000) return `${(ms / 1000).toFixed(1).replace('.', ',')} s`
  const minutes = Math.floor(ms / 60_000)
  return `${minutes} min ${Math.round((ms % 60_000) / 1000)} s`
}

function excerpt(text: string, max: number): string {
  const flat = text.trim()
  if (!flat) return ''
  if (flat.length <= max) return flat
  return `${flat.slice(0, max)} […]`
}

/** Renders one step: its header line, plus its result when that result informs. */
function renderStep(action: ToolAction, position: number, excerptChars: number): string {
  const parts = [`${position}.`, action.isError ? 'ÉCHEC' : 'ok', action.tool]

  const duration = formatDuration(action.durationMs)
  if (duration) parts.push(`· ${duration}`)
  if (action.sidechain) parts.push(`· sous-agent ${action.agentType || 'anonyme'}`)

  const head = `${parts.join(' ')} — ${describeAction(action)}`

  if (!action.settled) return `${head}\n   → (résultat non encore enregistré)`
  if (RESULT_NOT_WORTH_QUOTING.has(action.tool) && !action.isError) return head

  // A failure earns more room: its message is usually the point of the step.
  const body = excerpt(action.result, action.isError ? excerptChars * 2 : excerptChars)
  return body ? `${head}\n   → ${body.replace(/\n/g, '\n     ')}` : head
}

/**
 * Formats the whole sequence, newest information last.
 *
 * Failing steps are rendered first into the budget and then put back in order,
 * so a long turn that ends badly still shows why.
 */
export function formatTimeline(
  actions: ToolAction[],
  { maxChars = 12_000, excerptChars = 400 }: TimelineOptions = {},
): string {
  if (!actions.length) return ''

  const positions = new Map(actions.map((action, i) => [action.id, i + 1]))
  const priority = [...actions].sort((a, b) => Number(b.isError) - Number(a.isError))

  const kept = new Map<string, string>()
  let used = 0
  let omitted = 0

  for (const action of priority) {
    const rendered = renderStep(action, positions.get(action.id) ?? 0, excerptChars)
    if (used + rendered.length > maxChars && kept.size) {
      omitted++
      continue
    }
    kept.set(action.id, rendered)
    used += rendered.length + 1
  }

  const lines = actions.filter((a) => kept.has(a.id)).map((a) => kept.get(a.id)!)

  if (omitted) {
    lines.push(`(+ ${omitted} étape${omitted > 1 ? 's' : ''} non détaillée${omitted > 1 ? 's' : ''})`)
  }

  return lines.join('\n')
}
