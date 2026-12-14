// Fabrique le décor des menus (citadelle de nuit) avec Blender, sans ouvrir son interface.
//   npm run backdrop              crée les images si elles manquent
//   npm run backdrop -- --force   les refait (écrase)
//   npm run backdrop -- --draft   refait vite, en qualité réduite, pour régler la scène
// Écrit client/public/backdrop/citadel-wide.webp et citadel-tall.webp, et les repères des effets animés par le client.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { blenderPath } from './generate.ts'

export const BACKDROP_DIR = fileURLToPath(new URL('../../../client/public/backdrop', import.meta.url))
export const ANCHORS_FILE = fileURLToPath(new URL('../../../client/src/scene/citadel-anchors.json', import.meta.url))
const SCRIPT = fileURLToPath(new URL('./backdrop.py', import.meta.url))

export type BackdropRunner = (directory: string, anchors: string, samples: number) => void

const runBlender: BackdropRunner = (directory, anchors, samples) => {
  const result = spawnSync(
    blenderPath(),
    ['--background', '--factory-startup', '--python-exit-code', '1', '--python', SCRIPT, '--', directory, anchors, String(samples)],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  )
  if (result.error) throw new Error(`Blender introuvable (${result.error.message}). Installe-le ou indique son chemin avec BLENDER=…`)
  if (result.status !== 0) throw new Error(`Blender a échoué :\n${result.stdout.slice(-3000)}\n${result.stderr.slice(-3000)}`)
}

export function generateBackdrop(args: readonly string[], directory = BACKDROP_DIR, anchors = ANCHORS_FILE, run: BackdropRunner = runBlender): boolean {
  const draft = args.includes('--draft')
  const present = ['citadel-wide.webp', 'citadel-tall.webp'].every((f) => existsSync(join(directory, f))) && existsSync(anchors)
  if (present && !args.includes('--force') && !draft) return false
  mkdirSync(directory, { recursive: true })
  run(directory, anchors, draft ? 8 : 64)
  return true
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    console.log(generateBackdrop(process.argv.slice(2)) ? `Décor écrit dans ${BACKDROP_DIR}` : 'Décor déjà là (--force pour le refaire).')
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
