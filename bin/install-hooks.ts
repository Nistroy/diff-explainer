#!/usr/bin/env node
/**
 * Registers (or removes) the two hooks in the user's global Claude Code
 * settings, without disturbing anything already configured there.
 *
 *   node bin/install-hooks.ts            install into ~/.claude/settings.json
 *   node bin/install-hooks.ts --project  install into ./.claude/settings.local.json
 *   node bin/install-hooks.ts --uninstall
 *   node bin/install-hooks.ts --dry-run
 *
 * Prefer the global install plus `bin/projects.ts` to pick which repositories
 * are watched; `--project` exists for the case where the scope must live inside
 * the repository itself. It targets settings.local.json — personal, untracked —
 * so a personal tool never lands in a settings file the team shares.
 *
 * The absolute path of the current node binary is baked into the command, so
 * the hooks keep working whatever PATH the shell that launches Claude Code has.
 */

import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

interface HookCommand {
  type: 'command'
  command: string
  timeout?: number
}

interface HookEntry {
  matcher?: string
  hooks: HookCommand[]
}

interface Settings {
  hooks?: Record<string, HookEntry[]>
  [key: string]: unknown
}

const here = dirname(fileURLToPath(import.meta.url))
const args = new Set(process.argv.slice(2))
const dryRun = args.has('--dry-run')
const uninstall = args.has('--uninstall')

const settingsPath = args.has('--project')
  ? resolve(process.cwd(), '.claude/settings.local.json')
  : join(homedir(), '.claude', 'settings.json')

/** Our entries are recognised by the script path they invoke. */
const MARKER = 'diff-explainer'

const EVENTS: Record<string, string> = {
  UserPromptSubmit: join(here, 'hook-prompt.ts'),
  Stop: join(here, 'hook-stop.ts'),
}

function readSettings(): Settings {
  if (!existsSync(settingsPath)) return {}
  try {
    return JSON.parse(readFileSync(settingsPath, 'utf8')) as Settings
  } catch (err) {
    console.error(
      `Refusing to touch ${settingsPath}: it is not valid JSON (${(err as Error).message}).`,
    )
    process.exit(1)
  }
}

const isOurs = (entry: HookEntry) => JSON.stringify(entry).includes(MARKER)

function build(): Settings {
  const settings = readSettings()
  settings.hooks ||= {}

  for (const [event, script] of Object.entries(EVENTS)) {
    const existing = Array.isArray(settings.hooks[event]) ? settings.hooks[event] : []
    const foreign = existing.filter((e) => !isOurs(e))

    if (uninstall) {
      if (foreign.length) settings.hooks[event] = foreign
      else delete settings.hooks[event]
      continue
    }

    settings.hooks[event] = [
      ...foreign,
      { hooks: [{ type: 'command', command: `${process.execPath} ${script}`, timeout: 20 }] },
    ]
  }

  if (uninstall && Object.keys(settings.hooks).length === 0) delete settings.hooks
  return settings
}

const next = build()

if (dryRun) {
  console.log(`Would write ${settingsPath}:\n`)
  console.log(JSON.stringify(next.hooks ?? {}, null, 2))
  process.exit(0)
}

mkdirSync(dirname(settingsPath), { recursive: true })
if (existsSync(settingsPath)) copyFileSync(settingsPath, `${settingsPath}.diff-explainer-backup`)

const tmp = `${settingsPath}.tmp`
writeFileSync(tmp, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
renameSync(tmp, settingsPath)

console.log(
  uninstall
    ? `Hooks removed from ${settingsPath}`
    : `Hooks installed in ${settingsPath}\n  UserPromptSubmit -> ${EVENTS.UserPromptSubmit}\n  Stop             -> ${EVENTS.Stop}`,
)
console.log('Restart Claude Code (or run /hooks) for the change to take effect.')
