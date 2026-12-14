// Fabrique les jetons de l'éditeur (tête des gardiens et des héros) avec Blender, à partir des modèles du jeu. Les pièges,
// eux, prennent l'icône du panneau de l'éditeur.
//   npm run tokens               crée les jetons manquants
//   npm run tokens -- hero-mage  refait ceux-là (écrase)
//   npm run tokens -- --all      les refait tous
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { GUARDIAN_KINDS, HERO_IDS } from '../../../packages/sim/src/index.ts'
import { blenderPath, OUTPUT_DIR as MODELS_DIR } from './generate.ts'

export const TOKENS_DIR = fileURLToPath(new URL('../../../client/public/tokens', import.meta.url))
export const TOKEN_IDS: readonly string[] = [...GUARDIAN_KINDS.map((k) => `guardian-${k}`), ...HERO_IDS.map((h) => `hero-${h}`)]
const SCRIPT = fileURLToPath(new URL('./tokens.py', import.meta.url))

export type TokenRunner = (models: string, output: string, ids: string[]) => void

const runBlender: TokenRunner = (models, output, ids) => {
  const result = spawnSync(
    blenderPath(),
    ['--background', '--factory-startup', '--python-exit-code', '1', '--python', SCRIPT, '--', models, output, '32', ...ids],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  )
  if (result.error) throw new Error(`Blender introuvable (${result.error.message}). Installe-le ou indique son chemin avec BLENDER=…`)
  if (result.status !== 0) throw new Error(`Blender a échoué :\n${result.stdout.slice(-3000)}\n${result.stderr.slice(-3000)}`)
}

export function generateTokens(args: readonly string[], output = TOKENS_DIR, models = MODELS_DIR, run: TokenRunner = runBlender): string[] {
  const all = args.includes('--all')
  const wanted = args.filter((a) => !a.startsWith('--'))
  const unknown = wanted.filter((id) => !TOKEN_IDS.includes(id))
  if (unknown.length > 0) throw new Error(`Jeton inconnu : ${unknown.join(', ')}. Jetons connus : ${TOKEN_IDS.join(', ')}`)
  const todo = TOKEN_IDS.filter((id) => all || wanted.includes(id) || (wanted.length === 0 && !existsSync(join(output, `${id}.webp`))))
  if (todo.length > 0) {
    mkdirSync(output, { recursive: true })
    run(models, output, todo)
  }
  return todo
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const written = generateTokens(process.argv.slice(2))
    console.log(written.length > 0 ? `Jetons écrits dans ${TOKENS_DIR} : ${written.join(', ')}` : 'Aucun jeton à créer.')
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
