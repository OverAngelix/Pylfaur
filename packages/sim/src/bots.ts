import { INPUT_AXIS_MAX } from './config.ts'
import { GUARDIANS } from './content.ts'
import type { HeroId, SkillEffect, TrapKind } from './content.ts'
import { hasSight } from './collision.ts'
import { UNIT } from './fixed.ts'
import { hashState } from './hash.ts'
import { NEIGHBOURS, clampAxis, distanceField, followField, headTo } from './bot.ts'
import type { BotRaid } from './bot.ts'
import { REPLAY_VERSION, createInputRecorder } from './replay.ts'
import type { RaidResult } from './replay.ts'
import { createRaid, step } from './step.ts'
import { DEFAULT_BUILD } from './talents.ts'
import type { HeroBuild } from './talents.ts'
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

// Ordre dans lequel le robot envisage ses emplacements : le premier qui est prêt et utile part.
const SLOT_ORDER: Record<HeroId, readonly (1 | 2 | 3)[]> = {
  sword: [2, 1, 3],
  archer: [1, 2, 3],
  mage: [1, 3, 2],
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

interface SkillContext {
  state: RaidState
  target: Guardian
  targetD2: number
  lowHp: boolean
  retreating: boolean
  near: (radiusTiles: number) => number
  seen: readonly Guardian[]
}

// Une compétence vaut-elle la peine d'être lancée maintenant ? Un joueur correct : au contact pour la mêlée, de loin pour les tirs, en fuite pour les bonds.
function wantsSkill(effect: SkillEffect, c: SkillContext): boolean {
  const { near, target, lowHp, retreating } = c
  switch (effect.type) {
    case 'sweep':
      return near(1.5) > 0
    case 'guard':
      return lowHp && near(1.5) > 0
    case 'dash':
      return c.state.heroId === 'archer' && retreating && near(1.3) > 0 && lowHp
    case 'volley':
      return near(5) >= 2 || (near(5) >= 1 && target.hp >= 100)
    case 'fireball':
      return near(4.5) > 0
    case 'blink':
      return retreating && near(1.4) > 0 && lowHp
    case 'barrier':
      return near(3) > 0 && target.alerted
    case 'backshot':
      return near(4) > 0 && target.alerted
    case 'bind':
      return near(5) >= 1
    case 'thunder':
      return near(8) >= 2 || (near(8) >= 1 && target.hp >= 100)
    case 'huntertrap':
      return near(6) >= 1 && target.alerted
    case 'poison':
      return near(5) >= 1
    case 'quake':
      return near(2.4) > 0
    case 'deathblow':
      return c.targetD2 <= tiles(1.7) && (target.hp >= 100 || near(1.7) >= 1)
    case 'heal':
      return lowHp
    case 'bloodlust':
    case 'fury':
      return near(1.6) > 0
    case 'summon':
      return near(6) >= 1
    case 'nova':
      return near(2.3) > 0
    case 'chain':
      return near(5) >= 1
    case 'rift':
      return near(4) >= 2 || (near(4) >= 1 && target.hp >= 100)
    case 'dominate':
      return near(6) >= 2
    case 'sanctuary':
      return lowHp && near(3) > 0
    case 'timebreak':
      return near(6) >= 2
    default:
      return false
  }
}

function decideFight(room: Room, state: RaidState, field: readonly number[]): RaidInput {
  const hero = state.hero
  const def = state.def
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
    for (const n of [1, 2, 3] as const) {
      if (!ready(n)) continue
      const effect = def.skills[n - 1]!.effect
      // L'archer désarme les pièges qui se dressent devant lui.
      if (effect.type === 'disarm') {
        const trapAhead = state.traps.some((t) => DANGEROUS_TRAPS.has(t.kind) && !t.spent && t.disabledTicks === 0 && d2(hero.x, hero.y, t.x * UNIT + UNIT / 2, t.y * UNIT + UNIT / 2) <= tiles(2))
        if (trapAhead) skill = n
      }
      // Il se camoufle avant de croiser des gardiens qui ne l'ont pas encore vu.
      if (effect.type === 'camouflage' && hero.camoTicks === 0 && seen.some((g) => !g.alerted)) skill = n
      if (skill) break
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
  const ctx: SkillContext = { state, target, targetD2, lowHp, retreating, near, seen }
  for (const n of SLOT_ORDER[state.heroId]) {
    if (!ready(n)) continue
    const effect = def.skills[n - 1]!.effect
    if (!wantsSkill(effect, ctx)) continue
    skill = n
    // La foudre part tout droit : on se tourne vers la cible le temps d'un tick.
    if (effect.type === 'thunder') input = { ...direct(state, target.x, target.y), attack: true }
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
export function playStyled(room: Room, seed: number, hero: HeroId, style: BotStyle = 'fight', build: HeroBuild = DEFAULT_BUILD): BotRaid {
  const state = createRaid(room, seed, hero, build)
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
    replay: { version: REPLAY_VERSION, hero, seed, inputs: recorder.changes(), ...(build === DEFAULT_BUILD ? {} : { build }) },
    result: { status: state.status as RaidResult['status'], ticks: state.tick, hp: state.hero.hp, hash: hashState(state) },
  }
}
