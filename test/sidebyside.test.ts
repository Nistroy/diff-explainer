import { describe, it, expect } from 'vitest'
import { buildAnnotatedFiles } from '../lib/render.ts'
import { toSideBySide } from '../lib/sidebyside.ts'
import type { SideBySideCodeRow, SideBySideNoteRow } from '../lib/sidebyside.ts'

const REPLACEMENT = `diff --git a/src/a.ts b/src/a.ts
--- a/src/a.ts
+++ b/src/a.ts
@@ -10,4 +10,5 @@ export function load()
 const before = 1;
-const gone = 2;
-const alsoGone = 3;
+const added = 2;
+const alsoAdded = 3;
+const third = 4;
 const after = 5;
`

const CREATION = `diff --git a/new.txt b/new.txt
new file mode 100644
--- /dev/null
+++ b/new.txt
@@ -0,0 +1,2 @@
+hello
+world
`

const codeRows = (rows: unknown[]) => rows.filter((r) => (r as { kind: string }).kind === 'code') as SideBySideCodeRow[]

describe('toSideBySide', () => {
  const [file] = toSideBySide(buildAnnotatedFiles(REPLACEMENT)[0]!)

  it('puts a context line on both sides at once', () => {
    const first = codeRows(file!.rows)[0]!
    expect(first.left!.text).toBe('const before = 1;')
    expect(first.right!.text).toBe('const before = 1;')
    expect(first.left!.oldNo).toBe(10)
    expect(first.right!.newNo).toBe(10)
  })

  it('pairs each removed line with the added line that replaces it', () => {
    const [, second, third] = codeRows(file!.rows)
    expect(second!.left!.text).toBe('const gone = 2;')
    expect(second!.right!.text).toBe('const added = 2;')
    expect(third!.left!.text).toBe('const alsoGone = 3;')
    expect(third!.right!.text).toBe('const alsoAdded = 3;')
  })

  it('leaves the left cell empty when the change adds more lines than it removes', () => {
    const fourth = codeRows(file!.rows)[3]!
    expect(fourth.left).toBeNull()
    expect(fourth.right!.text).toBe('const third = 4;')
  })

  it('keeps the trailing context aligned on both sides', () => {
    const rows = codeRows(file!.rows)
    const last = rows[rows.length - 1]!
    expect(last.left!.text).toBe('const after = 5;')
    expect(last.right!.text).toBe('const after = 5;')
  })

  it('carries hunk identity so the header can still be rendered', () => {
    expect(file!.n).toBe(4)
    expect(file!.context).toBe('export function load()')
  })
})

describe('toSideBySide on a created file', () => {
  it('leaves the whole left column empty', () => {
    const [hunk] = toSideBySide(buildAnnotatedFiles(CREATION)[0]!)
    const rows = codeRows(hunk!.rows)
    expect(rows).toHaveLength(2)
    expect(rows.every((r) => r.left === null)).toBe(true)
    expect(rows.map((r) => r.right!.text)).toEqual(['hello', 'world'])
  })
})

describe('toSideBySide annotations', () => {
  it('emits a note row right under the row holding the annotated line', () => {
    const files = buildAnnotatedFiles(REPLACEMENT, [
      {
        path: 'src/a.ts',
        intent: '',
        annotations: [{ line: 8, note: 'Replaces the old constant.', severity: 'key' }],
      },
    ])
    const [hunk] = toSideBySide(files[0]!)
    const index = hunk!.rows.findIndex((r) => r.kind === 'note')
    const note = hunk!.rows[index] as SideBySideNoteRow

    expect(note.note.note).toBe('Replaces the old constant.')
    expect(note.side).toBe('right')
    const previous = hunk!.rows[index - 1] as SideBySideCodeRow
    expect(previous.right!.n).toBe(8)
  })

  it('marks a note anchored on a removed line as belonging to the left side', () => {
    const files = buildAnnotatedFiles(REPLACEMENT, [
      {
        path: 'src/a.ts',
        intent: '',
        annotations: [{ line: 6, note: 'This constant is gone.', severity: 'warning' }],
      },
    ])
    const [hunk] = toSideBySide(files[0]!)
    const note = hunk!.rows.find((r) => r.kind === 'note') as SideBySideNoteRow
    expect(note.side).toBe('left')
  })

  it('emits a single spanning note when the annotated line is shared context', () => {
    const files = buildAnnotatedFiles(REPLACEMENT, [
      {
        path: 'src/a.ts',
        intent: '',
        annotations: [{ line: 11, note: 'Unchanged, kept for context.' }],
      },
    ])
    const [hunk] = toSideBySide(files[0]!)
    const notes = hunk!.rows.filter((r) => r.kind === 'note') as SideBySideNoteRow[]
    expect(notes).toHaveLength(1)
    expect(notes[0]!.side).toBe('both')
  })

  it('keeps a note anchored on the hunk header on the hunk itself', () => {
    const files = buildAnnotatedFiles(REPLACEMENT, [
      {
        path: 'src/a.ts',
        intent: '',
        annotations: [{ line: 4, note: 'This whole block is rewritten.' }],
      },
    ])
    const [hunk] = toSideBySide(files[0]!)
    expect(hunk!.noteAfter!.note).toBe('This whole block is rewritten.')
    expect(hunk!.rows.some((r) => r.kind === 'note')).toBe(false)
  })
})
