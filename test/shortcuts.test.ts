import { describe, it, expect } from 'vitest'
import { SHORTCUTS, resolveShortcut } from '../lib/shortcuts.ts'

describe('resolveShortcut', () => {
  it('maps every documented key to its action', () => {
    expect(resolveShortcut({ key: 'k' })).toBe('file-next')
    expect(resolveShortcut({ key: 'j' })).toBe('file-prev')
    expect(resolveShortcut({ key: 'p' })).toBe('note-next')
    expect(resolveShortcut({ key: 'n' })).toBe('note-prev')
    expect(resolveShortcut({ key: 'l' })).toBe('turn-next')
    expect(resolveShortcut({ key: 'h' })).toBe('turn-prev')
    expect(resolveShortcut({ key: 't' })).toBe('tab-toggle')
    expect(resolveShortcut({ key: 's' })).toBe('toggle-mode')
    expect(resolveShortcut({ key: 'c' })).toBe('toggle-chat')
    expect(resolveShortcut({ key: '/' })).toBe('focus-chat')
    expect(resolveShortcut({ key: '?' })).toBe('help')
    expect(resolveShortcut({ key: 'Escape' })).toBe('escape')
  })

  it('ignores a key nothing is bound to', () => {
    expect(resolveShortcut({ key: 'z' })).toBeNull()
    expect(resolveShortcut({ key: 'F5' })).toBeNull()
  })

  it('binds nothing that needs Shift or AltGr on an AZERTY keyboard', () => {
    const letters = SHORTCUTS.flatMap((s) => s.keys).filter((k) => k.length === 1)
    expect(letters.every((k) => /[a-z/?]/.test(k))).toBe(true)
  })

  it('leaves browser and OS combinations alone', () => {
    expect(resolveShortcut({ key: 's', ctrlKey: true })).toBeNull()
    expect(resolveShortcut({ key: 's', metaKey: true })).toBeNull()
    expect(resolveShortcut({ key: 'n', altKey: true })).toBeNull()
  })

  it('stays out of the way while the user is typing', () => {
    for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT']) {
      expect(resolveShortcut({ key: 'j', tagName })).toBeNull()
      expect(resolveShortcut({ key: '/', tagName })).toBeNull()
    }
    expect(resolveShortcut({ key: 'j', isContentEditable: true })).toBeNull()
  })

  it('still lets Escape out of a text field', () => {
    expect(resolveShortcut({ key: 'Escape', tagName: 'TEXTAREA' })).toBe('escape')
    expect(resolveShortcut({ key: 'Escape', isContentEditable: true })).toBe('escape')
  })

  it('fires normally when focus sits on a button', () => {
    expect(resolveShortcut({ key: 'k', tagName: 'BUTTON' })).toBe('file-next')
  })

  it('is case-sensitive, so a capital letter is not a stray trigger', () => {
    expect(resolveShortcut({ key: 'J' })).toBeNull()
  })
})

describe('SHORTCUTS', () => {
  it('documents an action for every key the resolver answers to', () => {
    for (const shortcut of SHORTCUTS) {
      for (const key of shortcut.keys) {
        expect(resolveShortcut({ key })).toBe(shortcut.action)
      }
    }
  })

  it('binds each key exactly once', () => {
    const keys = SHORTCUTS.flatMap((s) => s.keys)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('gives every shortcut a label and a group, so the help panel is complete', () => {
    expect(SHORTCUTS.length).toBeGreaterThan(0)
    expect(SHORTCUTS.every((s) => s.label && s.group && s.keys.length)).toBe(true)
  })
})
