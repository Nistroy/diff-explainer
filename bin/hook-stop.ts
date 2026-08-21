#!/usr/bin/env node
/**
 * Claude Code `Stop` hook.
 *
 * Does the minimum synchronously — hand the payload to a detached worker — so
 * the turn never waits on Gemini. The worker computes the diff and calls agy on
 * its own time; the page updates when the answer lands.
 *
 * Always exits 0.
 */

import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { readStdinJson } from '../lib/hookio.ts'
import { dataRoot, sessionDir } from '../lib/store.ts'
import { log } from '../lib/log.ts'

const here = dirname(fileURLToPath(import.meta.url))

async function main(): Promise<void> {
  const payload = await readStdinJson()
  if (!payload.session_id) return

  // The prompt hook creates the session directory only for projects in scope.
  // Its absence means this repository is not watched — no worker to spawn.
  if (!existsSync(sessionDir(payload.session_id))) return

  const inbox = join(dataRoot(), 'inbox')
  mkdirSync(inbox, { recursive: true })
  const jobPath = join(inbox, `${randomUUID()}.json`)

  writeFileSync(
    jobPath,
    JSON.stringify({
      sessionId: payload.session_id,
      cwd: payload.cwd || process.cwd(),
      assistantMessage: payload.last_assistant_message || '',
      promptId: payload.prompt_id || null,
      transcriptPath: payload.transcript_path || null,
      stopReason: payload.stop_reason || null,
    }),
    'utf8',
  )

  const child = spawn(process.execPath, [join(here, 'explain.ts'), jobPath], {
    detached: true,
    stdio: 'ignore',
    env: process.env,
  })
  child.unref()
}

main()
  .catch((err) => log('hook-stop', 'failed', { error: String(err?.message || err) }))
  .finally(() => process.exit(0))
