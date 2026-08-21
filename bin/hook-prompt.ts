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

import { readStdinJson, readUserPrompt, shortTitle } from '../lib/hookio.ts'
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
  const prompt = readUserPrompt(payload)

  upsertSession(sessionId, {
    cwd: info.root,
    project: info.project,
    branch: info.branch,
    // The first prompt of a session names it in the drawer.
    title: existing?.title || shortTitle(prompt),
  })

  writePending(sessionId, {
    userPrompt: prompt,
    baselineTree,
    cwd: info.root,
    branch: info.branch,
    // Recorded here because `at` is written alongside it: together they bound
    // exactly which slice of the transcript belongs to this turn.
    transcriptPath: payload.transcript_path,
  })
}

main()
  .catch((err) => log('hook-prompt', 'failed', { error: String(err?.message || err) }))
  .finally(() => process.exit(0))
