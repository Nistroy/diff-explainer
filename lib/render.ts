/**
 * Pure helpers that turn stored data into what the page renders.
 *
 * Kept out of the components on purpose: anchoring an annotation to the right
 * diff line, and spotting a glossary term inside a sentence, are the two places
 * where this tool is either useful or actively misleading. They are tested.
 */

import { parseDiff } from './diff.ts'
import type {
  Annotation,
  DiffFile,
  DiffHunk,
  DiffLine,
  ExplanationFile,
  GlossaryEntry,
  GlossSegment,
} from './types.ts'

/** Anything an annotation can be attached to. */
type Anchorable = DiffLine | DiffHunk

/** Normalises a path so `b/foo.sql`, `/foo.sql` and `foo.sql` compare equal. */
function normalisePath(path: string | null | undefined): string {
  return String(path || '')
    .replace(/^[ab]\//, '')
    .replace(/^\/+/, '')
}

/**
 * Merges the raw diff with the model's per-file annotations.
 *
 * Each annotation carries a global diff line number (and optionally a `through`
 * end line). The lines it covers are highlighted, and the note is emitted after
 * the last covered line — directly under the code it explains.
 */
export function buildAnnotatedFiles(
  rawDiff: string,
  explanationFiles: ExplanationFile[] = [],
): DiffFile[] {
  const files = parseDiff(rawDiff)
  const byPath = new Map((explanationFiles || []).map((f) => [normalisePath(f.path), f]))

  for (const file of files) {
    const described = byPath.get(normalisePath(file.path))
    file.intent = described?.intent || ''
    file.orphanNotes = []

    const annotations = described?.annotations || []
    if (!annotations.length) continue

    const index = new Map<number, Anchorable>()
    for (const hunk of file.hunks) {
      index.set(hunk.n, hunk)
      for (const line of hunk.lines) index.set(line.n, line)
    }

    for (const annotation of annotations) {
      const start = Number(annotation.line)
      const end = Number(annotation.through) || start
      const anchor = index.get(end) || index.get(start)

      if (!anchor) {
        // The model invented a line number: surface the note rather than lose it.
        file.orphanNotes.push(annotation)
        continue
      }

      for (let n = start; n <= end; n += 1) {
        const line = index.get(n)
        if (line) {
          line.highlight = true
          line.severity = annotation.severity || 'info'
        }
      }
      anchor.noteAfter = annotation
    }
  }

  return files
}

const ESCAPE_REGEX = /[.*+?^${}()|[\]\\]/g

/**
 * Splits a sentence into plain-text and glossary-term segments, so the UI can
 * make each jargon word reveal its definition in place.
 *
 * Longest terms win, matching is case-insensitive and whole-word, and each term
 * is highlighted only on its first occurrence to keep the text readable.
 */
export function splitGlossaryTerms(
  text: string | null | undefined,
  glossary: GlossaryEntry[] | undefined,
): GlossSegment[] {
  const source = String(text ?? '')
  const terms = (glossary || []).filter((g) => g?.term)
  if (!source || !terms.length) return [{ type: 'text', text: source }]

  const ordered = [...terms].sort((a, b) => b.term.length - a.term.length)
  const used = new Set<string>()
  const segments: GlossSegment[] = []
  let cursor = 0

  while (cursor < source.length) {
    let best: { index: number; match: string; entry: GlossaryEntry } | null = null

    for (const entry of ordered) {
      if (used.has(entry.term.toLowerCase())) continue

      const pattern = new RegExp(
        `${boundary(entry.term[0]!)}${entry.term.replace(ESCAPE_REGEX, '\\$&')}${boundary(
          entry.term[entry.term.length - 1]!,
        )}`,
        'i',
      )
      const found = pattern.exec(source.slice(cursor))
      if (
        found &&
        (!best ||
          found.index < best.index ||
          (found.index === best.index && entry.term.length > best.entry.term.length))
      ) {
        best = { index: found.index, match: found[0], entry }
      }
    }

    if (!best) break

    if (best.index > 0) {
      segments.push({ type: 'text', text: source.slice(cursor, cursor + best.index) })
    }
    segments.push({ type: 'term', text: best.match, definition: best.entry.plain })
    used.add(best.entry.term.toLowerCase())
    cursor += best.index + best.match.length
  }

  if (cursor < source.length) segments.push({ type: 'text', text: source.slice(cursor) })
  return segments.length ? segments : [{ type: 'text', text: source }]
}

/**
 * Word boundaries only apply next to word characters; a term such as
 * `auth.uid()` ends in `)`, where `\b` would never match.
 */
function boundary(char: string): string {
  return /\w/.test(char) ? '\\b' : ''
}

/** Collapses a diff stat into the `+x −y` counters shown on a turn header. */
export function totals(stat: { added: number | null; removed: number | null }[]): {
  added: number
  removed: number
  files: number
} {
  return {
    added: stat.reduce((sum, s) => sum + (s.added ?? 0), 0),
    removed: stat.reduce((sum, s) => sum + (s.removed ?? 0), 0),
    files: stat.length,
  }
}
