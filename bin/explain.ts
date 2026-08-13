#!/usr/bin/env node
/**
 * Detached worker: turns one finished Claude Code turn into an explanation.
 *
 *   pending baseline tree  ──┐
 *                            ├─> git diff ──> agy (Gemini) ──> store ──> UI
 *   snapshot at stop time  ──┘
 *
 * Runs outside the turn, so latency here costs the user nothing. Every failure
 * is recorded on the turn itself rather than swallowed, so the page can show
 * "explication indisponible" instead of spinning forever.
 */

import { readFileSync, rmSync } from 'node:fs'
import { diffStat, diffTrees, isGitRepo, repoInfo, snapshotTree } from '../lib/git.ts'
import { appendTurn, patchTurn, readSession, takePending, upsertSession } from '../lib/store.ts'
import { isProjectEnabled } from '../lib/config.ts'
import { buildExplanationPrompt } from '../lib/prompt.ts'
import { explanationSchema } from '../lib/schema.ts'
import { runAgy } from '../lib/agy.ts'
import { log } from '../lib/log.ts'
import type { Explanation } from '../lib/types.ts'

interface Job {
  sessionId: string
  cwd: string
  assistantMessage: string
  promptId: string | null
}

const jobPath = process.argv[2]

async function main(): Promise<void> {
  if (!jobPath) return
  const job = JSON.parse(readFileSync(jobPath, 'utf8')) as Job
  rmSync(jobPath, { force: true })

  const { sessionId, cwd, assistantMessage } = job
  if (!isGitRepo(cwd)) return

  const info = repoInfo(cwd)

  // The scope may have changed between the prompt and now.
  if (!isProjectEnabled(info.root)) return

  const session = readSession(sessionId)
  const pending = takePending(sessionId)

  // Without a prompt-time snapshot (session resumed mid-turn, hooks installed
  // between prompt and stop), fall back to where the previous turn ended.
  const baseline = pending?.baselineTree || session?.lastTree
  if (!baseline) {
    log('explain', 'no baseline, recording anchor only', { sessionId })
    upsertSession(sessionId, { lastTree: snapshotTree(cwd), project: info.project })
    return
  }

  const endTree = snapshotTree(cwd)
  const diff = diffTrees(cwd, baseline, endTree)

  upsertSession(sessionId, {
    lastTree: endTree,
    project: info.project,
    branch: info.branch,
    cwd: info.root,
  })

  // A turn that changed nothing (a question, a read-only investigation) is not
  // worth a card, and not worth a Gemini call.
  if (!diff.trim()) {
    log('explain', 'empty diff, skipped', { sessionId })
    return
  }

  const stat = diffStat(cwd, baseline, endTree)
  const turn = appendTurn(sessionId, {
    status: 'pending',
    userPrompt: pending?.userPrompt || '',
    assistantMessage,
    diff,
    stat,
    branch: info.branch,
    baselineTree: baseline,
    endTree,
  })

  const isFirstTurn = !session?.agyConversationId

  const { text: prompt, truncated, omittedLines } = buildExplanationPrompt({
    userPrompt: pending?.userPrompt,
    assistantMessage,
    diff,
    project: info.project,
    branch: info.branch,
    isFirstTurn,
  })

  try {
    const result = await runAgy<Explanation>({
      prompt,
      cwd: info.root,
      conversationId: session?.agyConversationId,
      schema: explanationSchema,
      timeoutSeconds: 300,
    })

    if (result.conversationId) {
      upsertSession(sessionId, { agyConversationId: result.conversationId })
    }

    if (!result.structured) throw new Error('agy returned no structured output')

    patchTurn(sessionId, turn.index, {
      status: 'done',
      explanation: result.structured,
      truncated,
      omittedLines,
      explainedAt: new Date().toISOString(),
      usage: result.usage,
      durationSeconds: result.durationSeconds,
    })

    log('explain', 'done', {
      sessionId,
      turn: turn.index,
      files: stat.length,
      seconds: result.durationSeconds,
    })
  } catch (err) {
    const message = String((err as Error)?.message || err)
    patchTurn(sessionId, turn.index, { status: 'error', error: message })
    log('explain', 'agy failed', { sessionId, turn: turn.index, error: message })
  }
}

main().catch((err) => {
  log('explain', 'worker crashed', { error: String((err as Error)?.stack || err) })
  process.exit(0)
})
