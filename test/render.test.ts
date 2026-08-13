import { describe, it, expect } from 'vitest'
import { buildAnnotatedFiles, splitGlossaryTerms, totals } from '../lib/render.ts'
import type { ExplanationFile } from '../lib/types.ts'

const DIFF = `diff --git a/schema.sql b/schema.sql
--- a/schema.sql
+++ b/schema.sql
@@ -1,3 +1,7 @@
 create table events (id uuid);
+alter table events enable row level security;
+create policy p on events
+  for select using (auth.uid() = owner);
 commit;
`

describe('buildAnnotatedFiles', () => {
  const explanationFiles: ExplanationFile[] = [
    {
      path: 'schema.sql',
      intent: 'Sécurise la table.',
      annotations: [
        { line: 6, note: 'Active la sécurité ligne à ligne.', severity: 'key' },
        { line: 7, through: 8, note: 'Limite la lecture au propriétaire.', severity: 'key' },
      ],
    },
  ]

  const files = buildAnnotatedFiles(DIFF, explanationFiles)

  it('carries the model intent onto the parsed file', () => {
    expect(files).toHaveLength(1)
    expect(files[0]!.intent).toBe('Sécurise la table.')
  })

  it('renders a single-line note right after the line it explains', () => {
    const target = files[0]!.hunks[0]!.lines.find((l) => l.n === 6)!
    expect(target.noteAfter).toMatchObject({ note: 'Active la sécurité ligne à ligne.' })
    expect(target.highlight).toBe(true)
  })

  it('highlights every line of a span but emits the note only after the last one', () => {
    const lines = files[0]!.hunks[0]!.lines
    expect(lines.find((l) => l.n === 7)!.highlight).toBe(true)
    expect(lines.find((l) => l.n === 7)!.noteAfter).toBeUndefined()
    expect(lines.find((l) => l.n === 8)!.highlight).toBe(true)
    expect(lines.find((l) => l.n === 8)!.noteAfter!.note).toBe('Limite la lecture au propriétaire.')
  })

  it('leaves unannotated lines untouched', () => {
    const ctx = files[0]!.hunks[0]!.lines.find((l) => l.type === 'ctx')!
    expect(ctx.highlight).toBeFalsy()
    expect(ctx.noteAfter).toBeUndefined()
  })

  it('keeps files that the model did not describe', () => {
    const files2 = buildAnnotatedFiles(DIFF, [])
    expect(files2).toHaveLength(1)
    expect(files2[0]!.intent).toBe('')
  })

  it('drops annotations pointing outside the diff instead of throwing', () => {
    const files2 = buildAnnotatedFiles(DIFF, [
      { path: 'schema.sql', intent: '', annotations: [{ line: 9999, note: 'nope' }] },
    ])
    const all = files2[0]!.hunks.flatMap((h) => h.lines)
    expect(all.some((l) => l.noteAfter)).toBe(false)
    expect(files2[0]!.orphanNotes).toHaveLength(1)
  })

  it('matches the model file to the diff even when it uses a leading prefix', () => {
    const files2 = buildAnnotatedFiles(DIFF, [
      { path: 'b/schema.sql', intent: 'via prefix', annotations: [] },
    ])
    expect(files2[0]!.intent).toBe('via prefix')
  })
})

describe('splitGlossaryTerms', () => {
  const glossary = [
    { term: 'RLS', plain: 'Filtrage par ligne.' },
    { term: 'row level security', plain: 'Idem, en toutes lettres.' },
  ]

  it('returns a single text segment when no term appears', () => {
    expect(splitGlossaryTerms('Rien de special ici.', glossary)).toEqual([
      { type: 'text', text: 'Rien de special ici.' },
    ])
  })

  it('wraps a matched term and keeps the surrounding text', () => {
    expect(splitGlossaryTerms('On active RLS sur la table.', glossary)).toEqual([
      { type: 'text', text: 'On active ' },
      { type: 'term', text: 'RLS', definition: 'Filtrage par ligne.' },
      { type: 'text', text: ' sur la table.' },
    ])
  })

  it('prefers the longest term when two overlap', () => {
    const parts = splitGlossaryTerms('active row level security ici', glossary)
    expect(parts.find((p) => p.type === 'term')!.text).toBe('row level security')
  })

  it('matches case-insensitively but preserves the original casing', () => {
    expect(splitGlossaryTerms('active rls maintenant', glossary).find((p) => p.type === 'term')).toMatchObject(
      { text: 'rls', definition: 'Filtrage par ligne.' },
    )
  })

  it('only matches whole words', () => {
    const parts = splitGlossaryTerms('le fichier RLSXYZ reste', glossary)
    expect(parts.every((p) => p.type === 'text')).toBe(true)
  })

  it('marks each term only the first time it appears', () => {
    const parts = splitGlossaryTerms('RLS puis encore RLS', glossary)
    expect(parts.filter((p) => p.type === 'term')).toHaveLength(1)
  })

  it('tolerates regex metacharacters in a term', () => {
    const parts = splitGlossaryTerms('appelle auth.uid() ici', [
      { term: 'auth.uid()', plain: 'Identifiant du compte connecté.' },
    ])
    expect(parts.find((p) => p.type === 'term')!.text).toBe('auth.uid()')
  })

  it('handles an empty or missing glossary', () => {
    expect(splitGlossaryTerms('texte', [])).toEqual([{ type: 'text', text: 'texte' }])
    expect(splitGlossaryTerms('texte', undefined)).toEqual([{ type: 'text', text: 'texte' }])
  })
})

describe('totals', () => {
  it('sums a diff stat into header counters', () => {
    expect(
      totals([
        { added: 3, removed: 1 },
        { added: 10, removed: 0 },
      ]),
    ).toEqual({ added: 13, removed: 1, files: 2 })
  })

  it('treats binary entries (null counts) as zero', () => {
    expect(totals([{ added: null, removed: null }])).toEqual({ added: 0, removed: 0, files: 1 })
  })
})
