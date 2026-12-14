// Fabrique les fichiers son de départ dans client/public/sounds/.
// Les outils vivent dans engine/, hors du jeu ; seuls les fichiers fabriqués vont dans le client.
//   npm run sounds                     crée les fichiers manquants (ne touche à aucun fichier présent)
//   npm run sounds -- hurt victory     régénère ces sons-là
//   npm run sounds -- --all            régénère tout (écrase les fichiers remplacés à la main)
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MUSIC_SAMPLE_RATE, renderMenuMusic } from './music.ts'
import { RECIPES } from './recipes.ts'
import { encodeWav, normalize, render } from './synth.ts'

export const OUTPUT_DIR = fileURLToPath(new URL('../../../client/public/sounds', import.meta.url))

// Chaque fichier à fabriquer, et comment.
export const BUILDERS: Readonly<Record<string, () => Uint8Array>> = {
  ...Object.fromEntries(Object.entries(RECIPES).map(([id, layers]) => [id, () => encodeWav(normalize(render(layers)))])),
  'music-menu': () => encodeWav(normalize(renderMenuMusic()), MUSIC_SAMPLE_RATE),
}

export function generateSounds(args: readonly string[], directory: string = OUTPUT_DIR): string[] {
  const all = args.includes('--all')
  const wanted = args.filter((a) => a !== '--all')
  const unknown = wanted.filter((id) => !(id in BUILDERS))
  if (unknown.length > 0) throw new Error(`Son inconnu : ${unknown.join(', ')}. Sons connus : ${Object.keys(BUILDERS).join(', ')}`)

  mkdirSync(directory, { recursive: true })
  const written: string[] = []
  for (const [id, build] of Object.entries(BUILDERS)) {
    const path = join(directory, `${id}.wav`)
    const regenerate = all || wanted.includes(id)
    if (!regenerate && (wanted.length > 0 || existsSync(path))) continue
    writeFileSync(path, build())
    written.push(id)
  }
  return written
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const written = generateSounds(process.argv.slice(2))
    console.log(written.length > 0 ? `${written.length} son(s) écrit(s) dans ${OUTPUT_DIR} :\n${written.join(', ')}` : 'Aucun fichier à créer.')
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
