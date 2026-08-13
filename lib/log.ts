/**
 * Append-only log for the hook and worker processes.
 *
 * Hooks run detached with no visible stdout, so this file is the only place a
 * failure can surface. Logging must never throw: a broken logger must not be
 * what breaks a Claude Code turn.
 */

import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { dataRoot } from './store.ts'

const MAX_BYTES = 2 * 1024 * 1024

export function logPath(): string {
  return join(dataRoot(), 'logs', 'explainer.log')
}

export function log(scope: string, message: string, extra?: unknown): void {
  try {
    mkdirSync(join(dataRoot(), 'logs'), { recursive: true })
    const path = logPath()

    try {
      if (statSync(path).size > MAX_BYTES) renameSync(path, `${path}.1`)
    } catch {
      /* no log file yet */
    }

    const line = [new Date().toISOString(), scope, message, extra ? JSON.stringify(extra) : '']
      .filter(Boolean)
      .join(' | ')

    appendFileSync(path, `${line}\n`, 'utf8')
  } catch {
    /* logging must never break a turn */
  }
}
