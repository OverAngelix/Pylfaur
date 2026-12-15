import { describe, expect, test } from 'vitest'
import {
  GUARDIAN_KINDS, GUARDIANS, KILL_XP, MAX_HERO_LEVEL, RAID_XP_LOSS, RAID_XP_MIN_TICKS, RAID_XP_WIN, REPLAY_VERSION, TICK_RATE, XP_BOOST, emptyKills, heroLevel, heroLevelCap,
  heroProgress, levelFromXp, raidExperience, raidKills, runRaid, runRaidReport, xpForLevel, xpToNext,
} from '@pylfaur/sim'
import type { GuardianKind, KillCount, Replay } from '@pylfaur/sim'
import { newRaid, room } from './helpers.ts'

const kills = (over: Partial<KillCount> = {}): KillCount => ({ ...emptyKills(), ...over })

describe('expérience d’un raid', () => {
  // Valeurs avant le réglage provisoire XP_BOOST, qui multiplie tout.
  const xp = (outcome: Parameters<typeof raidExperience>[0]) => raidExperience(outcome) / XP_BOOST

  test('victoire : 30, sans les 10 de la défaite ; + par ennemi vaincu', () => {
    expect([RAID_XP_LOSS, RAID_XP_WIN, RAID_XP_MIN_TICKS]).toEqual([10, 30, 10 * TICK_RATE])
    expect(xp({ status: 'won', ticks: 600, kills: kills() })).toBe(30)
    expect(xp({ status: 'won', ticks: 600, kills: kills({ soldier: 2, chief: 1 }) })).toBe(30 + 4 + 10)
    // Gagner en moins de 10 secondes rapporte autant : la durée n'entre pas dans une victoire.
    expect(xp({ status: 'won', ticks: 100, kills: kills() })).toBe(30)
  })

  test('défaite (mort ou temps écoulé) : 10 si le joueur est resté au moins 10 secondes, les ennemis vaincus en plus', () => {
    expect(xp({ status: 'timeout', ticks: 4500, kills: kills() })).toBe(10)
    expect(xp({ status: 'dead', ticks: RAID_XP_MIN_TICKS, kills: kills({ bowman: 1 }) })).toBe(10 + 3)
  })

  test('mourir avant 10 secondes ne donne pas les 10 : rien tant qu’aucun ennemi n’est tombé', () => {
    expect(xp({ status: 'dead', ticks: RAID_XP_MIN_TICKS - 1, kills: kills() })).toBe(0)
    expect(xp({ status: 'dead', ticks: 20, kills: kills({ soldier: 1 }) })).toBe(2)
  })

  test('le réglage provisoire multiplie tout le gain, et vaut 1 le jour où on l’enlève', () => {
    expect(XP_BOOST).toBeGreaterThanOrEqual(1)
    expect(raidExperience({ status: 'won', ticks: 600, kills: kills({ soldier: 1 }) })).toBe((30 + 2) * XP_BOOST)
  })

  test('un ennemi vaut d’autant plus qu’il est dangereux, du simple soldat au chef', () => {
    expect(KILL_XP).toEqual({ soldier: 2, bowman: 3, priest: 3, shield: 4, darkmage: 5, chief: 10 })
    expect(Object.keys(KILL_XP).sort()).toEqual([...GUARDIAN_KINDS].sort())
    expect(KILL_XP.chief).toBe(Math.max(...Object.values(KILL_XP)))
    expect(KILL_XP.soldier).toBe(Math.min(...Object.values(KILL_XP)))
  })

  test('les ennemis comptés sont ceux dont les points de vie sont à zéro', () => {
    const rows = ['###########', `#S${GUARDIANS.soldier.char}${GUARDIANS.soldier.char}${GUARDIANS.chief.char}....T#`, '###########']
    const { state } = newRaid(rows)
    expect(raidKills(state)).toEqual(kills())
    state.guardians[0]!.hp = 0
    state.guardians[2]!.hp = 0
    expect(raidKills(state)).toEqual(kills({ soldier: 1, chief: 1 }))
  })
})

describe('niveaux', () => {
  test('passer au niveau suivant demande 40 + 12 × le niveau actuel', () => {
    expect([xpToNext(1), xpToNext(2), xpToNext(49)]).toEqual([52, 64, 628])
  })

  test('expérience totale pour atteindre chaque niveau', () => {
    expect([1, 2, 3, 5, 6].map(xpForLevel)).toEqual([0, 52, 116, 280, 380])
    expect(xpForLevel(MAX_HERO_LEVEL)).toBe(16660)
    expect([0, -4, 400].map(xpForLevel)).toEqual([0, 0, 16660])
    for (let level = 2; level <= MAX_HERO_LEVEL; level++) expect(xpForLevel(level)).toBeGreaterThan(xpForLevel(level - 1))
  })

  test('niveau selon l’expérience : aux bornes exactes, et jamais au-delà de 50', () => {
    expect([0, 51, 52, 115, 116, 279, 280].map(levelFromXp)).toEqual([1, 1, 2, 2, 3, 4, 5])
    expect([16659, 16660, 1e9].map(levelFromXp)).toEqual([49, 50, 50])
    for (let level = 1; level <= MAX_HERO_LEVEL; level++) expect(levelFromXp(xpForLevel(level))).toBe(level)
  })

  test('plafond : 5 niveaux de héros par niveau de château, jusqu’à 50', () => {
    expect([1, 2, 5, 10].map(heroLevelCap)).toEqual([5, 10, 25, 50])
    expect([11, 99].map(heroLevelCap)).toEqual([50, 50])
    expect(heroLevelCap(0)).toBe(5)
  })

  test('le niveau est celui de l’expérience, retenu par le plafond du château', () => {
    expect(heroLevel(0, 1)).toBe(1)
    expect(heroLevel(300, 1)).toBe(5)
    expect(heroLevel(5000, 1)).toBe(5)
    expect(heroLevel(5000, 4)).toBe(20)
    expect(heroLevel(5000, 10)).toBe(levelFromXp(5000))
  })

  test('barre d’expérience : avancée dans le niveau, ce qu’il faut pour le suivant', () => {
    expect(heroProgress(0, 1)).toEqual({ xp: 0, level: 1, cap: 5, xpInLevel: 0, xpForNext: 52, blocked: false })
    expect(heroProgress(80, 1)).toEqual({ xp: 80, level: 2, cap: 5, xpInLevel: 28, xpForNext: 64, blocked: false })
  })

  test('plafonné par le château : la barre est pleine, l’expérience est gardée, et il le dit', () => {
    const p = heroProgress(500, 1)
    expect(p).toEqual({ xp: 500, level: 5, cap: 5, xpInLevel: 100, xpForNext: 100, blocked: true })
    // Le château monte : le héros rattrape ses niveaux avec l’expérience déjà gagnée.
    expect(heroProgress(500, 2)).toMatchObject({ level: levelFromXp(500), blocked: false })
    expect(levelFromXp(500)).toBe(7)
  })

  test('au niveau maximum, plus rien à gagner', () => {
    expect(heroProgress(20000, 10)).toEqual({ xp: 20000, level: 50, cap: 50, xpInLevel: 0, xpForNext: 0, blocked: false })
  })

  test('un niveau atteint pile : barre à zéro', () => {
    expect(heroProgress(52, 10)).toMatchObject({ level: 2, xpInLevel: 0, xpForNext: 64 })
  })
})

describe('rejeu avec ennemis vaincus', () => {
  const duel = (kind: GuardianKind) => {
    const r = room(['#########', `#S${GUARDIANS[kind].char}....T#`, '#########'])
    // Le héros reste en place et frappe devant lui ; le gardien, collé à lui, finit par tomber (ou le héros).
    const replay: Replay = { version: REPLAY_VERSION, hero: 'sword', seed: 1, inputs: [{ tick: 0, mx: 0, my: 0, attack: true }] }
    return { r, replay }
  }

  test('runRaidReport donne le même résultat que runRaid, plus les ennemis vaincus', () => {
    const { r, replay } = duel('soldier')
    const report = runRaidReport(r, replay)
    expect(report.result).toEqual(runRaid(r, replay))
    expect(report.kills).toEqual(kills({ soldier: 1 }))
    expect(raidExperience({ ...report.result, kills: report.kills })).toBeGreaterThanOrEqual(KILL_XP.soldier)
  })

  test('sans ennemi vaincu : aucun décompte', () => {
    const r = room(['#######', '#S...T#', '#######'])
    const report = runRaidReport(r, { version: REPLAY_VERSION, hero: 'sword', seed: 1, inputs: [] })
    expect(report.kills).toEqual(emptyKills())
    expect(report.result.status).toBe('timeout')
  })
})
