import { describe, expect, test } from 'vitest'
import {
  ATTACK_COOLDOWN, HEROES, RAID_MAX_TICKS, TRAP_PERIOD, UNIT,
  createRaid, demoRoom, isTrapActive, step,
} from '@burgle-burg/sim'

// Ces tests décrivent la mécanique de base avec le héros par défaut (l'épéiste) : ses valeurs viennent de ses définitions.
const HERO_SPEED = HEROES.sword.speed
const HERO_MAX_HP = HEROES.sword.maxHp
import { IDLE, RIGHT, newRaid, runTicks } from './helpers.ts'

describe('création', () => {
  test('le héros démarre au centre de la case de départ avec tous ses points de vie', () => {
    const { state } = newRaid(['#####', '#S.T#', '#####'])
    expect(state.hero).toMatchObject({ x: 1500, y: 1500, hp: HERO_MAX_HP })
    expect(state.status).toBe('running')
    expect(state.tick).toBe(0)
  })

  test('la phase des pièges dépend de la graine et reste dans la période', () => {
    const r = demoRoom()
    const a = createRaid(r, 1).traps.map((t) => t.phase)
    expect(createRaid(r, 1).traps.map((t) => t.phase)).toEqual(a)
    const phases = new Set<number>()
    for (let seed = 0; seed < 50; seed++) {
      for (const t of createRaid(r, seed).traps) {
        expect(t.phase).toBeGreaterThanOrEqual(0)
        expect(t.phase).toBeLessThan(TRAP_PERIOD)
        phases.add(t.phase)
      }
    }
    expect(phases.size).toBeGreaterThan(10)
  })
})

describe('déplacement', () => {
  test('sans entrée, le héros ne bouge pas', () => {
    const { room, state } = newRaid(['#####', '#S.T#', '#####'])
    runTicks(room, state, IDLE, 20)
    expect(state.hero).toMatchObject({ x: 1500, y: 1500 })
  })

  test('plein axe : HERO_SPEED unités par tick', () => {
    const { room, state } = newRaid(['##########', '#S......T#', '##########'])
    runTicks(room, state, RIGHT, 10)
    expect(state.hero.x).toBe(1500 + 10 * HERO_SPEED)
  })

  test('une demi-inclinaison donne une demi-vitesse', () => {
    const { room, state } = newRaid(['##########', '#S......T#', '##########'])
    step(room, state, { mx: 63, my: 0, attack: false })
    expect(state.hero.x - 1500).toBe(Math.trunc((63 * HERO_SPEED) / 127))
  })

  test('la diagonale n’est pas plus rapide que la ligne droite', () => {
    const open = ['##########', '#S.......#', '#........#', '#........#', '#........#', '#........#', '#.......T#', '##########']
    const { room, state } = newRaid(open)
    runTicks(room, state, { mx: 127, my: 127, attack: false }, 10)
    const dx = state.hero.x - 1500
    const dy = state.hero.y - 1500
    expect(dx).toBe(dy)
    const straight = 10 * HERO_SPEED
    expect(dx * dx + dy * dy).toBeGreaterThan(straight * straight * 0.98)
    expect(dx * dx + dy * dy).toBeLessThan(straight * straight * 1.02)
  })

  test('un mur arrête le héros collé contre lui', () => {
    const { room, state } = newRaid(['#####', '#S.#T', '#####'])
    runTicks(room, state, RIGHT, 40)
    expect(state.hero.x).toBe(3 * UNIT - 300)
    expect(state.hero.y).toBe(1500)
  })

  test('le héros ne sort pas par le haut', () => {
    const { room, state } = newRaid(['#####', '#S.T#', '#####'])
    runTicks(room, state, { mx: 0, my: -127, attack: false }, 40)
    expect(state.hero.y).toBe(UNIT + 300)
  })

  test('en diagonale contre un mur, le héros glisse le long du mur', () => {
    const { room, state } = newRaid(['#####', '#S..#', '#...#', '#...#', '#..T#', '#####'])
    runTicks(room, state, { mx: -127, my: 127, attack: false }, 20)
    expect(state.hero.x).toBe(UNIT + 300)
    expect(state.hero.y).toBeGreaterThan(2500)
  })

  test('les entrées hors bornes ou invalides sont ramenées à des entiers bornés', () => {
    const { room, state } = newRaid(['##########', '#S......T#', '##########'])
    step(room, state, { mx: 9999, my: Number.NaN, attack: false })
    expect(state.hero.x).toBe(1500 + HERO_SPEED)
    expect(state.hero.y).toBe(1500)
  })
})

describe('attaque et barricade', () => {
  const corridor = ['######', '#SB.T#', '######']

  test('la barricade bloque le passage', () => {
    const { room, state } = newRaid(corridor)
    runTicks(room, state, RIGHT, 20)
    expect(state.hero.x).toBe(2 * UNIT - 300)
  })

  test('deux coups la détruisent, avec un temps de recharge entre les coups', () => {
    const { room, state } = newRaid(corridor)
    runTicks(room, state, RIGHT, 20)
    const attack = { mx: 0, my: 0, attack: true }
    runTicks(room, state, attack, 1)
    expect(state.barricades[0]?.hp).toBe(1)
    runTicks(room, state, attack, ATTACK_COOLDOWN - 1)
    expect(state.barricades[0]?.hp).toBe(1)
    runTicks(room, state, attack, 1)
    expect(state.barricades[0]?.hp).toBe(0)
  })

  test('une fois détruite, le passage est libre jusqu’au trésor', () => {
    const { room, state } = newRaid(corridor)
    runTicks(room, state, { mx: 127, my: 0, attack: true }, 80)
    expect(state.status).toBe('won')
  })

  test('hors de portée, l’attaque ne touche pas', () => {
    const { room, state } = newRaid(['##########', '#S.....B.T', '##########'])
    runTicks(room, state, { mx: 0, my: 0, attack: true }, 30)
    expect(state.barricades[0]?.hp).toBe(2)
  })
})

describe('piège', () => {
  const trapRoom = ['######', '#S^.T#', '######']

  function onTrap() {
    const raid = newRaid(trapRoom)
    const trap = raid.state.traps[0]
    if (!trap) throw new Error('piège absent')
    trap.phase = 0
    raid.state.hero.x = 2500
    return raid
  }

  test('actif la première moitié de la période, inactif la seconde', () => {
    const { state } = onTrap()
    const trap = state.traps[0]!
    expect(isTrapActive(trap, 0)).toBe(true)
    expect(isTrapActive(trap, 29)).toBe(true)
    expect(isTrapActive(trap, 30)).toBe(false)
    expect(isTrapActive(trap, 59)).toBe(false)
    expect(isTrapActive(trap, 60)).toBe(true)
  })

  test('inflige des dégâts, puis laisse un court répit au héros', () => {
    const { room, state } = onTrap()
    runTicks(room, state, IDLE, 1)
    expect(state.hero.hp).toBe(HERO_MAX_HP - 10)
    runTicks(room, state, IDLE, 14)
    expect(state.hero.hp).toBe(HERO_MAX_HP - 10)
    runTicks(room, state, IDLE, 1)
    expect(state.hero.hp).toBe(HERO_MAX_HP - 20)
  })

  test('ne blesse pas quand il est inactif', () => {
    const { room, state } = onTrap()
    runTicks(room, state, IDLE, 16)
    expect(state.hero.hp).toBe(HERO_MAX_HP - 20)
    runTicks(room, state, IDLE, 44)
    expect(state.hero.hp).toBe(HERO_MAX_HP - 20)
    runTicks(room, state, IDLE, 1)
    expect(state.hero.hp).toBe(HERO_MAX_HP - 30)
  })

  test('ne blesse pas un héros qui ne le touche pas', () => {
    const { room, state } = newRaid(trapRoom)
    state.traps[0]!.phase = 0
    runTicks(room, state, IDLE, 60)
    expect(state.hero.hp).toBe(HERO_MAX_HP)
  })
})

describe('fin du raid', () => {
  test('victoire en atteignant la case du trésor', () => {
    const { room, state } = newRaid(['#####', '#S.T#', '#####'])
    runTicks(room, state, RIGHT, 40)
    expect(state.status).toBe('won')
    expect(state.tick).toBeLessThan(40)
  })

  test('mort quand les points de vie tombent à zéro', () => {
    const { room, state } = newRaid(['######', '#S^^T#', '######'])
    for (const t of state.traps) t.phase = 0
    state.hero.x = 2500
    runTicks(room, state, IDLE, 1000)
    expect(state.status).toBe('dead')
    expect(state.hero.hp).toBe(0)
    expect(state.tick).toBeLessThan(1000)
  })

  test('temps écoulé sans rien faire', () => {
    const { room, state } = newRaid(['#####', '#S.T#', '#####'])
    runTicks(room, state, IDLE, RAID_MAX_TICKS + 100)
    expect(state.status).toBe('timeout')
    expect(state.tick).toBe(RAID_MAX_TICKS)
    expect(state.hero.hp).toBe(HERO_MAX_HP)
  })

  test('une fois fini, la simulation ne bouge plus', () => {
    const { room, state } = newRaid(['#####', '#S.T#', '#####'])
    runTicks(room, state, RIGHT, 40)
    const frozen = JSON.stringify(state)
    runTicks(room, state, RIGHT, 40)
    expect(JSON.stringify(state)).toBe(frozen)
  })
})
