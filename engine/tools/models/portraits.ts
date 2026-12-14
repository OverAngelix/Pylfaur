// Fabrique les portraits des héros (écran « Mon héros ») avec Blender, sans ouvrir son interface, à partir des modèles du jeu.
//   npm run portraits              crée les portraits manquants
//   npm run portraits -- sword     refait ceux-là (écrase)
//   npm run portraits -- --all     les refait tous ; --draft : rendu rapide pour régler la pose
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { blenderPath, OUTPUT_DIR as MODELS_DIR } from './generate.ts'

export const PORTRAITS_DIR = fileURLToPath(new URL('../../../client/public/portraits', import.meta.url))
export const PORTRAIT_HEROES = ['sword', 'archer', 'mage'] as const
const SCRIPT = fileURLToPath(new URL('./portraits.py', import.meta.url))

export type PortraitRunner = (models: string, output: string, samples: number, heroes: string[]) => void

const runBlender: PortraitRunner = (models, output, samples, heroes) => {
  const result = spawnSync(
    blenderPath(),
    ['--background', '--factory-startup', '--python-exit-code', '1', '--python', SCRIPT, '--', models, output, String(samples), ...heroes],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  )
  if (result.error) throw new Error(`Blender introuvable (${result.error.message}). Installe-le ou indique son chemin avec BLENDER=…`)
  if (result.status !== 0) throw new Error(`Blender a échoué :\n${result.stdout.slice(-3000)}\n${result.stderr.slice(-3000)}`)
}

export function generatePortraits(args: readonly string[], output = PORTRAITS_DIR, models = MODELS_DIR, run: PortraitRunner = runBlender): string[] {
  const all = args.includes('--all')
  const draft = args.includes('--draft')
  const wanted = args.filter((a) => !a.startsWith('--'))
  const unknown = wanted.filter((h) => !(PORTRAIT_HEROES as readonly string[]).includes(h))
  if (unknown.length > 0) throw new Error(`Héros inconnu : ${unknown.join(', ')}. Héros connus : ${PORTRAIT_HEROES.join(', ')}`)
  const heroes = PORTRAIT_HEROES.filter((h) => all || wanted.includes(h) || (wanted.length === 0 && !draft && !existsSync(join(output, `${h}.webp`))))
  const todo = draft && wanted.length === 0 ? [...PORTRAIT_HEROES] : heroes
  if (todo.length > 0) {
    mkdirSync(output, { recursive: true })
    run(models, output, draft ? 8 : 64, todo)
  }
  return todo
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const written = generatePortraits(process.argv.slice(2))
    console.log(written.length > 0 ? `Portraits écrits dans ${PORTRAITS_DIR} : ${written.join(', ')}` : 'Aucun portrait à créer.')
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
