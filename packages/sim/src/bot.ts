import { INPUT_AXIS_MAX } from './config.ts'
import { DEFAULT_HERO } from './content.ts'
import type { HeroId, TrapKind } from './content.ts'
import { UNIT } from './fixed.ts'
import { hashState } from './hash.ts'
import { REPLAY_VERSION, createInputRecorder } from './replay.ts'
import type { RaidResult, Replay } from './replay.ts'
import { createRaid, step } from './step.ts'
import type { RaidInput, RaidState, Room } from './types.ts'

// Coûts de déplacement du robot : il préfère un détour à un piège, et un détour à une barricade à détruire.
const FLOOR_COST = 1
// Coût de traversée de chaque piège : le robot préfère contourner, mais passe quand il le faut.
const TRAP_PATH_COST: Record<TrapKind, number> = { spikes: 5, fire: 8, glue: 3, gate: 4, 'blade-h': 8, 'blade-v': 8, mine: 6 }
const BARRICADE_COST = 14
export const NEIGHBOURS: readonly (readonly [number, number])[] = [[0, -1], [0, 1], [-1, 0], [1, 0]]
const INFINITY = 1_000_000
// Distance (unités) à laquelle le robot se met à frapper un gardien.
const GUARDIAN_ENGAGE = 6 * UNIT

// Distance de chaque case au trésor (Dijkstra sur une petite grille, sans structure fancy : la grille fait 15 × 9).
export function distanceField(room: Room, state: RaidState): number[] {
  const { width, height } = room
  const dist = new Array<number>(width * height).fill(INFINITY)
  const done = new Array<boolean>(width * height).fill(false)
  const cost = new Array<number>(width * height).fill(FLOOR_COST)
  for (const t of room.traps) cost[t.y * width + t.x] = TRAP_PATH_COST[t.kind]
  for (const b of state.barricades) if (b.hp > 0) cost[b.y * width + b.x] = BARRICADE_COST * b.hp

  dist[room.treasure.y * width + room.treasure.x] = 0
  for (;;) {
    let best = -1
    for (let i = 0; i < dist.length; i++) {
      if (!done[i] && !room.walls[i] && (dist[i] as number) < INFINITY && (best === -1 || (dist[i] as number) < (dist[best] as number))) best = i
    }
    if (best === -1) return dist
    done[best] = true
    const x = best % width
    const y = Math.floor(best / width)
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx
      const ny = y + dy
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
      const n = ny * width + nx
      if (room.walls[n]) continue
      // Le coût d'une étape est celui de la case qu'on entre (ici `best`) : piège ou barricade comprise.
      const through = (dist[best] as number) + (cost[best] as number)
      if (through < (dist[n] as number)) dist[n] = through
    }
  }
}

export const clampAxis = (v: number) => Math.max(-INPUT_AXIS_MAX, Math.min(INPUT_AXIS_MAX, Math.trunc(v)))

// Un pas le long du champ de distance : la case voisine la plus proche du trésor, et l'entrée de déplacement pour l'atteindre.
// On avance vers le centre de la case suivante en recentrant l'axe perpendiculaire pour ne pas frotter les murs.
export function followField(room: Room, state: RaidState, field: readonly number[]): { input: RaidInput; next: readonly [number, number] } {
  const tx = Math.floor(state.hero.x / UNIT)
  const ty = Math.floor(state.hero.y / UNIT)
  let next: readonly [number, number] = [tx, ty]
  let bestDist = field[ty * room.width + tx] as number
  for (const [dx, dy] of NEIGHBOURS) {
    const nx = tx + dx
    const ny = ty + dy
    if (nx < 0 || ny < 0 || nx >= room.width || ny >= room.height) continue
    const d = field[ny * room.width + nx] as number
    if (d < bestDist) {
      bestDist = d
      next = [nx, ny]
    }
  }
  return { input: headTo(state, tx, ty, next), next }
}

// Entrée de déplacement pour passer de la case (tx, ty) à la case voisine `next` (ou se recentrer si c'est la même).
export function headTo(state: RaidState, tx: number, ty: number, next: readonly [number, number]): RaidInput {
  const cx = next[0] * UNIT + UNIT / 2
  const cy = next[1] * UNIT + UNIT / 2
  const sx = Math.sign(next[0] - tx)
  const sy = Math.sign(next[1] - ty)
  if (sx === 0 && sy === 0) {
    return { mx: clampAxis(((cx - state.hero.x) * INPUT_AXIS_MAX) / 300), my: clampAxis(((cy - state.hero.y) * INPUT_AXIS_MAX) / 300), attack: false }
  }
  if (sx !== 0) return { mx: sx * INPUT_AXIS_MAX, my: clampAxis(((cy - state.hero.y) * INPUT_AXIS_MAX) / 300), attack: false }
  return { mx: clampAxis(((cx - state.hero.x) * INPUT_AXIS_MAX) / 300), my: sy * INPUT_AXIS_MAX, attack: false }
}

export interface BotRaid {
  replay: Replay
  result: RaidResult
}

// Robot joueur déterministe : descend le champ de distance vers le trésor, détruit les barricades en travers,
// frappe les gardiens à portée sans s'arrêter, ignore le rythme des pièges. Il sert à fabriquer la preuve des châteaux de test et, plus tard, à équilibrer.
// Aucun hasard : la même salle, la même graine et le même héros donnent toujours le même replay.
export function playBot(room: Room, seed: number, hero: HeroId = DEFAULT_HERO): BotRaid {
  const state = createRaid(room, seed, hero)
  const recorder = createInputRecorder()
  let field = distanceField(room, state)
  let liveBarricades = state.barricades.filter((b) => b.hp > 0).length

  while (state.status === 'running') {
    const alive = state.barricades.filter((b) => b.hp > 0).length
    if (alive !== liveBarricades) {
      liveBarricades = alive
      field = distanceField(room, state)
    }

    const { input: moveInput, next } = followField(room, state, field)
    let input: RaidInput = moveInput
    // Barricade en travers : on pousse contre elle et on frappe.
    const blocking = state.barricades.some((b) => b.hp > 0 && b.x === next[0] && b.y === next[1])
    // Un gardien dans les parages : on frappe sans cesser d'avancer (l'attaque vise toute seule, sans effet si rien n'est à portée).
    const guarded = state.guardians.some((g) => g.hp > 0 && (g.x - state.hero.x) ** 2 + (g.y - state.hero.y) ** 2 <= GUARDIAN_ENGAGE ** 2)
    if (blocking || guarded) input = { ...input, attack: true }

    recorder.record(state.tick, input)
    step(room, state, input)
  }

  return {
    replay: { version: REPLAY_VERSION, hero, seed, inputs: recorder.changes() },
    result: { status: state.status as RaidResult['status'], ticks: state.tick, hp: state.hero.hp, hash: hashState(state) },
  }
}
