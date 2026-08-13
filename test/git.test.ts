import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { snapshotTree, diffTrees, repoInfo, isGitRepo } from '../lib/git.ts'

let repo: string

const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' })

beforeAll(() => {
  repo = mkdtempSync(join(tmpdir(), 'de-git-'))
  git('init', '-q', '-b', 'main')
  git('config', 'user.email', 't@t.t')
  git('config', 'user.name', 'tester')
  writeFileSync(join(repo, 'a.txt'), 'base\n')
  git('add', '-A')
  git('commit', '-qm', 'init')
})

afterAll(() => rmSync(repo, { recursive: true, force: true }))

describe('isGitRepo', () => {
  it('detects a repository', () => expect(isGitRepo(repo)).toBe(true))
  it('rejects a plain directory', () => expect(isGitRepo(tmpdir())).toBe(false))
})

describe('snapshotTree and diffTrees', () => {
  it('produces a diff covering tracked edits and brand new untracked files', () => {
    const before = snapshotTree(repo)
    writeFileSync(join(repo, 'a.txt'), 'base\nchanged\n')
    mkdirSync(join(repo, 'sub'), { recursive: true })
    writeFileSync(join(repo, 'sub/b.txt'), 'fresh\n')
    const after = snapshotTree(repo)

    const diff = diffTrees(repo, before, after)
    expect(diff).toContain('a/a.txt')
    expect(diff).toContain('+changed')
    expect(diff).toContain('sub/b.txt')
    expect(diff).toContain('+fresh')
  })

  it('leaves the real index and working tree untouched', () => {
    const statusBefore = git('status', '--porcelain')
    snapshotTree(repo)
    expect(git('status', '--porcelain')).toBe(statusBefore)
  })

  it('is stable when nothing changes between two snapshots', () => {
    const a = snapshotTree(repo)
    const b = snapshotTree(repo)
    expect(a).toBe(b)
    expect(diffTrees(repo, a, b)).toBe('')
  })

  it('honours .gitignore', () => {
    writeFileSync(join(repo, '.gitignore'), 'ignored.txt\n')
    git('add', '-A')
    git('commit', '-qm', 'ignore')
    const before = snapshotTree(repo)
    writeFileSync(join(repo, 'ignored.txt'), 'noise\n')
    expect(diffTrees(repo, before, snapshotTree(repo))).toBe('')
  })
})

describe('repoInfo', () => {
  it('reports branch, head and project name', () => {
    const info = repoInfo(repo)
    expect(info.branch).toBe('main')
    expect(info.head).toMatch(/^[0-9a-f]{40}$/)
    expect(info.project).toBe(repo.split('/').pop())
  })
})
