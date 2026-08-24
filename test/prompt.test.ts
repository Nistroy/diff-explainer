import { describe, it, expect } from 'vitest'
import { buildExplanationPrompt } from '../lib/prompt.ts'

describe('buildExplanationPrompt', () => {
  it('builds prompt for a turn with diff', () => {
    const prompt = buildExplanationPrompt({
      userPrompt: 'Ajoute une variable',
      assistantMessage: 'Variable ajoutée.',
      diff: 'diff --git a/app.ts b/app.ts\n--- a/app.ts\n+++ b/app.ts\n@@ -1 +1,2 @@\n export const a = 1\n+export const b = 2',
      project: 'test-project',
      branch: 'main',
      isFirstTurn: true,
    })

    expect(prompt.text).toContain('## Ce que j\'ai demandé à l\'assistant')
    expect(prompt.text).toContain('Ajoute une variable')
    expect(prompt.text).toContain('## Diff produit par ce tour')
    expect(prompt.text).toContain('export const b = 2')
    expect(prompt.truncated).toBe(false)
  })

  it('builds prompt for a turn without diff', () => {
    const prompt = buildExplanationPrompt({
      userPrompt: 'Comment fonctionne cette fonction ?',
      assistantMessage: 'Cette fonction effectue...',
      diff: '',
      project: 'test-project',
      branch: 'main',
      isFirstTurn: true,
    })

    expect(prompt.text).toContain('## Ce que j\'ai demandé à l\'assistant')
    expect(prompt.text).toContain('Comment fonctionne cette fonction ?')
    expect(prompt.text).toContain('Aucun fichier n\'a été modifié lors de ce tour (diff vide)')
    expect(prompt.text).toContain('le champ "files" doit être un tableau vide []')
    expect(prompt.truncated).toBe(false)
  })
})
