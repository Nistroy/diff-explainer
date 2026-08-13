#!/usr/bin/env node
/**
 * Claude Code `UserPromptSubmit` hook.
 *
 * Records what was asked and snapshots the working tree, so the `Stop` hook can
 * diff against it and obtain exactly what this one turn changed.
 *
 * Prints nothing: on this event any stdout is injected into Claude's context.
 * Always exits 0 — an explanation tool must never block a prompt.
 */

import { readStdinJson, shortTitle } from '../lib/hookio.ts'
import { isGitRepo, repoInfo, snapshotTree } from '../lib/git.ts'
import { readSession, upsertSession, writePending } from '../lib/store.ts'
import { isProjectEnabled } from '../lib/config.ts'
import { log } from '../lib/log.ts'

async function main(): Promise<void> {
  const payload = await readStdinJson()
  const sessionId = payload.session_id
  const cwd = payload.cwd || process.cwd()

  if (!sessionId) return
  if (!isGitRepo(cwd)) return

  const info = repoInfo(cwd)

  // Out of scope: leave no trace, and skip the snapshot entirely.
  if (!isProjectEnabled(info.root)) return

  const baselineTree = snapshotTree(cwd)
  const existing = readSession(sessionId)

  upsertSession(sessionId, {
    cwd: info.root,
    project: info.project,
    branch: info.branch,
    // The first prompt of a session names it in the drawer.
    title: existing?.title || shortTitle(payload.prompt),
  })

  writePending(sessionId, {
    userPrompt: payload.prompt || '',
    baselineTree,
    cwd: info.root,
    branch: info.branch,
  })
}

main()
  .catch((err) => log('hook-prompt', 'failed', { error: String(err?.message || err) }))
  .finally(() => process.exit(0))
