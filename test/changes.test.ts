import { describe, it, expect } from 'vitest'
import { buildAnnotatedFiles } from '../lib/render.ts'
import { fileChanges, noteAnchors } from '../lib/changes.ts'

const DIFF = `diff --git a/src/api.ts b/src/api.ts
--- a/src/api.ts
+++ b/src/api.ts
@@ -1,3 +1,3 @@
 const a = 1;
-const b = 2;
+const b = 3;
 const c = 4;
diff --git a/db/0007.sql b/db/0007.sql
new file mode 100644
--- /dev/null
+++ b/db/0007.sql
@@ -0,0 +1,2 @@
+alter table events enable row level security;
+create policy p on events for select using (true);
diff --git a/old.txt b/old.txt
deleted file mode 100644
--- a/old.txt
+++ /dev/null
@@ -1 +0,0 @@
-gone
`

describe('fileChanges', () => {
  const files = buildAnnotatedFiles(DIFF, [
    {
      path: 'db/0007.sql',
      intent: 'Locks the table down.',
      annotations: [
        { line: 14, note: 'Refuses everything by default.', severity: 'key' },
        { line: 15, note: 'Opens reads back up.' },
      ],
    },
  ])

  it('maps each git status onto its single-letter badge', () => {
    expect(fileChanges(files).map((f) => f.badge)).toEqual(['M', 'A', 'D'])
  })

  it('counts added and removed lines from the diff itself', () => {
    const [api, created, removed] = fileChanges(files)
    expect(api).toMatchObject({ path: 'src/api.ts', added: 1, removed: 1 })
    expect(created).toMatchObject({ path: 'db/0007.sql', added: 2, removed: 0 })
    expect(removed).toMatchObject({ path: 'old.txt', added: 0, removed: 1 })
  })

  it('prefers git numstat over the diff when the diff was truncated', () => {
    const stat = [{ path: 'src/api.ts', added: 40, removed: 12 }]
    const [api, created] = fileChanges(files, stat)
    expect(api).toMatchObject({ added: 40, removed: 12 })
    // Untouched by numstat: the diff remains the source for the rest.
    expect(created).toMatchObject({ added: 2, removed: 0 })
  })

  it('reports how many explanations are attached to each file', () => {
    const counts = fileChanges(files).map((f) => f.annotations)
    expect(counts).toEqual([0, 2, 0])
  })

  it('counts an orphan note, so the sidebar never hides an explanation', () => {
    const withOrphan = buildAnnotatedFiles(DIFF, [
      { path: 'src/api.ts', intent: '', annotations: [{ line: 9999, note: 'Nowhere.' }] },
    ])
    expect(fileChanges(withOrphan)[0]!.annotations).toBe(1)
  })

  it('exposes the file name separately from its directory for the list view', () => {
    const [, created] = fileChanges(files)
    expect(created).toMatchObject({ name: '0007.sql', dir: 'db' })
  })

  it('returns an empty list for a turn that changed nothing', () => {
    expect(fileChanges([])).toEqual([])
  })
})

describe('noteAnchors', () => {
  const annotated = buildAnnotatedFiles(DIFF, [
    {
      path: 'db/0007.sql',
      intent: '',
      annotations: [
        { line: 15, note: 'Second, on the policy.' },
        { line: 14, note: 'First, on the alter.' },
      ],
    },
  ])

  it('lists every anchored note in the order the file reads', () => {
    expect(noteAnchors(annotated[1]!)).toEqual([14, 15])
  })

  it('includes a note anchored on a hunk header, before the lines it covers', () => {
    const onHunk = buildAnnotatedFiles(DIFF, [
      {
        path: 'db/0007.sql',
        intent: '',
        annotations: [
          { line: 15, note: 'On a line.' },
          { line: 13, note: 'On the hunk.' },
        ],
      },
    ])
    expect(noteAnchors(onHunk[1]!)).toEqual([13, 15])
  })

  it('returns nothing for a file the model did not annotate', () => {
    expect(noteAnchors(annotated[0]!)).toEqual([])
  })

  it('ignores orphan notes, which have no line to scroll to', () => {
    const orphaned = buildAnnotatedFiles(DIFF, [
      { path: 'src/api.ts', intent: '', annotations: [{ line: 9999, note: 'Nowhere.' }] },
    ])
    expect(noteAnchors(orphaned[0]!)).toEqual([])
  })
})
