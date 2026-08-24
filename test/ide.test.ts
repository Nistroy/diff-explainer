import { describe, it, expect } from 'vitest'
import { IDE_TARGETS, ideFileUrl } from '../lib/ide.ts'

describe('ideFileUrl', () => {
  it('builds an absolute file URL under the repository root', () => {
    expect(ideFileUrl('/home/me/proj', 'src/api.ts', 'vscode')).toBe(
      'vscode://file/home/me/proj/src/api.ts',
    )
  })

  it('defaults to the Antigravity scheme', () => {
    expect(ideFileUrl('/home/me/proj', 'a.ts')).toBe('antigravity://file/home/me/proj/a.ts')
  })

  it('appends a line number when one is given', () => {
    expect(ideFileUrl('/home/me/proj', 'a.ts', 'vscode', 42)).toBe(
      'vscode://file/home/me/proj/a.ts:42',
    )
  })

  it('percent-encodes segments so spaces and accents survive', () => {
    expect(ideFileUrl('/home/me/mon projet', 'src/été.ts', 'vscode')).toBe(
      'vscode://file/home/me/mon%20projet/src/%C3%A9t%C3%A9.ts',
    )
  })

  it('refuses a path that escapes the repository root', () => {
    expect(ideFileUrl('/home/me/proj', '../../etc/passwd')).toBeNull()
    expect(ideFileUrl('/home/me/proj', '/etc/passwd')).toBeNull()
  })

  it('refuses to build anything without a root or a path', () => {
    expect(ideFileUrl('', 'a.ts')).toBeNull()
    expect(ideFileUrl('/home/me/proj', '')).toBeNull()
    expect(ideFileUrl('/home/me/proj', null)).toBeNull()
  })

  it('falls back to the default scheme rather than emitting an unknown one', () => {
    expect(ideFileUrl('/home/me/proj', 'a.ts', 'javascript')).toBe(
      'antigravity://file/home/me/proj/a.ts',
    )
  })

  it('offers every target with a label the UI can show', () => {
    expect(IDE_TARGETS.map((t) => t.id)).toContain('vscode')
    expect(IDE_TARGETS.every((t) => t.id && t.label)).toBe(true)
  })
})
