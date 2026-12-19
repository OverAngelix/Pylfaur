import { describe, expect, test } from 'vitest'
import { INPUT_AXIS_MAX, REPLAY_VERSION, UNIT, demoRoom, emptyModularCastle, emptyRoomCastle, parseRoom, runRaid } from '@pylfaur/sim'
import type { Replay } from '@pylfaur/sim'
import { ReplayPlayback } from '../../client/src/game/replay-playback.ts'
import { RoomFog, createRoomFog, fogZones } from '../../client/src/scene/room-fog.ts'

// Château modulable par défaut : quatre salles carrées en carré (cases 0, 1, 4 et 5 de la grille 4 × 4), départ à gauche de la case 0.
const castle = parseRoom(emptyModularCastle().rows)
const SLOT = { first: 0, second: 1, below: 4 }
// Porte entre la case 0 et la case 1 : au milieu de leur séparation.
const DOOR = { x: 8, y: 3 }

describe('zones du brouillard', () => {
  test('une zone par salle occupée, les emplacements vides n’en ont pas', () => {
    expect(fogZones(castle).map((z) => z.slot)).toEqual([0, 1, 4, 5])
    expect(fogZones(castle)[1]).toMatchObject({ x: 9, y: 1, width: 7, height: 5 })
  })

  test('le carré de 2 × 2 salles de la version 4 a ses quatre zones', () => {
    const room = parseRoom(emptyRoomCastle().rows)
    expect(fogZones(room).map((z) => z.slot)).toEqual([0, 1, 2, 3])
  })

  test('un ancien plan (grille libre) et la salle de démonstration n’ont pas de brouillard', () => {
    expect(fogZones(demoRoom())).toEqual([])
    expect(createRoomFog(demoRoom())).toBeNull()
    expect(createRoomFog(castle)).not.toBeNull()
  })
})

describe('révélation des salles', () => {
  test('au départ, seule la salle du départ est découverte', () => {
    const fog = new RoomFog(castle)
    expect(fog.isRevealed(SLOT.first, 0)).toBe(true)
    expect(fog.isRevealed(SLOT.second, 0)).toBe(false)
    expect(fog.isRevealed(SLOT.below, 0)).toBe(false)
  })

  test('entrer dans une salle la découvre à partir de ce tick, pas avant', () => {
    const fog = new RoomFog(castle)
    fog.visit(12, 3, 40)
    expect(fog.isRevealed(SLOT.second, 39)).toBe(false)
    expect(fog.isRevealed(SLOT.second, 40)).toBe(true)
    expect(fog.isRevealed(SLOT.second, 500)).toBe(true)
  })

  test('poser le pied sur une porte découvre les salles qu’elle relie', () => {
    const fog = new RoomFog(castle)
    expect(fog.slotAt(DOOR.x, DOOR.y)).toBe(-1)
    fog.visit(DOOR.x, DOOR.y, 12)
    expect(fog.isRevealed(SLOT.second, 12)).toBe(true)
    expect(fog.isRevealed(SLOT.below, 12)).toBe(false)
  })

  test('une visite plus ancienne (replay qui rejoue) remplace la plus récente', () => {
    const fog = new RoomFog(castle)
    fog.visit(12, 3, 90)
    fog.visit(12, 3, 60)
    expect(fog.isRevealed(SLOT.second, 70)).toBe(true)
  })

  test('la position se lit en unités de la simulation', () => {
    const fog = new RoomFog(castle)
    expect(fog.isHiddenAt(12 * UNIT + UNIT / 2, 3 * UNIT, 0)).toBe(true)
    fog.visitAt(12 * UNIT + UNIT / 2, 3 * UNIT, 5)
    expect(fog.isHiddenAt(12 * UNIT + UNIT / 2, 3 * UNIT, 5)).toBe(false)
  })

  test('murs, séparations, portes et emplacements vides ne sont jamais cachés', () => {
    const fog = new RoomFog(castle)
    expect(fog.isHiddenCell(0, 0, 0)).toBe(false)
    expect(fog.isHiddenCell(DOOR.x, DOOR.y, 0)).toBe(false)
    expect(fog.isHiddenCell(8, 1, 0)).toBe(false)
    // Case 2 de la grille : emplacement vide.
    expect(fog.isHiddenCell(18, 3, 0)).toBe(false)
    expect(fog.isHiddenCell(12, 3, 0)).toBe(true)
  })

  test('reset recouvre tout sauf la salle du départ', () => {
    const fog = new RoomFog(castle)
    fog.visit(12, 3, 5)
    fog.reset()
    expect(fog.isRevealed(SLOT.second, 100)).toBe(false)
    expect(fog.isRevealed(SLOT.first, 0)).toBe(true)
  })

  test('showAll montre tout le château (vue d’ensemble du replay)', () => {
    const fog = new RoomFog(castle)
    fog.showAll = true
    expect(fog.isHiddenCell(12, 3, 0)).toBe(false)
    fog.showAll = false
    expect(fog.isHiddenCell(12, 3, 0)).toBe(true)
  })
})

describe('brouillard d’un replay', () => {
  // Le héros part tout droit vers la droite : il franchit la porte et entre dans la deuxième salle.
  const walk: Replay = { version: REPLAY_VERSION, hero: 'sword', seed: 1, inputs: [{ tick: 0, mx: INPUT_AXIS_MAX, my: 0, attack: false }] }
  const duration = runRaid(castle, walk).ticks

  test('un saut en avant note quand chaque salle a été découverte, un retour en arrière la recouvre', () => {
    const playback = new ReplayPlayback(castle, walk, duration)
    const fog = new RoomFog(castle)
    playback.fog = fog
    playback.seek(duration)
    expect(fog.isRevealed(SLOT.second, duration)).toBe(true)
    expect(fog.isRevealed(SLOT.second, 0)).toBe(false)
    playback.seek(0)
    expect(fog.isHiddenCell(12, 3, playback.state.tick)).toBe(true)
    playback.seek(duration)
    expect(fog.isHiddenCell(12, 3, playback.state.tick)).toBe(false)
  })
})
