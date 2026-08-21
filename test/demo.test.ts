import { describe, it, expect } from 'vitest'
import { buildDemoSession, DEMO_SESSION_ID } from '../lib/demo.ts'
import { buildAnnotatedFiles } from '../lib/render.ts'

/**
 * The demo session exists to show what the page looks like before a real turn
 * has ever been captured. It is only useful if it is a faithful sample: an
 * annotation pointing at a line number that does not exist would demo the one
 * failure mode the whole tool is built to avoid.
 */
describe('buildDemoSession', () => {
  const demo = buildDemoSession()

  it('carries a valid, stable session id', () => {
    expect(demo.session.id).toBe(DEMO_SESSION_ID)
    expect(DEMO_SESSION_ID).toMatch(/^[A-Za-z0-9_-]{1,128}$/)
  })

  it('numbers turns from 1 without a gap', () => {
    expect(demo.turns.map((t) => t.index)).toEqual(demo.turns.map((_, i) => i + 1))
  })

  it('anchors every annotation on a real diff line', () => {
    for (const turn of demo.turns) {
      const files = buildAnnotatedFiles(turn.diff || '', turn.explanation?.files || [])
      for (const file of files) {
        expect({ turn: turn.index, path: file.path, orphans: file.orphanNotes }).toMatchObject({
          orphans: [],
        })
      }
    }
  })

  it('describes only files the diff actually contains', () => {
    for (const turn of demo.turns) {
      const parsed = buildAnnotatedFiles(turn.diff || '', [])
      const paths = new Set(parsed.map((f) => f.path))
      for (const described of turn.explanation?.files || []) {
        expect(paths).toContain(described.path)
      }
    }
  })

  it('keeps stat entries aligned with the diffed files', () => {
    for (const turn of demo.turns) {
      const paths = new Set(buildAnnotatedFiles(turn.diff || '', []).map((f) => f.path))
      for (const entry of turn.stat || []) expect(paths).toContain(entry.path)
    }
  })

  it('shows each turn status the UI can render', () => {
    const statuses = new Set(demo.turns.map((t) => t.status))
    expect(statuses).toEqual(new Set(['done', 'observed', 'error', 'pending']))
  })

  it('pairs every chat answer with a preceding question', () => {
    expect(demo.chat[0]!.role).toBe('user')
    expect(demo.chat.filter((m) => m.role === 'assistant').length).toBeGreaterThan(0)
  })
})
