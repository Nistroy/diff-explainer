import { describe, it, expect } from 'vitest'
import { isInterrupted, readUserPrompt, shortTitle } from '../lib/hookio.ts'

describe('readUserPrompt', () => {
  it('reads the field Claude Code actually sends', () => {
    expect(readUserPrompt({ prompt: 'corrige le typage' })).toBe('corrige le typage')
  })

  it('falls back to the field the documentation names', () => {
    expect(readUserPrompt({ user_input: 'corrige le typage' })).toBe('corrige le typage')
  })

  it('strips the IDE context Claude Code injects, keeping only what was asked', () => {
    const raw =
      '<ide_opened_file>The user opened /repo/docs/adr.md in the IDE. This may or may not be related.</ide_opened_file>\nContinue'
    expect(readUserPrompt({ prompt: raw })).toBe('Continue')
  })

  it('strips an IDE selection block', () => {
    const raw = '<ide_selection>const a = 1</ide_selection>\nExplique cette ligne'
    expect(readUserPrompt({ prompt: raw })).toBe('Explique cette ligne')
  })

  it('strips system reminders, which are never the user speaking', () => {
    const raw = 'Lance les tests\n<system-reminder>Remember to be concise.</system-reminder>'
    expect(readUserPrompt({ prompt: raw })).toBe('Lance les tests')
  })

  it('keeps the prompt intact when there is nothing to strip', () => {
    expect(readUserPrompt({ prompt: 'ajoute un index sur events(user_id)' })).toBe(
      'ajoute un index sur events(user_id)',
    )
  })

  it('never returns the injected context alone, even when that is all there was', () => {
    expect(readUserPrompt({ prompt: '<ide_opened_file>/repo/a.ts</ide_opened_file>' })).toBe('')
  })

  it('returns an empty string for an empty payload', () => {
    expect(readUserPrompt({})).toBe('')
  })
})

describe('shortTitle', () => {
  it('titles a session by what was asked, not by the IDE noise around it', () => {
    const raw = '<ide_opened_file>/repo/a.ts</ide_opened_file>\nRefactore le store'
    expect(shortTitle(readUserPrompt({ prompt: raw }))).toBe('Refactore le store')
  })
})

describe('isInterrupted', () => {
  it('detects interrupted stop reasons', () => {
    expect(isInterrupted('interrupted')).toBe(true)
    expect(isInterrupted('user_interrupted')).toBe(true)
    expect(isInterrupted('cancelled')).toBe(true)
    expect(isInterrupted('canceled')).toBe(true)
    expect(isInterrupted('abort')).toBe(true)
    expect(isInterrupted('aborted')).toBe(true)
  })

  it('returns false for normal stop reasons and empty values', () => {
    expect(isInterrupted('end_turn')).toBe(false)
    expect(isInterrupted('stop_sequence')).toBe(false)
    expect(isInterrupted('max_tokens')).toBe(false)
    expect(isInterrupted(null)).toBe(false)
    expect(isInterrupted(undefined)).toBe(false)
    expect(isInterrupted('')).toBe(false)
  })
})
