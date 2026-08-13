/**
 * Read-only git access used to capture what a single Claude Code turn changed.
 *
 * The turn diff is the difference between two tree snapshots taken at prompt
 * time and at stop time. Snapshots are built through a throwaway index file
 * (`GIT_INDEX_FILE`), which is the only way to hash the working tree — including
 * files git does not track yet — without ever touching the user's real index,
 * stash or working tree.
 */

import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import type { DiffStat } from './types.ts'

function git(cwd: string, args: string[], env: Record<string, string> = {}): string {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 512 * 1024 * 1024,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
}

export function isGitRepo(cwd: string): boolean {
  try {
    return git(cwd, ['rev-parse', '--is-inside-work-tree']).trim() === 'true'
  } catch {
    return false
  }
}

export function repoRoot(cwd: string): string {
  return git(cwd, ['rev-parse', '--show-toplevel']).trim()
}

export interface RepoInfo {
  root: string
  branch: string
  head: string
  project: string
}

export function repoInfo(cwd: string): RepoInfo {
  const root = repoRoot(cwd)
  let branch = ''
  let head = ''
  try {
    branch = git(root, ['rev-parse', '--abbrev-ref', 'HEAD']).trim()
  } catch {
    /* detached or unborn HEAD */
  }
  try {
    head = git(root, ['rev-parse', 'HEAD']).trim()
  } catch {
    /* no commit yet */
  }
  return { root, branch, head, project: basename(root) }
}

/**
 * Hashes the current working tree (tracked edits + untracked files, honouring
 * .gitignore) into a tree object and returns its sha. Purely additive: it only
 * writes loose objects, which git garbage-collects on its own.
 */
export function snapshotTree(cwd: string): string {
  const root = repoRoot(cwd)
  const dir = mkdtempSync(join(tmpdir(), 'diff-explainer-idx-'))
  const indexFile = join(dir, 'index')
  try {
    try {
      git(root, ['read-tree', 'HEAD'], { GIT_INDEX_FILE: indexFile })
    } catch {
      /* unborn HEAD: start from an empty index */
    }
    git(root, ['add', '-A', '.'], { GIT_INDEX_FILE: indexFile })
    return git(root, ['write-tree'], { GIT_INDEX_FILE: indexFile }).trim()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** Unified diff between two tree objects, as produced by `snapshotTree`. */
export function diffTrees(
  cwd: string,
  from: string | undefined,
  to: string | undefined,
  { context = 3 }: { context?: number } = {},
): string {
  if (!from || !to || from === to) return ''
  return git(repoRoot(cwd), [
    'diff',
    `--unified=${context}`,
    '--no-color',
    '--no-ext-diff',
    '--find-renames',
    from,
    to,
  ])
}

/** Compact per-file summary, useful for titles and list views. */
export function diffStat(cwd: string, from: string | undefined, to: string | undefined): DiffStat[] {
  if (!from || !to || from === to) return []
  const out = git(repoRoot(cwd), ['diff', '--numstat', '--find-renames', from, to])
  return out
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [added, removed, path] = line.split('\t')
      return {
        path: path ?? '',
        added: added === '-' ? null : Number(added),
        removed: removed === '-' ? null : Number(removed),
      }
    })
}
