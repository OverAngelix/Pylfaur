import { INPUT_AXIS_MAX, TICK_RATE, createRaid, parseRoom, step } from '@pylfaur/sim'
import type { HeroBuild, HeroId, RaidInput, RaidState, Room } from '@pylfaur/sim'
import { raidEvents, snapshotRaid } from '../game/raid-events.ts'
import type { RaidEvent, RaidEventKind } from '../game/raid-events.ts'

// Un effet se regarde en situation : un petit raid scripté, joué par la vraie simulation, qui provoque l'événement voulu.

type Play = (tick: number) => Partial<RaidInput>

export interface EffectDemo {
  id: string
  label: string
  group: 'Épéiste' | 'Archer' | 'Mage' | 'Pièges' | 'Gardiens' | 'Fin du raid'
  hero: HeroId
  // Compétences équipées et talents de la démonstration (le build de base sinon).
  build?: HeroBuild
  rows: readonly string[]
  // Événement que ce raid doit provoquer (vérifié par les tests).
  shows: RaidEventKind
  seconds: number
  play?: Play
  setup?: (state: RaidState) => void
}

// Salle de 7 × 5 cases de sol : le héros part de (2, 3), face à l'est. `row` : la rangée du héros à partir de sa droite.
const hall = (row: string, above = '', below = ''): string[] => [
  '###########',
  '#........T#',
  `#..${above.padEnd(7, '.')}#`,
  `#.S${row.padEnd(7, '.')}#`,
  `#..${below.padEnd(7, '.')}#`,
  '###########',
]

const attack: Play = (tick) => ({ attack: tick % 30 < 2 })
const skill = (n: number, at = 8): Play => (tick) => ({ skill: tick === at ? n : 0 })
const walk = (mx: number, my: number, ticks: number, from = 8): Play => (tick) => (tick >= from && tick < from + ticks ? { mx, my } : {})
const east = INPUT_AXIS_MAX

// Un build qui équipe cette compétence de l'archer, sans passer par l'arbre.
const equip = (slot: 0 | 1 | 2, option: number, talents: string[] = []): HeroBuild => ({
  slots: [slot === 0 ? option : 0, slot === 1 ? option : 0, slot === 2 ? option : 0],
  talents,
})

const hurt = (index: number, hp: number) => (state: RaidState) => void (state.guardians[index]!.hp = hp)

export const EFFECT_DEMOS: readonly EffectDemo[] = [
  { id: 'swing', label: 'Coup d’épée', group: 'Épéiste', hero: 'sword', rows: hall('B'), shows: 'swing', seconds: 2, play: attack },
  { id: 'whirlwind', label: 'Tourbillon', group: 'Épéiste', hero: 'sword', rows: hall('B', 'B', 'B'), shows: 'whirlwind', seconds: 2, play: skill(1) },
  { id: 'guard', label: 'Garde', group: 'Épéiste', hero: 'sword', rows: hall('..1'), shows: 'guard', seconds: 2.5, play: skill(2) },
  { id: 'charge', label: 'Charge', group: 'Épéiste', hero: 'sword', rows: hall(''), shows: 'charge', seconds: 1.8, play: skill(3) },
  { id: 'quake', label: 'Séisme', group: 'Épéiste', hero: 'sword', build: equip(0, 1), rows: hall('.1', '.1', '.1'), shows: 'quake', seconds: 2.5, play: skill(1) },
  { id: 'deathblow', label: 'Frappe fatale', group: 'Épéiste', hero: 'sword', build: equip(0, 2), rows: hall('1'), shows: 'deathblow', seconds: 2.5, play: skill(1) },
  { id: 'secondwind', label: 'Second souffle', group: 'Épéiste', hero: 'sword', build: equip(1, 1), rows: hall(''), shows: 'secondwind', seconds: 2.2, play: skill(2), setup: (state) => void (state.hero.hp = 40) },
  { id: 'bloodlust', label: 'Soif de sang', group: 'Épéiste', hero: 'sword', build: equip(1, 2), rows: hall('1'), shows: 'bloodlust', seconds: 3, play: (tick) => ({ skill: tick === 8 ? 2 : 0, attack: tick > 20 && tick % 18 < 2 }) },
  { id: 'fury', label: 'Fureur', group: 'Épéiste', hero: 'sword', build: equip(2, 1), rows: hall('1'), shows: 'fury', seconds: 3, play: (tick) => ({ skill: tick === 8 ? 3 : 0, attack: tick > 20 && tick % 10 < 2 }) },
  { id: 'divine', label: 'Éveil des sentinelles', group: 'Épéiste', hero: 'sword', build: equip(2, 2), rows: hall('...1'), shows: 'divine', seconds: 5, play: skill(3) },
  { id: 'arrow', label: 'Flèche', group: 'Archer', hero: 'archer', rows: hall('..B'), shows: 'arrow', seconds: 2, play: attack },
  { id: 'roll', label: 'Roulade', group: 'Archer', hero: 'archer', rows: hall(''), shows: 'roll', seconds: 1.8, play: skill(1) },
  { id: 'volley', label: 'Salve', group: 'Archer', hero: 'archer', rows: hall('..B', '.B', '...B'), shows: 'volley', seconds: 2.5, play: skill(2) },
  { id: 'disarm', label: 'Désamorçage', group: 'Archer', hero: 'archer', rows: hall('.^', '^', '.F'), shows: 'disarm', seconds: 2.5, play: skill(3) },
  { id: 'retreat', label: 'Repli', group: 'Archer', hero: 'archer', build: equip(0, 1), rows: hall('...5'), shows: 'retreat', seconds: 2.2, play: skill(1) },
  { id: 'camouflage', label: 'Camouflage', group: 'Archer', hero: 'archer', build: equip(0, 2), rows: hall('..1'), shows: 'camouflage', seconds: 3, play: skill(1) },
  { id: 'bind', label: 'Flèche entravante', group: 'Archer', hero: 'archer', build: equip(1, 1), rows: hall('...5'), shows: 'bind', seconds: 3, play: (tick) => ({ skill: tick === 8 ? 2 : 0, attack: tick > 14 && tick % 18 < 2 }) },
  { id: 'thunder', label: 'Colère de foudre', group: 'Archer', hero: 'archer', build: equip(1, 2), rows: hall('..5.5', '', ''), shows: 'thunder', seconds: 2.5, play: skill(2) },
  { id: 'huntertrap', label: 'Piège de chasseur', group: 'Archer', hero: 'archer', build: equip(2, 1), rows: hall('....5'), shows: 'huntertrap', seconds: 4.5, play: skill(3) },
  { id: 'poison', label: 'Flèche de poison', group: 'Archer', hero: 'archer', build: equip(2, 2), rows: hall('..5', '.5', '.5'), shows: 'poison', seconds: 4.5, play: skill(3) },
  { id: 'frostnova', label: 'Nova de givre', group: 'Mage', hero: 'mage', build: equip(0, 1), rows: hall('..1', '.1', '.1'), shows: 'frostnova', seconds: 3, play: skill(1) },
  { id: 'chainlightning', label: 'Chaîne d’éclair', group: 'Mage', hero: 'mage', build: equip(0, 2), rows: hall('', '.1...1.', '...1...'), shows: 'chainlightning', seconds: 2.5, play: skill(1) },
  { id: 'rift', label: 'Faille', group: 'Mage', hero: 'mage', build: equip(1, 1), rows: hall('...1', '...1', '..1'), shows: 'rift', seconds: 3, play: skill(2) },
  { id: 'dominate', label: 'Emprise', group: 'Mage', hero: 'mage', build: equip(1, 2), rows: hall('..1.1'), shows: 'dominate', seconds: 5, play: skill(2) },
  { id: 'sanctuary', label: 'Sanctuaire', group: 'Mage', hero: 'mage', build: equip(2, 1), rows: hall('...1'), shows: 'sanctuary', seconds: 5, play: skill(3), setup: (state) => void (state.hero.hp = 60) },
  { id: 'timebreak', label: 'Brise-temps', group: 'Mage', hero: 'mage', build: equip(2, 2), rows: hall('...1', '..1', '.1'), shows: 'timebreak', seconds: 4, play: skill(3) },
  { id: 'bolt', label: 'Trait magique', group: 'Mage', hero: 'mage', rows: hall('.BB'), shows: 'bolt', seconds: 2, play: attack },
  { id: 'fireball', label: 'Boule de feu', group: 'Mage', hero: 'mage', rows: hall('...B', '...B', '...B'), shows: 'fireball', seconds: 2.5, play: skill(1) },
  { id: 'blink', label: 'Flash', group: 'Mage', hero: 'mage', rows: hall(''), shows: 'blink', seconds: 2.2, play: skill(2) },
  { id: 'barrier', label: 'Barrière', group: 'Mage', hero: 'mage', rows: hall('.1'), shows: 'barrier-hit', seconds: 4, play: skill(3) },
  { id: 'explosion', label: 'Mine', group: 'Pièges', hero: 'sword', rows: hall('.X'), shows: 'explosion', seconds: 2.5, play: walk(east, 0, 20) },
  { id: 'spikes', label: 'Pointes', group: 'Pièges', hero: 'sword', rows: hall('.^', '.^', '.^'), shows: 'spikes', seconds: 4 },
  { id: 'fire', label: 'Brasier', group: 'Pièges', hero: 'sword', rows: hall('..F'), shows: 'fire', seconds: 4 },
  { id: 'gate', label: 'Herse', group: 'Pièges', hero: 'sword', rows: hall('.H', '.H', '.H'), shows: 'gate-close', seconds: 5 },
  { id: 'blade', label: 'Lame', group: 'Pièges', hero: 'sword', rows: hall('..W'), shows: 'blade', seconds: 4 },
  { id: 'glue', label: 'Toile', group: 'Pièges', hero: 'sword', rows: hall('G'), shows: 'glue', seconds: 2, play: walk(east, 0, 20) },
  { id: 'enemy-arrow', label: 'Tir d’archer', group: 'Gardiens', hero: 'sword', rows: hall('...2'), shows: 'enemy-arrow', seconds: 3 },
  { id: 'enemy-bolt', label: 'Sort du mage noir', group: 'Gardiens', hero: 'sword', rows: hall('...6'), shows: 'enemy-bolt', seconds: 3 },
  { id: 'enemy-swing', label: 'Coup de gardien', group: 'Gardiens', hero: 'sword', rows: hall('.1'), shows: 'enemy-swing', seconds: 3 },
  { id: 'heal', label: 'Soin du mage blanc', group: 'Gardiens', hero: 'sword', rows: hall('...1', '....3'), shows: 'heal', seconds: 3.5, setup: hurt(1, 10) },
  { id: 'enemy-down', label: 'Gardien vaincu', group: 'Gardiens', hero: 'sword', rows: hall('1'), shows: 'enemy-down', seconds: 2.5, play: attack, setup: hurt(0, 10) },
  { id: 'victory', label: 'Victoire', group: 'Fin du raid', hero: 'sword', rows: ['#######', '#.....#', '#.S.T.#', '#.....#', '#######'], shows: 'victory', seconds: 4, play: walk(east, 0, 40) },
  { id: 'defeat', label: 'Défaite', group: 'Fin du raid', hero: 'sword', rows: hall('.X'), shows: 'defeat', seconds: 4, play: walk(east, 0, 20), setup: (state) => void (state.hero.hp = 1) },
]

export const findDemo = (id: string): EffectDemo | undefined => EFFECT_DEMOS.find((demo) => demo.id === id)

// Le raid d'une démonstration, avancé tick par tick.
export class DemoRun {
  readonly room: Room
  readonly state: RaidState
  previous: { x: number; y: number }

  constructor(readonly demo: EffectDemo) {
    this.room = parseRoom([...demo.rows])
    this.state = createRaid(this.room, 1, demo.hero, demo.build)
    demo.setup?.(this.state)
    this.previous = { x: this.state.hero.x, y: this.state.hero.y }
  }

  // Terminé quand la durée prévue est écoulée (un raid gagné ou perdu n'avance plus, mais ses effets se jouent encore).
  get done(): boolean {
    return this.ticks >= this.demo.seconds * TICK_RATE
  }

  private ticks = 0

  tick(): RaidEvent[] {
    const input = { mx: 0, my: 0, attack: false, ...this.demo.play?.(this.ticks) }
    this.ticks++
    this.previous = { x: this.state.hero.x, y: this.state.hero.y }
    const before = snapshotRaid(this.state)
    step(this.room, this.state, input)
    return raidEvents(before, this.state)
  }
}
