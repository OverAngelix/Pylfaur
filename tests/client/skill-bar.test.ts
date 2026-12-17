import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { HERO_IDS, HEROES, TICK_RATE, createRaid, demoRoom } from '@pylfaur/sim'
import { HERO_INFO, skillInfo } from '../../client/src/hero-info.ts'
import { SkillBar } from '../../client/src/ui/skill-bar.ts'

const EXTRA = { retreat: skillInfo('archer', 'retreat')!.icon, poison: skillInfo('archer', 'poison')!.icon }
let root: HTMLElement
let bar: SkillBar
const buttons = () => [...root.querySelectorAll<HTMLButtonElement>('[data-skill]')]

function press(button: HTMLElement, pointerId: number, type: 'pointerdown' | 'pointerup' | 'pointercancel' | 'pointerleave' = 'pointerdown') {
  const event = new Event(type, { bubbles: true, cancelable: true }) as Event & { pointerId: number }
  event.pointerId = pointerId
  button.dispatchEvent(event)
}

beforeEach(() => {
  root = document.createElement('div')
  document.body.append(root)
  bar = new SkillBar(root, 'sword')
})
afterEach(() => {
  bar.dispose()
  root.remove()
})

describe('SkillBar : la compétence équipée', () => {
  test('la barre montre la compétence équipée, pas celle de base, et revient à la base quand on la remet', () => {
    const archer = new SkillBar(root, 'archer')
    const names = () => [...root.querySelectorAll('.skill-button .skill-name')].slice(-3).map((n) => n.textContent)
    const icons = () => [...root.querySelectorAll('.skill-button .skill-icon svg')].slice(-3).map((n) => n.getAttribute('data-icon'))
    const equipped = createRaid(demoRoom(), 1, 'archer', { slots: [1, 0, 2], talents: ['roll.cd', 'roll.p1', 'retreat', 'disarm.cd', 'disarm.p1', 'disarm.p2', 'disarm.nB', 'poison'] })
    archer.update(equipped)
    expect(names()).toEqual(['Repli', 'Salve', 'Flèche de poison'])
    expect(icons()).toEqual([EXTRA.retreat, HERO_INFO.archer.skills[1].icon, EXTRA.poison])
    archer.update(createRaid(demoRoom(), 1, 'archer'))
    expect(names()).toEqual(HERO_INFO.archer.skills.map((s) => s.name))
    archer.dispose()
  })
})

describe('SkillBar', () => {
  test('chaque bouton porte l’icône SVG de sa compétence', () => {
    new SkillBar(root, 'mage')
    const icons = [...root.querySelectorAll('.skill-button .skill-icon svg')].map((n) => n.getAttribute('data-icon'))
    expect(icons.slice(-3)).toEqual(HERO_INFO.mage.skills.map((s) => s.icon))
  })

  test('trois boutons numérotés avec le nom des compétences du héros', () => {
    expect(buttons()).toHaveLength(3)
    expect(buttons().map((b) => b.querySelector('.skill-key')?.textContent)).toEqual(['1', '2', '3'])
    expect(buttons().map((b) => b.querySelector('.skill-name')?.textContent)).toEqual(HERO_INFO.sword.skills.map((s) => s.name))
  })

  test.each(HERO_IDS)('les noms suivent la classe (%s)', (hero) => {
    const other = new SkillBar(root, hero)
    const names = [...other.element.querySelectorAll('[data-skill] .skill-name')].map((n) => n.textContent)
    expect(names).toEqual(HERO_INFO[hero].skills.map((s) => s.name))
    other.dispose()
  })

  test('aucune compétence demandée au départ', () => {
    expect(bar.read()).toBe(0)
  })

  test('appuyer sur un bouton demande sa compétence, le relâcher la retire', () => {
    press(buttons()[1]!, 1)
    expect(bar.read()).toBe(2)
    bar.acknowledge()
    press(buttons()[1]!, 1, 'pointerup')
    expect(bar.read()).toBe(0)
  })

  test('deux doigts : le dernier appuyé l’emporte, puis on revient au premier', () => {
    press(buttons()[0]!, 1)
    press(buttons()[2]!, 2)
    expect(bar.read()).toBe(3)
    bar.acknowledge()
    press(buttons()[2]!, 2, 'pointerup')
    expect(bar.read()).toBe(1)
  })

  test('un toucher plus court qu’un tick reste en attente jusqu’à ce que la simulation l’ait vu', () => {
    press(buttons()[2]!, 1)
    press(buttons()[2]!, 1, 'pointerup')
    expect(bar.read()).toBe(3)
    bar.acknowledge()
    expect(bar.read()).toBe(0)
  })

  test('un bouton tenu reste lu après l’acquittement', () => {
    press(buttons()[0]!, 1)
    bar.acknowledge()
    expect(bar.read()).toBe(1)
  })

  test.each(['pointercancel', 'pointerleave'] as const)('%s relâche aussi (doigt qui glisse hors du bouton)', (type) => {
    press(buttons()[0]!, 1)
    bar.acknowledge()
    press(buttons()[0]!, 1, type)
    expect(bar.read()).toBe(0)
  })

  test('affiche la recharge restante en secondes et grise le bouton, puis le rend prêt', () => {
    const state = createRaid(demoRoom(), 1, 'sword')
    bar.update(state)
    expect(buttons().every((b) => b.dataset.ready === 'true')).toBe(true)
    expect(root.querySelector('.skill-timer')?.textContent).toBe('')

    state.hero.skillCooldowns = [HEROES.sword.skills[0].cooldown, 45, 0]
    bar.update(state)
    const [first, second, third] = buttons()
    expect(first?.dataset.ready).toBe('false')
    expect(first?.querySelector('.skill-timer')?.textContent).toBe(String(HEROES.sword.skills[0].cooldown / TICK_RATE))
    expect(first?.style.getPropertyValue('--cooldown')).toBe('1.000')
    expect(second?.querySelector('.skill-timer')?.textContent).toBe('2')
    expect(Number(second?.style.getPropertyValue('--cooldown'))).toBeGreaterThan(0)
    expect(third?.dataset.ready).toBe('true')

    state.hero.skillCooldowns = [0, 0, 0]
    bar.update(state)
    expect(buttons().every((b) => b.dataset.ready === 'true')).toBe(true)
  })

  test('dispose retire la barre de la page', () => {
    bar.dispose()
    expect(root.querySelector('.skills')).toBeNull()
  })
})

test('la tuile Attaque affiche la touche choisie et un clic bref reste lu jusqu’au prochain tick', () => {
  const other = new SkillBar(root, 'sword', { attack: { code: 'KeyF', label: 'F' } })
  try {
    const attack = other.element.querySelector<HTMLElement>('.raid-attack-tile')!
    expect(attack.querySelector('kbd')?.textContent).toBe('F')
    expect(attack.querySelector('.skill-name')?.textContent).toBe('Attaque')
    press(attack, 1)
    press(attack, 1, 'pointerup')
    expect(other.readAttack()).toBe(true)
    expect(other.read()).toBe(0)
    other.acknowledge()
    expect(other.readAttack()).toBe(false)
  } finally { other.dispose() }
})
