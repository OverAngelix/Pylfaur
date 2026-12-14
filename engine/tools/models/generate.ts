// Fabrique les modèles 3D dans client/public/models/ avec Blender, sans jamais ouvrir son interface.
//   npm run models                  crée les fichiers manquants (ne touche à aucun fichier présent)
//   npm run models -- e-chest       régénère ces modèles-là
//   npm run models -- --all         régénère tout (écrase les fichiers remplacés à la main)
// Blender n'est utile qu'ici : le jeu, les tests et le déploiement se contentent des fichiers enregistrés.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MODELS } from '../../../client/src/models/model-catalog.ts'

export const OUTPUT_DIR = fileURLToPath(new URL('../../../client/public/models', import.meta.url))
const BUILD_SCRIPT = fileURLToPath(new URL('./build.py', import.meta.url))
const MAC_BLENDER = '/Applications/Blender.app/Contents/MacOS/Blender'

export type Runner = (directory: string, ids: string[]) => void

export function blenderPath(env: NodeJS.ProcessEnv = process.env): string {
  return env.BLENDER ?? (existsSync(MAC_BLENDER) ? MAC_BLENDER : 'blender')
}

const runBlender: Runner = (directory, ids) => {
  const result = spawnSync(
    blenderPath(),
    ['--background', '--factory-startup', '--python-exit-code', '1', '--python', BUILD_SCRIPT, '--', directory, ...ids],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  )
  if (result.error) throw new Error(`Blender introuvable (${result.error.message}). Installe-le ou indique son chemin avec BLENDER=…`)
  if (result.status !== 0) throw new Error(`Blender a échoué :\n${result.stdout.slice(-3000)}\n${result.stderr.slice(-3000)}`)
}

export function generateModels(args: readonly string[], directory: string = OUTPUT_DIR, run: Runner = runBlender): string[] {
  const all = args.includes('--all')
  const wanted = args.filter((a) => a !== '--all')
  const known: readonly string[] = MODELS.map((m) => m.id)
  const unknown = wanted.filter((id) => !known.includes(id))
  if (unknown.length > 0) throw new Error(`Modèle inconnu : ${unknown.join(', ')}. Modèles connus : ${known.join(', ')}`)

  const ids = known.filter((id) => all || wanted.includes(id) || (wanted.length === 0 && !existsSync(join(directory, `${id}.glb`))))
  if (ids.length > 0) {
    mkdirSync(directory, { recursive: true })
    run(directory, ids)
  }
  return ids
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const written = generateModels(process.argv.slice(2))
    console.log(written.length > 0 ? `${written.length} modèle(s) écrit(s) dans ${OUTPUT_DIR} :\n${written.join(', ')}` : 'Aucun fichier à créer.')
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
