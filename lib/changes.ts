/**
 * The "Changes" sidebar model: one row per file touched by a turn.
 *
 * Line counters come from `git diff --numstat` when the turn recorded one,
 * because the diff handed to the model may have been capped by `capDiff` — the
 * sidebar should report what the turn actually changed, not what fitted in the
 * prompt. It falls back to counting the parsed diff when numstat is absent.
 */

import { normalisePath } from './diff.ts'
import type { DiffFile, DiffStat, FileStatus } from './types.ts'

export type ChangeBadge = 'A' | 'M' | 'D' | 'R'

export interface FileChange {
  path: string
  /** Base name, shown first in the list. */
  name: string
  /** Directory part, shown dimmed next to the name. Empty at the repo root. */
  dir: string
  status: FileStatus
  badge: ChangeBadge
  added: number
  removed: number
  /** How many Gemini notes are attached to this file, orphans included. */
  annotations: number
  binary: boolean
}

const BADGE: Record<FileStatus, ChangeBadge> = {
  added: 'A',
  modified: 'M',
  deleted: 'D',
  renamed: 'R',
}

/** Counts the notes the model anchored anywhere in this file. */
function countAnnotations(file: DiffFile): number {
  let total = file.orphanNotes?.length ?? 0
  for (const hunk of file.hunks) {
    if (hunk.noteAfter) total += 1
    for (const line of hunk.lines) if (line.noteAfter) total += 1
  }
  return total
}

/** Adds and removals as they appear in the parsed diff. */
function countLines(file: DiffFile): { added: number; removed: number } {
  let added = 0
  let removed = 0
  for (const hunk of file.hunks) {
    for (const line of hunk.lines) {
      if (line.type === 'add') added += 1
      else if (line.type === 'del') removed += 1
    }
  }
  return { added, removed }
}

export function fileChanges(files: DiffFile[], stat: DiffStat[] = []): FileChange[] {
  const byPath = new Map(stat.map((s) => [normalisePath(s.path), s]))

  return files.map((file) => {
    const path = file.path ?? ''
    const slash = path.lastIndexOf('/')
    const counted = countLines(file)
    const authoritative = byPath.get(normalisePath(path))

    return {
      path,
      name: slash === -1 ? path : path.slice(slash + 1),
      dir: slash === -1 ? '' : path.slice(0, slash),
      status: file.status,
      badge: BADGE[file.status],
      added: authoritative?.added ?? counted.added,
      removed: authoritative?.removed ?? counted.removed,
      annotations: countAnnotations(file),
      binary: file.binary,
    }
  })
}

/**
 * Global diff line numbers carrying a note, in reading order.
 *
 * Drives the "jump to the next explanation" control: a reader who opened a file
 * because the sidebar promised four notes should not have to hunt for them.
 * Orphan notes are left out — they have no line to scroll to.
 */
export function noteAnchors(file: DiffFile): number[] {
  const anchors: number[] = []
  for (const hunk of file.hunks) {
    if (hunk.noteAfter) anchors.push(hunk.n)
    for (const line of hunk.lines) if (line.noteAfter) anchors.push(line.n)
  }
  return anchors
}
