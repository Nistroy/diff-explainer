/**
 * Which repositories the hooks are allowed to explain.
 *
 * The hooks are installed once, globally, but most people only want a couple of
 * projects narrated. Rather than duplicating hook entries in every repo's
 * settings, the scope lives here and the hooks bail out early on a project that
 * is not in scope.
 *
 * No config file means "everywhere", so an install keeps working untouched.
 */

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { dataRoot } from './store.ts'

export type ScopeMode = 'all' | 'allowlist' | 'denylist'

export interface Config {
  mode: ScopeMode
  /** Absolute repository roots. Subdirectories of an entry count as matches. */
  projects: string[]
}

const DEFAULT: Config = { mode: 'all', projects: [] }

export function configPath(): string {
  return join(dataRoot(), 'config.json')
}

/** Normalises a path so comparisons ignore trailing slashes and `..` segments. */
function normalise(path: string): string {
  return resolve(path).replace(new RegExp(`${sep}+$`), '')
}

export function readConfig(): Config {
  try {
    const raw = JSON.parse(readFileSync(configPath(), 'utf8')) as Partial<Config>
    const mode: ScopeMode =
      raw.mode === 'allowlist' || raw.mode === 'denylist' || raw.mode === 'all' ? raw.mode : 'all'
    return { mode, projects: Array.isArray(raw.projects) ? raw.projects.map(normalise) : [] }
  } catch {
    // Missing or corrupted: never let a bad config silence the tool.
    return { ...DEFAULT }
  }
}

export function writeConfig(config: Config): Config {
  const next: Config = { mode: config.mode, projects: config.projects.map(normalise) }
  mkdirSync(dataRoot(), { recursive: true })
  const path = configPath()
  const tmp = `${path}.${process.pid}.tmp`
  writeFileSync(tmp, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
  renameSync(tmp, path)
  return next
}

/** True when `root` is the listed path itself, or lives inside it. */
function matches(root: string, entry: string): boolean {
  const a = normalise(root)
  const b = normalise(entry)
  return a === b || a.startsWith(b + sep)
}

/** Whether the hooks should record anything for this repository. */
export function isProjectEnabled(repoRoot: string, config: Config = readConfig()): boolean {
  if (config.mode === 'all') return true
  const listed = config.projects.some((entry) => matches(repoRoot, entry))
  return config.mode === 'allowlist' ? listed : !listed
}

/** Adds a project, switching to allowlist mode on the first call. */
export function addProject(path: string): Config {
  const config = readConfig()
  const entry = normalise(path)
  const mode: ScopeMode = config.mode === 'all' ? 'allowlist' : config.mode
  const projects = config.projects.includes(entry) ? config.projects : [...config.projects, entry]
  return writeConfig({ mode, projects })
}

export function removeProject(path: string): Config {
  const config = readConfig()
  const entry = normalise(path)
  return writeConfig({ ...config, projects: config.projects.filter((p) => p !== entry) })
}

/** Back to watching every repository. */
export function enableEverywhere(): Config {
  return writeConfig({ mode: 'all', projects: readConfig().projects })
}
