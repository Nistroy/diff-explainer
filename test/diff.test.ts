import { describe, it, expect } from 'vitest'
import { numberDiff, parseDiff, capDiff } from '../lib/diff.ts'

const SAMPLE = `diff --git a/src/a.sql b/src/a.sql
index 1111111..2222222 100644
--- a/src/a.sql
+++ b/src/a.sql
@@ -1,3 +1,4 @@ create policy
 select 1;
-drop table old;
+alter table t enable row level security;
+create index on t (id);
 commit;
diff --git a/new.txt b/new.txt
new file mode 100644
index 0000000..3333333
--- /dev/null
+++ b/new.txt
@@ -0,0 +1 @@
+hello
`

describe('numberDiff', () => {
  it('prefixes every raw line with a stable 1-based number', () => {
    expect(numberDiff('a\nb\nc')).toBe('1| a\n2| b\n3| c')
  })

  it('keeps numbering aligned with parseDiff line refs', () => {
    const numbered = numberDiff(SAMPLE).split('\n')
    const [file] = parseDiff(SAMPLE)
    const addLine = file!.hunks[0]!.lines.find((l) => l.type === 'add')!
    expect(numbered[addLine.n - 1]).toBe(
      `${addLine.n}| +alter table t enable row level security;`,
    )
  })
})

describe('parseDiff', () => {
  const files = parseDiff(SAMPLE)

  it('splits into one entry per file', () => {
    expect(files).toHaveLength(2)
    expect(files[0]!.path).toBe('src/a.sql')
    expect(files[1]!.path).toBe('new.txt')
  })

  it('flags added files', () => {
    expect(files[0]!.status).toBe('modified')
    expect(files[1]!.status).toBe('added')
  })

  it('classifies each line and tracks both side line numbers', () => {
    const lines = files[0]!.hunks[0]!.lines
    expect(lines.map((l) => l.type)).toEqual(['ctx', 'del', 'add', 'add', 'ctx'])
    expect(lines[0]).toMatchObject({ type: 'ctx', oldNo: 1, newNo: 1, text: 'select 1;' })
    expect(lines[1]).toMatchObject({ type: 'del', oldNo: 2, newNo: null })
    expect(lines[2]).toMatchObject({ type: 'add', oldNo: null, newNo: 2 })
    expect(lines[4]).toMatchObject({ type: 'ctx', oldNo: 3, newNo: 4 })
  })

  it('exposes the hunk header context so the UI can label the section', () => {
    expect(files[0]!.hunks[0]!.context).toBe('create policy')
  })

  it('gives every rendered line the same global ref used by numberDiff', () => {
    const all = files.flatMap((f) => f.hunks.flatMap((h) => h.lines))
    expect(all.every((l) => Number.isInteger(l.n) && l.n > 0)).toBe(true)
    expect(new Set(all.map((l) => l.n)).size).toBe(all.length)
  })

  it('handles a deleted file, taking the path from the old side', () => {
    const [f] = parseDiff(`diff --git a/gone.txt b/gone.txt
deleted file mode 100644
index 4444444..0000000
--- a/gone.txt
+++ /dev/null
@@ -1 +0,0 @@
-bye
`)
    expect(f!.status).toBe('deleted')
    expect(f!.path).toBe('gone.txt')
  })

  it('handles binary files without throwing', () => {
    const [f] = parseDiff(`diff --git a/img.png b/img.png
index 5555555..6666666 100644
Binary files a/img.png and b/img.png differ
`)
    expect(f!.path).toBe('img.png')
    expect(f!.binary).toBe(true)
    expect(f!.hunks).toEqual([])
  })

  it('returns an empty list for an empty diff', () => {
    expect(parseDiff('')).toEqual([])
  })
})

describe('capDiff', () => {
  it('returns the diff untouched when under the limit', () => {
    const r = capDiff(SAMPLE, { maxLines: 1000 })
    expect(r.text).toBe(SAMPLE)
    expect(r.truncated).toBe(false)
  })

  it('truncates oversized diffs and reports it', () => {
    const big = Array.from({ length: 500 }, (_, i) => `+line ${i}`).join('\n')
    const r = capDiff(`diff --git a/b b/b\n@@ -0,0 +1,500 @@\n${big}`, { maxLines: 50 })
    expect(r.truncated).toBe(true)
    expect(r.text.split('\n').length).toBeLessThanOrEqual(51)
    expect(r.omittedLines).toBeGreaterThan(0)
  })
})
