/** Shared helpers for the hook entry points. */

/** Payload Claude Code writes to a hook's stdin. */
export interface HookPayload {
  session_id?: string
  prompt_id?: string
  transcript_path?: string
  cwd?: string
  hook_event_name?: string
  permission_mode?: string
  /** What the running CLI sends on `UserPromptSubmit`. */
  prompt?: string
  /** What the documentation names for the same field; accepted as a fallback. */
  user_input?: string
  last_assistant_message?: string
  stop_reason?: string
}

/**
 * Context Claude Code splices into the prompt before the user's own words.
 * It is machine-generated, so it must not end up in a session title, nor be
 * handed to the explainer as if the user had written it.
 */
const INJECTED_BLOCK = /<(ide_opened_file|ide_selection|system-reminder)>[\s\S]*?<\/\1>/g

/** The user's actual request, stripped of the context the IDE injected around it. */
export function readUserPrompt(payload: HookPayload): string {
  const raw = payload.prompt ?? payload.user_input ?? ''
  return raw.replace(INJECTED_BLOCK, '').trim()
}

/** Reads the hook payload from stdin. Never rejects. */
export function readStdinJson(timeoutMs = 5000): Promise<HookPayload> {
  return new Promise((resolve) => {
    let raw = ''
    let settled = false

    const done = () => {
      if (settled) return
      settled = true
      try {
        resolve(raw.trim() ? (JSON.parse(raw) as HookPayload) : {})
      } catch {
        resolve({})
      }
    }

    const timer = setTimeout(done, timeoutMs)
    process.stdin.setEncoding('utf8')
    process.stdin.on('data', (chunk) => (raw += chunk))
    process.stdin.on('end', () => {
      clearTimeout(timer)
      done()
    })
    process.stdin.on('error', () => {
      clearTimeout(timer)
      done()
    })
  })
}

/** Condenses a prompt into a drawer-friendly label. */
export function shortTitle(prompt: string | undefined, max = 70): string {
  if (!prompt) return 'Sans titre'
  const flat = prompt.replace(/\s+/g, ' ').trim()
  if (!flat) return 'Sans titre'
  return flat.length <= max ? flat : `${flat.slice(0, max - 1)}…`
}

/**
 * Detects if a turn was interrupted by the user (e.g. Ctrl+C / Escape / cancel in Claude Code).
 * Claude Code sends stop_reason like 'interrupted', 'user_interrupted', etc.
 */
export function isInterrupted(stopReason?: string | null): boolean {
  if (!stopReason || typeof stopReason !== 'string') return false
  const lower = stopReason.toLowerCase().trim()
  return lower.includes('interrupt') || lower.includes('cancel') || lower.includes('abort')
}
