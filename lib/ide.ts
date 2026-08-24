/**
 * Deep links that hand a file of the diff back to the editor.
 *
 * Deliberately dependency-free — no `node:path` — because the Nuxt client
 * bundles this module alongside the diff view. It stays a pure string
 * transformation, which also means the traversal guard below is testable.
 *
 * Only the URL scheme is used: no local endpoint, no command execution. If the
 * OS has no handler registered for the scheme, the click is simply inert.
 */

export interface IdeTarget {
  id: string
  label: string
}

/**
 * Editors that register a `<scheme>://file/<path>` handler. The shape is the one
 * VS Code documents (`vscode://file/{full path}[:line[:column]]`); its forks
 * inherit it. Antigravity is the project default, per the UI spec.
 */
export const IDE_TARGETS: IdeTarget[] = [
  { id: 'antigravity', label: 'Antigravity' },
  { id: 'vscode', label: 'VS Code' },
  { id: 'vscode-insiders', label: 'VS Code Insiders' },
  { id: 'cursor', label: 'Cursor' },
  { id: 'windsurf', label: 'Windsurf' },
]

export const DEFAULT_IDE = 'antigravity'

/**
 * Resolves `path` against `root`, refusing anything that would land outside it.
 *
 * The path comes from a parsed diff, so it should always be repo-relative — but
 * a malformed diff must not be able to produce a link to `/etc/shadow`.
 */
function resolveInside(root: string, path: string): string[] | null {
  if (path.startsWith('/')) return null

  const segments = root.split('/').filter(Boolean)
  const depth = segments.length

  for (const segment of path.split('/')) {
    if (!segment || segment === '.') continue
    if (segment === '..') {
      if (segments.length <= depth) return null
      segments.pop()
      continue
    }
    segments.push(segment)
  }

  return segments.length > depth ? segments : null
}

/**
 * Builds the editor deep link for one file of the diff, or `null` when the
 * inputs cannot produce a safe absolute path.
 *
 * @param root Absolute repository root — `session.cwd`, written by the prompt hook.
 * @param path Repo-relative path, as `parseDiff` reports it.
 * @param line Optional 1-based line to land on.
 */
export function ideFileUrl(
  root: string | null | undefined,
  path: string | null | undefined,
  target: string = DEFAULT_IDE,
  line?: number,
): string | null {
  if (!root || !path) return null

  const segments = resolveInside(root, path)
  if (!segments) return null

  const scheme = IDE_TARGETS.some((t) => t.id === target) ? target : DEFAULT_IDE
  const url = `${scheme}://file/${segments.map(encodeURIComponent).join('/')}`

  return line && Number.isFinite(line) && line > 0 ? `${url}:${Math.floor(line)}` : url
}
