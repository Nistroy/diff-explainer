#!/usr/bin/env node
/**
 * Chooses which repositories the hooks narrate.
 *
 *   pnpm projects                 show the current scope
 *   pnpm projects add [path]      watch this repository (defaults to cwd)
 *   pnpm projects remove [path]   stop watching it
 *   pnpm projects all             watch every repository again
 *
 * The hooks stay installed globally; only this list decides where they act.
 */

import { execFileSync } from 'node:child_process'
import { addProject, enableEverywhere, readConfig, removeProject } from '../lib/config.ts'

const [command, target] = process.argv.slice(2)

/** Resolves to the repository root, so subdirectories behave predictably. */
function resolveRepo(path: string): string {
  try {
    return execFileSync('git', ['rev-parse', '--show-toplevel'], {
      cwd: path,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
  } catch {
    return path
  }
}

function show(): void {
  const config = readConfig()

  if (config.mode === 'all') {
    console.log('Portée : tous les dépôts git.')
    console.log('\nPour restreindre :  pnpm projects add .')
    return
  }

  const verb = config.mode === 'allowlist' ? 'Uniquement' : 'Partout sauf'
  console.log(`Portée : ${verb} ces dépôts —`)
  if (!config.projects.length) {
    console.log('  (liste vide)')
  } else {
    for (const project of config.projects) console.log(`  ${project}`)
  }
  console.log('\nAjouter :  pnpm projects add <chemin>')
  console.log('Retirer :  pnpm projects remove <chemin>')
  console.log('Partout :  pnpm projects all')
}

switch (command) {
  case undefined:
  case 'list':
    show()
    break

  case 'add': {
    const repo = resolveRepo(target || process.cwd())
    addProject(repo)
    console.log(`Ajouté : ${repo}\n`)
    show()
    break
  }

  case 'remove': {
    const repo = resolveRepo(target || process.cwd())
    removeProject(repo)
    console.log(`Retiré : ${repo}\n`)
    show()
    break
  }

  case 'all':
    enableEverywhere()
    show()
    break

  default:
    console.error(`Commande inconnue : ${command}`)
    console.error('Utiliser : list | add [chemin] | remove [chemin] | all')
    process.exit(1)
}
