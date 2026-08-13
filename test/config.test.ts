import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  readConfig,
  writeConfig,
  isProjectEnabled,
  addProject,
  removeProject,
  enableEverywhere,
} from '../lib/config.ts'

let home: string

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'de-config-'))
  process.env.DIFF_EXPLAINER_HOME = home
})

afterEach(() => {
  rmSync(home, { recursive: true, force: true })
  delete process.env.DIFF_EXPLAINER_HOME
})

describe('default behaviour', () => {
  it('watches every project when no config exists', () => {
    expect(readConfig().mode).toBe('all')
    expect(isProjectEnabled('/anywhere/at/all')).toBe(true)
  })
})

describe('allowlist mode', () => {
  beforeEach(() => {
    writeConfig({ mode: 'allowlist', projects: ['/repos/app', '/repos/other'] })
  })

  it('enables a listed repository', () => {
    expect(isProjectEnabled('/repos/app')).toBe(true)
  })

  it('enables a directory inside a listed repository', () => {
    expect(isProjectEnabled('/repos/app/packages/core')).toBe(true)
  })

  it('disables anything not listed', () => {
    expect(isProjectEnabled('/repos/secret')).toBe(false)
  })

  it('does not treat a name prefix as a match', () => {
    expect(isProjectEnabled('/repos/app-legacy')).toBe(false)
  })

  it('ignores a trailing slash on either side', () => {
    writeConfig({ mode: 'allowlist', projects: ['/repos/app/'] })
    expect(isProjectEnabled('/repos/app')).toBe(true)
  })
})

describe('denylist mode', () => {
  beforeEach(() => {
    writeConfig({ mode: 'denylist', projects: ['/repos/secret'] })
  })

  it('disables a listed repository and its subdirectories', () => {
    expect(isProjectEnabled('/repos/secret')).toBe(false)
    expect(isProjectEnabled('/repos/secret/sub')).toBe(false)
  })

  it('enables everything else', () => {
    expect(isProjectEnabled('/repos/app')).toBe(true)
  })
})

describe('editing the list', () => {
  it('switches to allowlist mode the first time a project is added', () => {
    addProject('/repos/app')
    const config = readConfig()
    expect(config.mode).toBe('allowlist')
    expect(config.projects).toEqual(['/repos/app'])
  })

  it('does not add the same project twice', () => {
    addProject('/repos/app')
    addProject('/repos/app/')
    expect(readConfig().projects).toEqual(['/repos/app'])
  })

  it('keeps the mode when removing a project', () => {
    addProject('/repos/app')
    addProject('/repos/other')
    removeProject('/repos/app')
    expect(readConfig()).toMatchObject({ mode: 'allowlist', projects: ['/repos/other'] })
  })

  it('restores watching everything', () => {
    addProject('/repos/app')
    enableEverywhere()
    expect(readConfig().mode).toBe('all')
    expect(isProjectEnabled('/repos/secret')).toBe(true)
  })

  it('survives a corrupted config file by falling back to watching everything', () => {
    const { writeFileSync, mkdirSync } = require('node:fs')
    mkdirSync(home, { recursive: true })
    writeFileSync(join(home, 'config.json'), '{ not json', 'utf8')
    expect(readConfig().mode).toBe('all')
    expect(isProjectEnabled('/repos/app')).toBe(true)
  })
})
