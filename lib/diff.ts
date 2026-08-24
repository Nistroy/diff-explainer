/**
 * Unified-diff utilities shared by the explanation worker and the Nuxt UI.
 *
 * The whole design hinges on one invariant: every line of the raw `git diff`
 * output owns a stable 1-based number. `numberDiff` sends those numbers to the
 * model, `parseDiff` carries the same numbers into the rendered view, so an
 * annotation the model returns for line 42 lands on exactly that line on screen.
 */

import type { DiffFile, DiffHunk } from './types.ts'

const HUNK_HEADER = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@ ?(.*)$/

/**
 * Normalises a path so `b/foo.sql`, `/foo.sql` and `foo.sql` compare equal.
 * Shared by every module that has to match a model-supplied path against a
 * parsed one.
 */
export function normalisePath(path: string | null | undefined): string {
  return String(path || '')
    .replace(/^[ab]\//, '')
    .replace(/^\/+/, '')
}

/** Strips git's `a/` and `b/` path prefixes. */
function stripPrefix(path: string): string | null {
  if (path === '/dev/null') return null
  return path.replace(/^[ab]\//, '')
}

/** Renders the raw diff with a line number in front of each line. */
export function numberDiff(raw: string): string {
  return raw
    .split('\n')
    .map((text, i) => `${i + 1}| ${text}`)
    .join('\n')
}

/**
 * Parses a raw unified diff into files → hunks → lines.
 * Each line keeps `n`, its global ref, matching `numberDiff` output.
 */
export function parseDiff(raw: string): DiffFile[] {
  if (!raw || !raw.trim()) return []

  const files: DiffFile[] = []
  const allLines = raw.split('\n')
  let file: DiffFile | null = null
  let hunk: DiffHunk | null = null
  let oldNo = 0
  let newNo = 0

  allLines.forEach((text, i) => {
    const n = i + 1

    if (text.startsWith('diff --git ')) {
      const m = /^diff --git (\S+) (\S+)$/.exec(text)
      file = {
        path: m ? stripPrefix(m[2]!) : null,
        oldPath: m ? stripPrefix(m[1]!) : null,
        status: 'modified',
        binary: false,
        hunks: [],
        headerLines: [{ n, text }],
      }
      files.push(file)
      hunk = null
      return
    }

    if (!file) return // preamble noise, ignored

    if (text.startsWith('@@')) {
      const m = HUNK_HEADER.exec(text)
      oldNo = m ? Number(m[1]) : 0
      newNo = m ? Number(m[3]) : 0
      hunk = { n, header: text, context: m ? m[5]!.trim() : '', lines: [] }
      file.hunks.push(hunk)
      return
    }

    if (!hunk) {
      // Still inside the file header block.
      if (text.startsWith('new file mode')) file.status = 'added'
      else if (text.startsWith('deleted file mode')) file.status = 'deleted'
      else if (text.startsWith('rename from')) file.status = 'renamed'
      else if (text.startsWith('Binary files')) file.binary = true
      else if (text.startsWith('--- ')) file.oldPath = stripPrefix(text.slice(4).trim())
      else if (text.startsWith('+++ ')) {
        const p = stripPrefix(text.slice(4).trim())
        if (p) file.path = p
      }
      file.headerLines.push({ n, text })
      return
    }

    const marker = text[0]
    if (marker === '+') {
      hunk.lines.push({ n, type: 'add', text: text.slice(1), oldNo: null, newNo: newNo++ })
    } else if (marker === '-') {
      hunk.lines.push({ n, type: 'del', text: text.slice(1), oldNo: oldNo++, newNo: null })
    } else if (marker === '\\') {
      // "\ No newline at end of file"
      hunk.lines.push({ n, type: 'meta', text, oldNo: null, newNo: null })
    } else if (text === '' && n === allLines.length) {
      // trailing newline artefact, dropped
    } else {
      hunk.lines.push({ n, type: 'ctx', text: text.slice(1), oldNo: oldNo++, newNo: newNo++ })
    }
  })

  // A deleted file has `+++ /dev/null`; fall back to the old side for its name.
  for (const f of files) if (!f.path) f.path = f.oldPath

  return files
}

export interface CapResult {
  text: string
  truncated: boolean
  omittedLines: number
}

/**
 * Caps a diff so a runaway turn cannot blow the model's context window, nor
 * overflow the argv limit when the prompt is handed to the agy CLI.
 */
export function capDiff(
  raw: string,
  { maxLines = 2500, maxChars = 200_000 }: { maxLines?: number; maxChars?: number } = {},
): CapResult {
  const lines = raw.split('\n')
  const overLines = lines.length > maxLines
  const overChars = raw.length > maxChars

  if (!overLines && !overChars) {
    return { text: raw, truncated: false, omittedLines: 0 }
  }

  let kept = overLines ? lines.slice(0, maxLines) : lines
  let text = kept.join('\n')
  while (text.length > maxChars && kept.length > 1) {
    kept = kept.slice(0, Math.floor(kept.length * 0.8))
    text = kept.join('\n')
  }

  return { text, truncated: true, omittedLines: lines.length - kept.length }
}
