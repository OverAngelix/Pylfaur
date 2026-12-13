// Fabrique les fichiers son de départ dans client/public/sounds/.
//   npm run sounds                     crée les fichiers manquants (ne touche à aucun fichier présent)
//   npm run sounds -- hurt victory     régénère ces sons-là
//   npm run sounds -- --all            régénère tout (écrase les fichiers remplacés à la main)
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { RECIPES } from './recipes.ts'
import { encodeWav, normalize, render } from './synth.ts'

export const OUTPUT_DIR = fileURLToPath(new URL('../../public/sounds', import.meta.url))

export function generateSounds(args: readonly string[], directory: string = OUTPUT_DIR): string[] {
  const all = args.includes('--all')
  const wanted = args.filter((a) => a !== '--all')
  const unknown = wanted.filter((id) => !(id in RECIPES))
  if (unknown.length > 0) throw new Error(`Son inconnu : ${unknown.join(', ')}. Sons connus : ${Object.keys(RECIPES).join(', ')}`)

  mkdirSync(directory, { recursive: true })
  const written: string[] = []
  for (const [id, layers] of Object.entries(RECIPES)) {
    const path = join(directory, `${id}.wav`)
    const regenerate = all || wanted.includes(id)
    if (!regenerate && (wanted.length > 0 || existsSync(path))) continue
    writeFileSync(path, encodeWav(normalize(render(layers))))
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
