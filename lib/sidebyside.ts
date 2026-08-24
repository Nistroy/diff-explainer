/**
 * Turns a parsed unified diff into the two-column model the split view renders.
 *
 * `parseDiff` stays untouched on purpose: the global line number it assigns to
 * every raw diff line is the invariant that lets an annotation land on the line
 * it describes. This module is a pure projection on top of that model, so the
 * anchoring logic keeps a single tested home in `render.ts`.
 *
 * The alignment rule is the one every side-by-side diff uses: inside a change
 * block, the nth removed line faces the nth added line; whichever side runs out
 * first leaves an empty cell.
 */

import type { Annotation, DiffFile, DiffLine } from './types.ts'

/** One line of code, on one or both sides. `null` is an empty cell. */
export interface SideBySideCodeRow {
  kind: 'code'
  left: DiffLine | null
  right: DiffLine | null
}

/** A Gemini note, rendered under the row holding the line it explains. */
export interface SideBySideNoteRow {
  kind: 'note'
  /** Which column the annotated line sits in; `both` for a context line. */
  side: 'left' | 'right' | 'both'
  /** Global diff line number of the anchor, unique within a hunk — a stable key. */
  n: number
  note: Annotation
}

/** Diff noise that belongs to neither column, such as "\ No newline at end of file". */
export interface SideBySideMetaRow {
  kind: 'meta'
  n: number
  text: string
}

export type SideBySideRow = SideBySideCodeRow | SideBySideNoteRow | SideBySideMetaRow

export interface SideBySideHunk {
  n: number
  header: string
  context: string
  /** An annotation the model anchored on the hunk header itself. */
  noteAfter?: Annotation
  rows: SideBySideRow[]
}

/** Emits the note rows a freshly pushed code row owes, deduplicating context lines. */
function noteRowsFor(left: DiffLine | null, right: DiffLine | null): SideBySideNoteRow[] {
  if (left && right && left === right) {
    return left.noteAfter ? [{ kind: 'note', side: 'both', n: left.n, note: left.noteAfter }] : []
  }

  const rows: SideBySideNoteRow[] = []
  if (left?.noteAfter) rows.push({ kind: 'note', side: 'left', n: left.n, note: left.noteAfter })
  if (right?.noteAfter) rows.push({ kind: 'note', side: 'right', n: right.n, note: right.noteAfter })
  return rows
}

/**
 * Projects every hunk of a file onto aligned left/right rows.
 *
 * Call it on the output of `buildAnnotatedFiles`, not on `parseDiff` directly,
 * so the notes are already attached to their lines.
 */
export function toSideBySide(file: DiffFile): SideBySideHunk[] {
  return file.hunks.map((hunk) => {
    const rows: SideBySideRow[] = []
    let removed: DiffLine[] = []
    let added: DiffLine[] = []

    /** Closes the current change block, facing removals with their replacements. */
    const flush = () => {
      const height = Math.max(removed.length, added.length)
      for (let i = 0; i < height; i += 1) {
        const left = removed[i] ?? null
        const right = added[i] ?? null
        rows.push({ kind: 'code', left, right })
        rows.push(...noteRowsFor(left, right))
      }
      removed = []
      added = []
    }

    for (const line of hunk.lines) {
      if (line.type === 'del') {
        // A removal after an addition opens a new change block.
        if (added.length) flush()
        removed.push(line)
        continue
      }

      if (line.type === 'add') {
        added.push(line)
        continue
      }

      flush()

      if (line.type === 'meta') {
        rows.push({ kind: 'meta', n: line.n, text: line.text })
        if (line.noteAfter) rows.push({ kind: 'note', side: 'both', n: line.n, note: line.noteAfter })
        continue
      }

      // Context: the very same line object shows on both sides, which is what
      // lets `noteRowsFor` emit one spanning note instead of two identical ones.
      rows.push({ kind: 'code', left: line, right: line })
      rows.push(...noteRowsFor(line, line))
    }

    flush()

    return {
      n: hunk.n,
      header: hunk.header,
      context: hunk.context,
      noteAfter: hunk.noteAfter,
      rows,
    }
  })
}
