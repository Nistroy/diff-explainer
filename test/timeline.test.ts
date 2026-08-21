import { describe, it, expect } from 'vitest'
import { formatTimeline, formatDuration } from '../lib/timeline.ts'
import type { ToolAction } from '../lib/transcript.ts'

const action = (over: Partial<ToolAction> = {}): ToolAction => ({
  id: 't1',
  tool: 'Bash',
  input: { command: 'pnpm test' },
  result: 'PASS 12 tests',
  settled: true,
  resultTruncated: false,
  isError: false,
  at: '2026-08-21T11:00:00.000Z',
  durationMs: 900,
  sidechain: false,
  ...over,
})

describe('formatTimeline', () => {
  it('lists what ran, with its outcome', () => {
    const text = formatTimeline([action()])

    expect(text).toContain('pnpm test')
    expect(text).toContain('PASS 12 tests')
  })

  it('makes a failure impossible to miss — the diff cannot show it', () => {
    const text = formatTimeline([
      action({ isError: true, result: 'error TS2345: type mismatch', input: { command: 'pnpm typecheck' } }),
    ])

    expect(text).toContain('ÉCHEC')
    expect(text).toContain('error TS2345')
  })

  it('keeps a failing result even when the budget is tight', () => {
    const noise = Array.from({ length: 40 }, (_, i) =>
      action({ id: `n${i}`, input: { command: `echo ${i}` }, result: 'x'.repeat(400) }),
    )
    const text = formatTimeline([...noise, action({ id: 'boom', isError: true, result: 'BOOM cassé' })], {
      maxChars: 1500,
    })

    expect(text).toContain('BOOM cassé')
  })

  it('does not repeat a file it merely read back into the prompt', () => {
    const text = formatTimeline([
      action({ tool: 'Read', input: { file_path: '/repo/a.ts' }, result: 'const a = 1'.repeat(50) }),
    ])

    expect(text).toContain('/repo/a.ts')
    expect(text).not.toContain('const a = 1')
  })

  it('says how many steps it left out instead of silently dropping them', () => {
    const many = Array.from({ length: 60 }, (_, i) =>
      action({ id: `n${i}`, input: { command: `step ${i}` }, result: 'y'.repeat(300) }),
    )

    const text = formatTimeline(many, { maxChars: 800 })

    expect(text).toMatch(/étapes? non détaillées?/)
  })

  it('attributes a step to the subagent that ran it', () => {
    const text = formatTimeline([action({ sidechain: true, agentType: 'Explore' })])

    expect(text).toContain('Explore')
  })

  it('returns nothing at all when the turn ran no tool', () => {
    expect(formatTimeline([])).toBe('')
  })
})

describe('formatDuration', () => {
  it('uses milliseconds below a second', () => expect(formatDuration(870)).toBe('870 ms'))
  it('uses seconds, French-decimal, above', () => expect(formatDuration(4500)).toBe('4,5 s'))
  it('switches to minutes for a long wait', () => expect(formatDuration(185_000)).toBe('3 min 5 s'))
  it('says nothing when the duration is unknown', () => expect(formatDuration(null)).toBe(''))
})
