import { TRAP_INVULN_TICKS } from './config.ts'
import {
  DAMAGE_TENTHS, GUARDIANS, GUARDIAN_VISION, HERO_AFFINITY, PROJECTILE_HALF, PROJECTILE_SPEED, PROJECTILE_TICKS, matchup, scaleDamage,
} from './content.ts'
import type { GuardianDef } from './content.ts'
import { extraOf } from './extras.ts'
import { tickStatuses } from './statuses.ts'
import { boxesOverlap, ejectFromGates, hasSight, isSolid, moveBody, pathClear } from './collision.ts'
import { isqrt, UNIT } from './fixed.ts'
import type { Guardian, RaidState, Room } from './types.ts'

const NEIGHBOURS: readonly (readonly [number, number])[] = [[0, -1], [0, 1], [-1, 0], [1, 0]]
const UNREACHABLE = 1_000_000
// Au-delà de cette distance (ou sans chemin droit), un gardien suit les cases ; en deçà il fonce droit sur le héros.
const DIRECT_CHASE = 3 * UNIT

export function createGuardians(room: Room): Guardian[] {
  return room.guardians.map((g) => ({
    kind: g.kind,
    x: g.x * UNIT + UNIT / 2,
    y: g.y * UNIT + UNIT / 2,
    hp: GUARDIANS[g.kind].hp,
    alerted: false,
    cooldown: 0,
    stunTicks: 0,
    rootTicks: 0,
    slowTicks: 0,
    poisonTicks: 0,
    poisonTenths: 0,
    burnTicks: 0,
    burnTenths: 0,
    hitTick: -1,
    dominateTicks: 0,
    dominateBlast: 0,
    dominatePower: 0,
    actTick: -1,
  }))
}

const distanceSquared = (ax: number, ay: number, bx: number, by: number) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by)

// Dégâts reçus par le héros : la barrière d'énergie absorbe d'abord.
export function hurtHero(state: RaidState, amount: number): void {
  const hero = state.hero
  const taken = state.def.damageTakenPercent ?? 0
  let remaining = taken === 0 ? amount : Math.max(1, Math.trunc((amount * (100 + taken)) / 100))
  if (hero.barrier > 0) {
    const absorbed = Math.min(hero.barrier, remaining)
    hero.barrier -= absorbed
    remaining -= absorbed
    // Une barrière qui cède : une onde, un peu de vie.
    if (hero.barrier === 0) {
      if (extraOf(state.def, 'barrierBlast') > 0) {
        for (const g of state.guardians) if (g.hp > 0 && g.dominateTicks === 0 && distanceSquared(g.x, g.y, hero.x, hero.y) <= 2000 * 2000) damageGuardian(state, g, 1)
      }
      const mend = extraOf(state.def, 'barrierHeal')
      if (mend > 0) hero.hp = Math.min(state.def.maxHp, hero.hp + mend)
    }
  }
  if (remaining > 0 && state.report) state.report.damaged = true
  hero.hp = Math.max(0, hero.hp - remaining)
  // « Acharnement » : une fois par raid, un coup mortel laisse le héros à 1 PV.
  if (hero.hp === 0 && state.def.surviveOnce && hero.buffs.savedOnce === 0) {
    hero.buffs.savedOnce = 1
    hero.hp = 1
  }
}

// Un gardien-bouclier vivant occupe-t-il cette boîte ? Le héros ne peut pas le traverser.
export function blockedBySolidGuardian(state: RaidState, x: number, y: number, half: number): boolean {
  return state.guardians.some((g) => g.hp > 0 && GUARDIANS[g.kind].solid && boxesOverlap(x, y, half, g.x, g.y, GUARDIANS[g.kind].half))
}

// Coup du héros sur un gardien : `damage` en points (comme pour une barricade), converti en dixièmes puis modulé par le triangle.
// Les bonus de dégâts du héros et de la compétence (en pourcentage) s'ajoutent avant le triangle.
export function damageGuardian(state: RaidState, g: Guardian, damage: number, skillPercent = 0): void {
  const advantage = matchup(HERO_AFFINITY[state.heroId], GUARDIANS[g.kind].affinity)
  // Un gardien immobilisé ou étourdi est plus fragile avec certains nœuds de l'arbre.
  const weak = (g.rootTicks > 0 ? extraOf(state.def, 'rootedVuln') : 0) + (g.stunTicks > 0 ? extraOf(state.def, 'stunnedVuln') : 0)
  // Chasseur solitaire : plus de dégâts quand un seul gardien est en vue, moins sinon.
  const solo = state.def.soloPercent ? (state.hero.seen === 1 ? state.def.soloPercent : -Math.trunc(state.def.soloPercent / 2)) : 0
  // Éveil des sentinelles : tant que la sentinelle est là, le héros frappe plus fort.
  const buddy = state.allies.length > 0 ? extraOf(state.def, 'allyBuff') : 0
  const percent = state.def.damagePercent + skillPercent + weak + solo + buddy
  let tenths = damage * DAMAGE_TENTHS
  if (percent !== 0) {
    const total = tenths * percent + state.hero.damageCarry
    tenths = Math.max(1, tenths + Math.trunc(total / 100))
    state.hero.damageCarry = total % 100
  }
  g.hp = Math.max(0, g.hp - scaleDamage(tenths, advantage))
  g.alerted = true
  g.hitTick = state.tick
}

// Gardiens vivants à portée (centre à centre) d'un point. Avec `sight`, le héros doit les voir (pas de mur entre eux).
// `only` : filtre supplémentaire sur la position du gardien (l'arc devant le héros pour la mêlée).
export function damageGuardiansAround(
  room: Room, state: RaidState, x: number, y: number, radius: number, damage: number, sight: boolean, only?: (x: number, y: number) => boolean,
  skillPercent = 0,
): boolean {
  let hit = false
  for (const g of state.guardians) {
    if (g.hp <= 0 || g.dominateTicks > 0 || distanceSquared(g.x, g.y, x, y) > radius * radius) continue
    if (only && !only(g.x, g.y)) continue
    if (sight && !hasSight(room, state.hero.x, state.hero.y, g.x, g.y)) continue
    damageGuardian(state, g, damage, skillPercent)
    hit = true
  }
  return hit
}

// Un gardien vivant à portée (et en vue du héros si `sight`) ?
export function anyGuardianAround(room: Room, state: RaidState, x: number, y: number, radius: number, sight: boolean): boolean {
  return state.guardians.some(
    (g) => g.hp > 0 && g.dominateTicks === 0 && distanceSquared(g.x, g.y, x, y) <= radius * radius && (!sight || hasSight(room, state.hero.x, state.hero.y, g.x, g.y)),
  )
}

// Le gardien vivant le plus proche à portée et en vue ; à égalité, le premier de la liste.
export function nearestGuardian(room: Room, state: RaidState, range: number): Guardian | null {
  const hero = state.hero
  let best: Guardian | null = null
  let bestDistance = range * range + 1
  for (const g of state.guardians) {
    if (g.hp <= 0 || g.dominateTicks > 0) continue
    const d = distanceSquared(g.x, g.y, hero.x, hero.y)
    if (d < bestDistance && hasSight(room, hero.x, hero.y, g.x, g.y)) {
      best = g
      bestDistance = d
    }
  }
  return best
}

// Distance (en cases, parcours à 4 voisins) de chaque case au héros ; les obstacles pleins bloquent.
function chaseField(room: Room, state: RaidState): number[] {
  const { width, height } = room
  const field = new Array<number>(width * height).fill(UNREACHABLE)
  const start = Math.floor(state.hero.y / UNIT) * width + Math.floor(state.hero.x / UNIT)
  field[start] = 0
  const queue = [start]
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i] as number
    const x = cell % width
    const y = Math.floor(cell / width)
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx
      const ny = y + dy
      if (nx < 0 || ny < 0 || nx >= width || ny >= height || isSolid(room, state, nx, ny)) continue
      if ((field[ny * width + nx] as number) !== UNREACHABLE) continue
      field[ny * width + nx] = (field[cell] as number) + 1
      queue.push(ny * width + nx)
    }
  }
  return field
}

// Avance vers un point sans entrer dans le héros ni dans un obstacle.
function approach(room: Room, state: RaidState, g: Guardian, def: GuardianDef, tx: number, ty: number): void {
  const dx = tx - g.x
  const dy = ty - g.y
  const len = isqrt(dx * dx + dy * dy)
  // Un gardien immobilisé ne bouge plus ; un gardien ralenti avance deux fois moins vite.
  if (len === 0 || g.rootTicks > 0) return
  const move = Math.min(g.slowTicks > 0 ? Math.max(1, Math.trunc(def.speed / 2)) : def.speed, len)
  const before = { x: g.x, y: g.y }
  moveBody(room, state, g, def.half, 'x', Math.trunc((dx * move) / len))
  moveBody(room, state, g, def.half, 'y', Math.trunc((dy * move) / len))
  if (boxesOverlap(g.x, g.y, def.half, state.hero.x, state.hero.y, state.def.half)) {
    g.x = before.x
    g.y = before.y
  }
}

function chase(room: Room, state: RaidState, g: Guardian, def: GuardianDef, field: () => number[]): void {
  const hero = state.hero
  if (distanceSquared(g.x, g.y, hero.x, hero.y) <= DIRECT_CHASE * DIRECT_CHASE && pathClear(room, state, g.x, g.y, hero.x, hero.y)) {
    approach(room, state, g, def, hero.x, hero.y)
    return
  }
  const distances = field()
  const tx = Math.floor(g.x / UNIT)
  const ty = Math.floor(g.y / UNIT)
  const here = distances[ty * room.width + tx] ?? UNREACHABLE
  if (here === UNREACHABLE) return
  if (here === 0) {
    approach(room, state, g, def, hero.x, hero.y)
    return
  }
  for (const [dx, dy] of NEIGHBOURS) {
    const nx = tx + dx
    const ny = ty + dy
    if (nx < 0 || ny < 0 || nx >= room.width || ny >= room.height) continue
    if ((distances[ny * room.width + nx] as number) < here) {
      approach(room, state, g, def, nx * UNIT + UNIT / 2, ny * UNIT + UNIT / 2)
      return
    }
  }
}

function sees(room: Room, state: RaidState, g: Guardian): boolean {
  // Camouflé, le héros n'est vu de personne : seuls les gardiens déjà alertés le poursuivent encore.
  if (state.hero.camoTicks > 0) return false
  return distanceSquared(g.x, g.y, state.hero.x, state.hero.y) <= GUARDIAN_VISION * GUARDIAN_VISION && hasSight(room, g.x, g.y, state.hero.x, state.hero.y)
}

// Les gardiens agissent dans l'ordre de la liste, puis les projectiles avancent.
export function updateGuardians(room: Room, state: RaidState): void {
  const hero = state.hero
  const heroAffinity = HERO_AFFINITY[state.heroId]
  let cachedField: number[] | null = null
  const field = (): number[] => (cachedField ??= chaseField(room, state))

  for (const g of state.guardians) {
    if (g.hp <= 0 || g.dominateTicks > 0) continue
    const def = GUARDIANS[g.kind]
    if (g.cooldown > 0) g.cooldown--
    ejectFromGates(room, state, g, def.half)
    // Étourdi : il ne voit rien, ne bouge pas, n'attaque pas, ne soigne pas.
    if (g.stunTicks > 0) continue
    if (!g.alerted) {
      if (!sees(room, state, g)) continue
      g.alerted = true
    }

    const d2 = distanceSquared(g.x, g.y, hero.x, hero.y)
    const inSight = d2 <= def.reach * def.reach && hasSight(room, g.x, g.y, hero.x, hero.y)

    if (def.role === 'healer') {
      if (g.cooldown === 0) {
        let healed = false
        for (const ally of state.guardians) {
          if (ally === g || ally.hp <= 0 || ally.hp >= GUARDIANS[ally.kind].hp) continue
          // Un poison mortel ne se soigne pas.
          if (ally.poisonTicks > 0 && extraOf(state.def, 'noHeal') > 0) continue
          if (distanceSquared(ally.x, ally.y, g.x, g.y) > def.healRadius * def.healRadius) continue
          ally.hp = Math.min(GUARDIANS[ally.kind].hp, ally.hp + def.healAmount)
          healed = true
        }
        if (healed) {
          g.cooldown = def.cooldown
          g.actTick = state.tick
        }
      }
      if (!inSight) chase(room, state, g, def, field)
      continue
    }

    if (!inSight) {
      chase(room, state, g, def, field)
      continue
    }
    if (g.cooldown > 0) continue
    if (def.role === 'melee') {
      if (hero.invulnTicks > 0) {
        // Riposte : pendant la garde, une part du coup est renvoyée à celui qui frappe.
        const riposte = hero.invulnFromSkill ? extraOf(state.def, 'riposte') : 0
        if (riposte > 0) {
          g.hp = Math.max(0, g.hp - Math.max(1, Math.trunc((def.damage * riposte) / 100)))
          g.hitTick = state.tick
          g.cooldown = def.cooldown
          g.actTick = state.tick
        }
        continue
      }
      hurtHero(state, scaleDamage(def.damage, matchup(def.affinity, heroAffinity)))
      hero.invulnTicks = TRAP_INVULN_TICKS
      hero.invulnFromSkill = false
    } else {
      const len = isqrt(d2)
      state.projectiles.push({
        x: g.x,
        y: g.y,
        vx: Math.trunc((hero.x - g.x) * PROJECTILE_SPEED / len),
        vy: Math.trunc((hero.y - g.y) * PROJECTILE_SPEED / len),
        ticks: PROJECTILE_TICKS,
        damage: def.damage,
        affinity: def.affinity,
        from: state.guardians.indexOf(g),
      })
    }
    g.cooldown = def.cooldown
    g.actTick = state.tick
  }

  // Les statuts se décomptent en fin de tick : un statut de N ticks pèse sur N ticks de gardien.
  for (const g of state.guardians) if (g.hp > 0) tickStatuses(state, g)

  const heroHalf = state.def.half
  state.projectiles = state.projectiles.filter((p) => {
    p.x += p.vx
    p.y += p.vy
    p.ticks--
    if (isSolid(room, state, Math.floor(p.x / UNIT), Math.floor(p.y / UNIT))) return false
    if (boxesOverlap(p.x, p.y, PROJECTILE_HALF, hero.x, hero.y, heroHalf)) {
      // Dans un sanctuaire protecteur, les projectiles s'éteignent ; la barrière « miroir » les renvoie à leur tireur.
      if (state.zones.some((z) => z.shield && z.ticks > 0 && distanceSquared(z.x, z.y, hero.x, hero.y) <= z.radius * z.radius)) return false
      if (hero.barrier > 0 && extraOf(state.def, 'barrierReflect') > 0) {
        const shooter = state.guardians[p.from]
        if (shooter && shooter.hp > 0) damageGuardian(state, shooter, 2)
        return false
      }
      // Une garde ou une roulade fait perdre le projectile sans dégât.
      if (hero.invulnTicks === 0) {
        hurtHero(state, scaleDamage(p.damage, matchup(p.affinity, heroAffinity)))
        hero.invulnTicks = TRAP_INVULN_TICKS
        hero.invulnFromSkill = false
      }
      return false
    }
    return p.ticks > 0
  })
}
