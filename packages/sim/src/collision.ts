import { TRAPS } from './content.ts'
import { UNIT } from './fixed.ts'
import type { RaidState, Room, Trap } from './types.ts'

// Géométrie partagée par le héros et les gardiens : collisions, herses, lignes de vue.
// Les coordonnées sont des unités (1 case = UNIT) ; une « boîte » est un carré de demi-côté `half` centré en (x, y).

// Le piège est-il en train d'agir ? Pointes et brasier : dans leur fenêtre dangereuse ; herse : fermée ; toile et lame :
// toujours ; mine : tant qu'elle n'a pas explosé. Un piège désarmé n'agit plus.
export function isTrapActive(trap: Trap, tick: number): boolean {
  if (trap.disabledTicks > 0) return false
  const def = TRAPS[trap.kind]
  switch (def.behavior) {
    case 'cycle':
    case 'gate':
      return (tick + trap.phase) % def.period < def.active
    case 'always':
    case 'blade':
      return true
    case 'mine':
      return !trap.spent
  }
}

export function isSolid(room: Room, state: RaidState, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= room.width || ty >= room.height) return true
  if (room.walls[ty * room.width + tx]) return true
  if (state.barricades.some((b) => b.hp > 0 && b.x === tx && b.y === ty)) return true
  return state.traps.some((t) => t.kind === 'gate' && t.x === tx && t.y === ty && isTrapActive(t, state.tick))
}

// Le rectangle du héros à cette position touche-t-il un obstacle ?
export function boxBlocked(room: Room, state: RaidState, x: number, y: number, half: number): boolean {
  for (let ty = Math.floor((y - half) / UNIT); ty <= Math.floor((y + half - 1) / UNIT); ty++) {
    for (let tx = Math.floor((x - half) / UNIT); tx <= Math.floor((x + half - 1) / UNIT); tx++) {
      if (isSolid(room, state, tx, ty)) return true
    }
  }
  return false
}


export interface Body {
  x: number
  y: number
}

// Une herse fermée sur un corps le chasse de la case par le côté libre le plus proche (à égalité : droite, gauche, bas, haut).
// Renvoie vrai s'il y avait une herse fermée sur lui. À appeler avant le déplacement, sinon la collision le rejetterait au loin.
export function ejectFromGates(room: Room, state: RaidState, body: Body, half: number): boolean {
  let crushed = false
  for (const gate of state.traps) {
    if (gate.kind !== 'gate' || !isTrapActive(gate, state.tick) || !overlapsTile(body.x, body.y, half, gate)) continue
    crushed = true
    const exits = [
      { x: (gate.x + 1) * UNIT + half, y: body.y },
      { x: gate.x * UNIT - half, y: body.y },
      { x: body.x, y: (gate.y + 1) * UNIT + half },
      { x: body.x, y: gate.y * UNIT - half },
    ]
    let best: { x: number; y: number } | null = null
    let bestDistance = Number.MAX_SAFE_INTEGER
    for (const exit of exits) {
      const distance = Math.abs(exit.x - body.x) + Math.abs(exit.y - body.y)
      if (distance < bestDistance && !boxBlocked(room, state, exit.x, exit.y, half)) {
        best = exit
        bestDistance = distance
      }
    }
    if (best) {
      body.x = best.x
      body.y = best.y
    }
  }
  return crushed
}

// Déplace un corps sur un axe ; en cas de collision, le colle contre l'obstacle.
export function moveBody(room: Room, state: RaidState, body: Body, half: number, axis: 'x' | 'y', delta: number): void {
  if (delta === 0) return
  const other = axis === 'x' ? 'y' : 'x'
  const next = body[axis] + delta
  const o0 = Math.floor((body[other] - half) / UNIT)
  const o1 = Math.floor((body[other] + half - 1) / UNIT)
  const lead = delta > 0 ? Math.floor((next + half - 1) / UNIT) : Math.floor((next - half) / UNIT)

  for (let o = o0; o <= o1; o++) {
    const blocked = axis === 'x' ? isSolid(room, state, lead, o) : isSolid(room, state, o, lead)
    if (blocked) {
      body[axis] = delta > 0 ? lead * UNIT - half : (lead + 1) * UNIT + half
      return
    }
  }
  body[axis] = next
}

export function overlapsTile(x: number, y: number, half: number, tile: { x: number; y: number }): boolean {
  return (
    x - half < (tile.x + 1) * UNIT && x + half > tile.x * UNIT &&
    y - half < (tile.y + 1) * UNIT && y + half > tile.y * UNIT
  )
}

// Deux boîtes se chevauchent-elles ?
export function boxesOverlap(ax: number, ay: number, ahalf: number, bx: number, by: number, bhalf: number): boolean {
  return Math.abs(ax - bx) < ahalf + bhalf && Math.abs(ay - by) < ahalf + bhalf
}

export function isWall(room: Room, x: number, y: number): boolean {
  return x < 0 || y < 0 || x >= room.width || y >= room.height || room.walls[y * room.width + x] === true
}

// Ligne de vue : aucun mur entre les deux points (barricades et herses ne gênent pas le regard). Échantillonnage tous les
// 250 unités, en entiers.
export function hasSight(room: Room, ax: number, ay: number, bx: number, by: number): boolean {
  const dx = bx - ax
  const dy = by - ay
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 250))
  for (let i = 1; i < steps; i++) {
    const x = ax + Math.trunc((dx * i) / steps)
    const y = ay + Math.trunc((dy * i) / steps)
    if (isWall(room, Math.floor(x / UNIT), Math.floor(y / UNIT))) return false
  }
  return true
}

// Chemin droit libre d'obstacles pleins (murs, barricades, herses fermées) : un gardien peut alors foncer sur sa cible.
export function pathClear(room: Room, state: RaidState, ax: number, ay: number, bx: number, by: number): boolean {
  const dx = bx - ax
  const dy = by - ay
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 250))
  for (let i = 1; i < steps; i++) {
    const x = ax + Math.trunc((dx * i) / steps)
    const y = ay + Math.trunc((dy * i) / steps)
    if (isSolid(room, state, Math.floor(x / UNIT), Math.floor(y / UNIT))) return false
  }
  return true
}
