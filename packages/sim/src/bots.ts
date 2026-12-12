import { INPUT_AXIS_MAX } from './config.ts'
import { GUARDIANS, HEROES } from './content.ts'
import type { HeroId, TrapKind } from './content.ts'
import { hasSight } from './collision.ts'
import { UNIT } from './fixed.ts'
import { hashState } from './hash.ts'
import { NEIGHBOURS, clampAxis, distanceField, followField, headTo } from './bot.ts'
import type { BotRaid } from './bot.ts'
import { REPLAY_VERSION, createInputRecorder } from './replay.ts'
import type { RaidResult } from './replay.ts'
import { createRaid, step } from './step.ts'
import type { Guardian, RaidInput, RaidState, Room } from './types.ts'

// Robots d'équilibrage : chacun joue sa classe comme un joueur correct (pas comme un expert), sans hasard.
// - 'fight' : combat les gardiens avec les atouts de sa classe (mêlée, tir en reculant, boules de feu) et utilise ses compétences ;
// - 'rush'  : ignore les gardiens et fonce vers le trésor, sans compétence. Il sert à vérifier que foncer ne bat pas un château bien gardé.
// Ils ne servent qu'à mesurer ; les preuves des châteaux publiés restent celles de `playBot`.
export type BotStyle = 'fight' | 'rush'

const d2 = (ax: number, ay: number, bx: number, by: number): number => (ax - bx) ** 2 + (ay - by) ** 2
const tiles = (n: number): number => (n * UNIT) ** 2

const MELEE_ROLES = new Set(['melee'])
// Pièges dont on se méfie : tout sauf la toile (qui ne fait que ralentir).
const DANGEROUS_TRAPS = new Set<TrapKind>(['spikes', 'fire', 'gate', 'blade-h', 'blade-v', 'mine'])

interface Tactics {
  // Distance à laquelle on s'arrête pour combattre (en cases) ; 0 : jamais de combat à distance, on attend le contact.
  engage: number
  // Un gardien de mêlée qui s'approche à moins de cette distance (en cases) fait reculer le héros ; 0 : on ne recule pas.
  kite: number
}

const TACTICS: Record<HeroId, Tactics> = {
  sword: { engage: 3, kite: 0 },
  archer: { engage: 4, kite: 2.6 },
  mage: { engage: 3, kite: 2.2 },
}

function direct(state: RaidState, tx: number, ty: number): RaidInput {
  const dx = tx - state.hero.x
  const dy = ty - state.hero.y
  const len = Math.max(Math.abs(dx), Math.abs(dy), 1)
  return { mx: clampAxis((dx * INPUT_AXIS_MAX) / len), my: clampAxis((dy * INPUT_AXIS_MAX) / len), attack: false }
}

// La case voisine, libre, qui éloigne le plus du gardien ; null si aucune ne gagne de la distance (cul-de-sac).
function retreatCell(room: Room, state: RaidState, from: Guardian): readonly [number, number] | null {
  const tx = Math.floor(state.hero.x / UNIT)
  const ty = Math.floor(state.hero.y / UNIT)
  let best: readonly [number, number] | null = null
  let bestScore = d2(state.hero.x, state.hero.y, from.x, from.y)
  for (const [dx, dy] of NEIGHBOURS) {
    const nx = tx + dx
    const ny = ty + dy
    if (nx < 0 || ny < 0 || nx >= room.width || ny >= room.height || room.walls[ny * room.width + nx]) continue
    if (state.barricades.some((b) => b.hp > 0 && b.x === nx && b.y === ny)) continue
    const score = d2(nx * UNIT + UNIT / 2, ny * UNIT + UNIT / 2, from.x, from.y)
    if (score > bestScore) {
      best = [nx, ny]
      bestScore = score
    }
  }
  return best
}

function decideFight(room: Room, state: RaidState, field: readonly number[]): RaidInput {
  const hero = state.hero
  const def = HEROES[state.heroId]
  const tactics = TACTICS[state.heroId]
  const ready = (n: 1 | 2 | 3): boolean => hero.skillCooldowns[n - 1] === 0
  const alive = state.guardians.filter((g) => g.hp > 0)
  const seen = alive.filter((g) => hasSight(room, hero.x, hero.y, g.x, g.y))
  let target: Guardian | null = null
  let targetD2 = Infinity
  for (const g of seen) {
    const d = d2(hero.x, hero.y, g.x, g.y)
    if (d < targetD2) {
      target = g
      targetD2 = d
    }
  }
  const near = (radiusTiles: number): number => seen.filter((g) => d2(hero.x, hero.y, g.x, g.y) <= tiles(radiusTiles)).length
  const lowHp = hero.hp * 2 < def.maxHp

  // Pas de gardien à combattre : on suit le chemin ; barricade en travers : on la frappe (de près, ou de loin pour qui tire).
  if (!target || targetD2 > tiles(tactics.engage)) {
    const { input, next } = followField(room, state, field)
    const blocking = state.barricades.some((b) => b.hp > 0 && b.x === next[0] && b.y === next[1])
    let skill = 0
    // L'archer désarme les pièges qui se dressent devant lui.
    if (state.heroId === 'archer' && ready(3)) {
      const trapAhead = state.traps.some((t) => DANGEROUS_TRAPS.has(t.kind) && !t.spent && t.disabledTicks === 0 && d2(hero.x, hero.y, t.x * UNIT + UNIT / 2, t.y * UNIT + UNIT / 2) <= tiles(2))
      if (trapAhead) skill = 3
    }
    return { ...input, attack: blocking, skill }
  }

  const def2 = GUARDIANS[target.kind]
  const meleeThreat = MELEE_ROLES.has(def2.role) && target.alerted && targetD2 <= tiles(tactics.kite)
  let input: RaidInput = { mx: 0, my: 0, attack: true }
  let retreating = false
  if (meleeThreat && tactics.kite > 0) {
    const cell = retreatCell(room, state, target)
    if (cell) {
      input = { ...headTo(state, Math.floor(hero.x / UNIT), Math.floor(hero.y / UNIT), cell), attack: true }
      retreating = true
    }
  } else if (state.heroId === 'sword' ? targetD2 > tiles(1.1) : targetD2 > tiles(def.attack.range / UNIT - 0.4)) {
    // Trop loin pour frapper : on s'approche en ligne droite (le gardien est en vue).
    input = { ...direct(state, target.x, target.y), attack: true }
  }

  let skill = 0
  switch (state.heroId) {
    case 'sword':
      if (ready(2) && lowHp && near(1.5) > 0) skill = 2
      else if (ready(1) && near(1.5) > 0) skill = 1
      break
    case 'archer':
      if (ready(1) && retreating && near(1.3) > 0 && lowHp) skill = 1
      else if (ready(2) && near(5) >= 2) skill = 2
      else if (ready(2) && near(5) >= 1 && target.hp >= 100) skill = 2
      break
    case 'mage':
      if (ready(1) && near(4.5) > 0) skill = 1
      else if (ready(3) && near(3) > 0 && target.alerted) skill = 3
      else if (ready(2) && retreating && near(1.4) > 0 && lowHp) skill = 2
      break
  }
  return { ...input, skill }
}

function decideRush(state: RaidState, room: Room, field: readonly number[]): RaidInput {
  const { input, next } = followField(room, state, field)
  const blocking = state.barricades.some((b) => b.hp > 0 && b.x === next[0] && b.y === next[1])
  return { ...input, attack: blocking }
}

// Joue un raid complet avec la politique demandée. Déterministe : même salle, graine, héros et style, même replay.
export function playStyled(room: Room, seed: number, hero: HeroId, style: BotStyle = 'fight'): BotRaid {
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
    const input = style === 'rush' ? decideRush(state, room, field) : decideFight(room, state, field)
    recorder.record(state.tick, input)
    step(room, state, input)
  }

  return {
    replay: { version: REPLAY_VERSION, hero, seed, inputs: recorder.changes() },
    result: { status: state.status as RaidResult['status'], ticks: state.tick, hp: state.hero.hp, hash: hashState(state) },
  }
}
