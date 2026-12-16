import { boxesOverlap, moveBody } from './collision.ts'
import { GUARDIANS } from './content.ts'
import { isqrt } from './fixed.ts'
import { damageGuardian } from './guardians.ts'
import { rootGuardian, slowGuardian, stunGuardian } from './statuses.ts'
import type { Guardian, RaidState, Room, Zone } from './types.ts'

// Zones au sol : un disque posé par une compétence qui agit sur les gardiens dedans (dégâts, ralentissement, immobilisation, étourdissement,
// attraction), sur le héros (soin), ou qui attend le premier gardien pour se déclencher (piège).
export const MAX_ZONES = 16

export type ZoneSpec = Partial<Omit<Zone, 'timer'>> & Pick<Zone, 'x' | 'y' | 'radius' | 'ticks'>

const distanceSquared = (ax: number, ay: number, bx: number, by: number) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by)

// Pose une zone. Elle agit tout de suite, puis toutes les `period` ticks. Trop de zones : la plus ancienne disparaît.
export function spawnZone(state: RaidState, spec: ZoneSpec): Zone {
  const zone: Zone = {
    period: 30, damage: 0, damagePercent: 0, slow: 0, root: 0, stun: 0, heal: 0, pull: 0, trap: false, net: false, ...spec, timer: 0,
  }
  state.zones.push(zone)
  if (state.zones.length > MAX_ZONES) state.zones.shift()
  return zone
}

// Soigne le héros, sans dépasser sa vie maximale.
export function healHero(state: RaidState, amount: number): void {
  state.hero.hp = Math.min(state.def.maxHp, state.hero.hp + amount)
}

const inside = (state: RaidState, zone: Zone): Guardian[] =>
  state.guardians.filter((g) => g.hp > 0 && distanceSquared(g.x, g.y, zone.x, zone.y) <= zone.radius * zone.radius)

function act(state: RaidState, zone: Zone, targets: readonly Guardian[]): void {
  for (const g of targets) {
    if (g.hp <= 0) continue
    if (zone.damage > 0) damageGuardian(state, g, zone.damage, zone.damagePercent)
    if (zone.slow > 0) slowGuardian(g, zone.slow)
    if (zone.root > 0) rootGuardian(g, zone.root)
    if (zone.stun > 0) stunGuardian(g, zone.stun)
  }
  const hero = state.hero
  if (zone.heal > 0 && distanceSquared(hero.x, hero.y, zone.x, zone.y) <= zone.radius * zone.radius) healHero(state, zone.heal)
}

// Tire un gardien vers le centre, sans traverser un mur ni entrer dans le héros.
function pull(room: Room, state: RaidState, g: Guardian, zone: Zone): void {
  const dx = zone.x - g.x
  const dy = zone.y - g.y
  const len = isqrt(dx * dx + dy * dy)
  if (len === 0) return
  const move = Math.min(zone.pull, len)
  const half = GUARDIANS[g.kind].half
  const before = { x: g.x, y: g.y }
  moveBody(room, state, g, half, 'x', Math.trunc((dx * move) / len))
  moveBody(room, state, g, half, 'y', Math.trunc((dy * move) / len))
  if (boxesOverlap(g.x, g.y, half, state.hero.x, state.hero.y, state.def.half)) {
    g.x = before.x
    g.y = before.y
  }
}

// Un tick : chaque zone attire, agit si son heure est venue (ou si un gardien a marché sur le piège), puis vieillit.
export function updateZones(room: Room, state: RaidState): void {
  if (state.zones.length === 0) return
  let netFired = false
  for (const zone of state.zones) {
    if (zone.ticks <= 0) continue
    // Le Sanctuaire qui suit le héros.
    if (zone.follow) {
      zone.x = state.hero.x
      zone.y = state.hero.y
    }
    const targets = inside(state, zone)
    if (zone.pull > 0) for (const g of targets) pull(room, state, g, zone)
    if (zone.trap) {
      if (targets.length > 0) {
        act(state, zone, targets)
        zone.ticks = 0
        if (zone.net) netFired = true
        continue
      }
    } else {
      if (zone.timer <= 0) {
        act(state, zone, targets)
        zone.timer = zone.period
      }
      zone.timer--
    }
    zone.ticks--
  }
  // Pièges reliés : l'un s'est déclenché, les autres aussi, sur ce qui se trouve chez eux.
  if (netFired) {
    for (const zone of state.zones) {
      if (zone.ticks <= 0 || !zone.trap || !zone.net) continue
      act(state, zone, inside(state, zone))
      zone.ticks = 0
    }
  }
  state.zones = state.zones.filter((zone) => zone.ticks > 0)
}
