/** Shared helpers for the hook entry points. */

/** Payload Claude Code writes to a hook's stdin. */
export interface HookPayload {
  session_id?: string
  prompt_id?: string
  transcript_path?: string
  cwd?: string
  hook_event_name?: string
  permission_mode?: string
  prompt?: string
  last_assistant_message?: string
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
