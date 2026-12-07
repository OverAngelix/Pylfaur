import type { Cell, Room } from './types.ts'

// Légende : # mur, . sol, S départ, T trésor, B barricade, ^ piège.
export const DEMO_ROOM_ROWS: readonly string[] = [
  '###############',
  '#S....#.......#',
  '#.....#.......#',
  '#.....B.....T.#',
  '#.....#.......#',
  '#.....^.......#',
  '#.....#.......#',
  '###############',
]

export function parseRoom(rows: readonly string[]): Room {
  const height = rows.length
  const first = rows[0]
  if (first === undefined || first.length === 0) throw new Error('Salle vide')
  const width = first.length
  const walls: boolean[] = []
  const barricades: Cell[] = []
  const traps: Cell[] = []
  let start: Cell | undefined
  let treasure: Cell | undefined

  rows.forEach((row, y) => {
    if (row.length !== width) throw new Error(`Ligne ${y} de largeur ${row.length}, attendu ${width}`)
    for (let x = 0; x < width; x++) {
      const ch = row[x]
      walls.push(ch === '#')
      if (ch === 'S') {
        if (start) throw new Error('Plusieurs départs')
        start = { x, y }
      } else if (ch === 'T') {
        if (treasure) throw new Error('Plusieurs trésors')
        treasure = { x, y }
      } else if (ch === 'B') barricades.push({ x, y })
      else if (ch === '^') traps.push({ x, y })
      else if (ch !== '#' && ch !== '.') throw new Error(`Caractère inconnu « ${ch} » en ${x},${y}`)
    }
  })

  if (!start) throw new Error('Pas de départ')
  if (!treasure) throw new Error('Pas de trésor')
  return { width, height, walls, start, treasure, barricades, traps }
}

export function demoRoom(): Room {
  return parseRoom(DEMO_ROOM_ROWS)
}
